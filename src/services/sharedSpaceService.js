import { supabase } from './supabaseClient';
import { getAccountSession } from './authService';
import { isNetworkConnected } from './networkService';
import { getCoupleStatus } from './coupleService';
import { db } from './database';

import {
  saveSharedMomentSnapshot,
  saveCachedSharedMomentPhoto
} from './sharedSpaceCacheService';

const MOMENTS_BUCKET = 'shared-moments';
const MAX_PHOTO_SIZE = 5 * 1024 * 1024;

async function requireSharedSpace() {
  if (!supabase) {
    throw new Error('Nuestro espacio no está disponible.');
  }

  if (!(await isNetworkConnected())) {
    throw new Error('Necesitas conexión a internet.');
  }

  const session = await getAccountSession();
  const accountId = session?.user?.id;

  if (!accountId) {
    throw new Error('Debes iniciar sesión.');
  }

  const status = await getCoupleStatus();

  if (!status?.linked || !status?.couple_id) {
    throw new Error('No tienes una vinculación activa.');
  }

  await verifyAccount(accountId);

  return {
    accountId,
    coupleId: status.couple_id,
  };
}

async function verifyAccount(accountId) {
  const session = await getAccountSession();

  if (session?.user?.id !== accountId) {
    throw new Error('La cuenta ha cambiado.');
  }
}

// Consultar recuerdos compartidos
export async function getSharedMoments() {
  const { accountId, coupleId } = await requireSharedSpace();

  const { data, error } = await supabase
    .from('shared_moments')
    .select('*')
    .eq('couple_id', coupleId)
    .is('deleted_at', null)
    .order('date', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) throw error;

  await verifyAccount(accountId);

  try {
    await saveSharedMomentSnapshot({
      accountId,
      coupleId,
      moments: data ?? []
    });
  } catch (cacheError) {
    console.warn(
      'No se pudo actualizar la copia local de recuerdos.',
      cacheError
    );
  }

  await verifyAccount(accountId);

  return data ?? [];
}

// Subir una fotografía privada
export async function uploadSharedMomentPhoto(
  momentId,
  photo,
  {
    expectedAccountId,
    expectedCoupleId
  } = {}
) {
  const { accountId, coupleId } =
    await requireSharedSpace();

  if (
    accountId !== expectedAccountId ||
    coupleId !== expectedCoupleId
  ) {
    throw new Error(
      'La cuenta o vinculación ha cambiado.'
    );
  }

  if (!(photo instanceof Blob)) {
    throw new Error('La fotografía no es válida.');
  }

  if (photo.type !== 'image/jpeg') {
    throw new Error(
      'La fotografía debe estar en formato JPEG.'
    );
  }

  if (photo.size === 0 || photo.size > MAX_PHOTO_SIZE) {
    throw new Error(
      'La fotografía debe pesar hasta 5 MB.'
    );
  }

  const { data: moment, error: momentError } =
    await supabase
      .from('shared_moments')
      .select('id, author_id, couple_id, photo_path')
      .eq('id', momentId)
      .eq('couple_id', coupleId)
      .eq('author_id', accountId)
      .is('deleted_at', null)
      .single();

  if (momentError) throw momentError;

  if (!moment) {
    throw new Error('No puedes modificar este recuerdo.');
  }

  if (moment.photo_path !== null) {
    throw new Error('Este recuerdo ya tiene una fotografía.');
  }

  const photoPath =
    `${coupleId}/${accountId}/${moment.id}/${crypto.randomUUID()}.jpg`;

  await verifyAccount(accountId);

  const { error: uploadError } = await supabase.storage
    .from(MOMENTS_BUCKET)
    .upload(photoPath, photo, {
      contentType: 'image/jpeg',
      upsert: false
    });

  if (uploadError) throw uploadError;

  await verifyAccount(accountId);

  const { error: updateError } = await supabase
    .from('shared_moments')
    .update({ photo_path: photoPath })
    .eq('id', moment.id)
    .eq('couple_id', coupleId)
    .eq('author_id', accountId)
    .is('deleted_at', null)
    .is('photo_path', null)
    .select('id')
    .single();

  if (updateError) {
    try {
      await verifyAccount(accountId);

      const { data: current, error: readError } =
        await supabase
          .from('shared_moments')
          .select('photo_path')
          .eq('id', moment.id)
          .eq('couple_id', coupleId)
          .eq('author_id', accountId)
          .maybeSingle();

      if (!readError && current) {
        if (current.photo_path === photoPath) {
          await verifyAccount(accountId);
          return photoPath;
        }

        const { error: cleanupError } =
          await supabase.storage
            .from(MOMENTS_BUCKET)
            .remove([photoPath]);

        if (cleanupError) {
          console.warn(
            'No se pudo limpiar la fotografía pendiente.'
          );
        }
      }
    } catch {
      console.warn(
        'No se pudo verificar la fotografía pendiente.'
      );
    }

    throw updateError;
  }

  await verifyAccount(accountId);

  return photoPath;
}

export async function replaceSharedMomentPhoto(
  momentId,
  photo,
  {
    expectedAccountId,
    expectedCoupleId,
    expectedPhotoPath
  } = {}
) {
  const { accountId, coupleId } =
    await requireSharedSpace();

  if (
    accountId !== expectedAccountId ||
    coupleId !== expectedCoupleId
  ) {
    throw new Error(
      'La cuenta o vinculación ha cambiado.'
    );
  }

  if (
    !(photo instanceof Blob) ||
    photo.type !== 'image/jpeg' ||
    photo.size === 0 ||
    photo.size > MAX_PHOTO_SIZE
  ) {
    throw new Error(
      'Selecciona una fotografía JPEG de hasta 5 MB.'
    );
  }

  if (!expectedPhotoPath) {
    throw new Error(
      'Este recuerdo todavía no tiene fotografía.'
    );
  }

  const { data: photoPath, error: prepareError } =
    await supabase.rpc(
      'prepare_shared_photo_replacement',
      {
        p_moment_id: momentId,
        p_expected_path: expectedPhotoPath
      }
    );

  if (prepareError) throw prepareError;

  if (
    !photoPath ||
    !photoPath.startsWith(
      `${coupleId}/${accountId}/${momentId}/`
    )
  ) {
    throw new Error(
      'No se pudo preparar la fotografía.'
    );
  }

  try {
    await verifyAccount(accountId);

    const { error: uploadError } =
      await supabase.storage
        .from(MOMENTS_BUCKET)
        .upload(photoPath, photo, {
          contentType: 'image/jpeg',
          upsert: false
        });

    if (uploadError) throw uploadError;

    await verifyAccount(accountId);

    const { data: updated, error: updateError } =
      await supabase
        .from('shared_moments')
        .update({
          photo_path: photoPath
        })
        .eq('id', momentId)
        .eq('couple_id', coupleId)
        .eq('author_id', accountId)
        .eq('photo_path', expectedPhotoPath)
        .is('deleted_at', null)
        .select('id, photo_path')
        .maybeSingle();

    if (updateError) throw updateError;

    if (!updated) {
      throw new Error(
        'El recuerdo cambió durante la operación.'
      );
    }

    await verifyAccount(accountId);

    return photoPath;

  } catch (error) {
    try {
      await verifyAccount(accountId);

      const { data: current, error: readError } =
        await supabase
          .from('shared_moments')
          .select('photo_path')
          .eq('id', momentId)
          .eq('couple_id', coupleId)
          .eq('author_id', accountId)
          .is('deleted_at', null)
          .maybeSingle();

      if (
        !readError &&
        current?.photo_path === photoPath
      ) {
        await verifyAccount(accountId);
        return photoPath;
      }

      await supabase.rpc(
        'finish_shared_photo_job',
        {
          p_photo_path: photoPath,
          p_abandon: true
        }
      );

    } catch {
      // La operación podrá revisarse al reconectar.
    }

    throw error;
  }
}

// Recuperar una fotografía privada
export async function getSharedMomentPhoto(
  photoPath,
  {
    expectedAccountId,
    expectedCoupleId
  } = {}
) {
  const { accountId, coupleId } =
    await requireSharedSpace();

  if (
    accountId !== expectedAccountId ||
    coupleId !== expectedCoupleId
  ) {
    throw new Error(
      'La cuenta o vinculación ha cambiado.'
    );
  }

  if (!photoPath) return null;

  if (
    typeof photoPath !== 'string' ||
    !photoPath.startsWith(`${coupleId}/`)
  ) {
    throw new Error('La fotografía no pertenece a este espacio.');
  }

  const { data, error } = await supabase.storage
    .from(MOMENTS_BUCKET)
    .download(photoPath);

  if (error) throw error;

  await verifyAccount(accountId);

  try {
    await saveCachedSharedMomentPhoto({
      accountId,
      photoPath,
      photo: data
    });
  } catch (cacheError) {
    console.warn(
      'No se pudo guardar la fotografía local.',
      cacheError
    );
  }

  await verifyAccount(accountId);

  return data;
}

// Crear un recuerdo compartido
export async function createSharedMoment({
  title,
  description,
  date,
  expectedAccountId,
  expectedCoupleId,
  momentId = crypto.randomUUID()
}) {
  const { accountId, coupleId } =
    await requireSharedSpace();

  if (
    accountId !== expectedAccountId ||
    coupleId !== expectedCoupleId
  ) {
    throw new Error(
      'La cuenta o vinculación ha cambiado.'
    );
  }

  const cleanTitle = String(title ?? '').trim();
  const cleanDescription =
    String(description ?? '').trim();

  if (!cleanTitle) {
    throw new Error('Escribe un título para el recuerdo.');
  }

  if (
    typeof date !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date)
  ) {
    throw new Error('Selecciona una fecha válida.');
  }

  const parsedDate = new Date(`${date}T00:00:00Z`);

  if (
    Number.isNaN(parsedDate.getTime()) ||
    parsedDate.toISOString().slice(0, 10) !== date
  ) {
    throw new Error('Selecciona una fecha válida.');
  }

  await verifyAccount(accountId);

  const { data, error } = await supabase
    .from('shared_moments')
    .insert({
      id: momentId,
      couple_id: coupleId,
      author_id: accountId,
      title: cleanTitle,
      description: cleanDescription,
      date,
      photo_path: null
    })
    .select()
    .single();

  if (error) throw error;

  await verifyAccount(accountId);

  return data;
}

// Editar un recuerdo compartido
export async function updateSharedMoment({
  momentId,
  title,
  description,
  date,
  expectedAccountId,
  expectedCoupleId
}) {
  const { accountId, coupleId } =
    await requireSharedSpace();

  if (
    accountId !== expectedAccountId ||
    coupleId !== expectedCoupleId
  ) {
    throw new Error(
      'La cuenta o vinculación ha cambiado.'
    );
  }

  const cleanTitle = String(title ?? '').trim();
  const cleanDescription =
    String(description ?? '').trim();

  if (!cleanTitle) {
    throw new Error('Escribe un título para el recuerdo.');
  }

  if (
    typeof date !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date)
  ) {
    throw new Error('Selecciona una fecha válida.');
  }

  const parsedDate = new Date(`${date}T00:00:00Z`);

  if (
    Number.isNaN(parsedDate.getTime()) ||
    parsedDate.toISOString().slice(0, 10) !== date
  ) {
    throw new Error('Selecciona una fecha válida.');
  }

  await verifyAccount(accountId);

  const { data, error } = await supabase
    .from('shared_moments')
    .update({
      title: cleanTitle,
      description: cleanDescription,
      date
    })
    .eq('id', momentId)
    .eq('couple_id', coupleId)
    .eq('author_id', accountId)
    .is('deleted_at', null)
    .select()
    .single();

  if (error) throw error;

  await verifyAccount(accountId);

  return data;
}

// Limpiar la fotografía de un recuerdo eliminado
async function cleanupDeletedMomentPhoto(
  moment,
  accountId,
  coupleId
) {
  if (!moment.photo_path) return true;

  const expectedPrefix =
    `${coupleId}/${accountId}/${moment.id}/`;

  if (
    !moment.photo_path.startsWith(expectedPrefix)
  ) {
    throw new Error('La ruta de la fotografía no es válida.');
  }

  await verifyAccount(accountId);

  const { error: removeError } = await supabase.storage
    .from(MOMENTS_BUCKET)
    .remove([moment.photo_path]);

  await verifyAccount(accountId);

  const { data, error } = await supabase.rpc(
    'confirm_shared_moment_photo_cleanup',
    {
      p_moment_id: moment.id
    }
  );

  if (error) throw error;

  if (data !== true) {
    if (removeError) throw removeError;

    throw new Error(
      'La limpieza de la fotografía sigue pendiente.'
    );
  }

  await verifyAccount(accountId);

  return true;
}

// Eliminar un recuerdo compartido
export async function deleteSharedMoment({
  momentId,
  expectedAccountId,
  expectedCoupleId
}) {
  const { accountId, coupleId } =
    await requireSharedSpace();

  if (
    accountId !== expectedAccountId ||
    coupleId !== expectedCoupleId
  ) {
    throw new Error(
      'La cuenta o vinculación ha cambiado.'
    );
  }

  await verifyAccount(accountId);

  const { data: moment, error } = await supabase
    .from('shared_moments')
    .update({
      deleted_at: new Date().toISOString()
    })
    .eq('id', momentId)
    .eq('couple_id', coupleId)
    .eq('author_id', accountId)
    .is('deleted_at', null)
    .select('id, photo_path')
    .single();

  if (error) throw error;

  if (!moment.photo_path) {
    return {
      deleted: true,
      cleanupPending: false
    };
  }

  try {
    await cleanupDeletedMomentPhoto(
      moment,
      accountId,
      coupleId
    );

    return {
      deleted: true,
      cleanupPending: false
    };

  } catch {
    return {
      deleted: true,
      cleanupPending: true
    };
  }
}

// Reintentar la limpieza de fotografías pendientes
export async function retryPendingSharedMomentPhotoCleanup({
  expectedAccountId,
  expectedCoupleId
}) {
  const { accountId, coupleId } =
    await requireSharedSpace();

  if (
    accountId !== expectedAccountId ||
    coupleId !== expectedCoupleId
  ) {
    throw new Error(
      'La cuenta o vinculación ha cambiado.'
    );
  }

  const { data, error } = await supabase
    .from('shared_moments')
    .select('id, photo_path')
    .eq('couple_id', coupleId)
    .eq('author_id', accountId)
    .not('deleted_at', 'is', null)
    .not('photo_path', 'is', null);

  if (error) throw error;

  let cleaned = 0;
  let pending = 0;

  for (const moment of data ?? []) {
    await verifyAccount(accountId);

    try {
      await cleanupDeletedMomentPhoto(
        moment,
        accountId,
        coupleId
      );

      cleaned++;

    } catch {
      pending++;
    }
  }

  const {
    data: replacedPhotos,
    error: replacedError
  } = await supabase.rpc(
    'get_pending_replaced_photos',
    {
      p_couple_id: coupleId
    }
  );

  if (replacedError) throw replacedError;

  for (const item of replacedPhotos ?? []) {
    try {
      await verifyAccount(accountId);

      await supabase.storage
        .from(MOMENTS_BUCKET)
        .remove([item.photo_path]);

      await verifyAccount(accountId);

      const { data: confirmed, error } =
        await supabase.rpc(
          'finish_shared_photo_job',
          {
            p_photo_path: item.photo_path,
            p_abandon: false
          }
        );

      if (error || confirmed !== true) {
        pending++;
      } else {
        cleaned++;
      }

    } catch {
      pending++;
    }
  }

  await verifyAccount(accountId);

  return { cleaned, pending };
}

// Sincronización de recuerdos creados sin conexión

const momentSyncLocks = new Map();

async function applyOfflineMomentOperation(operation) {
  const {
    accountId,
    coupleId,
    entityId,
    payload,
    baseUpdatedAt
  } = operation;

  const currentSpace = await requireSharedSpace();

  if (
    currentSpace.accountId !== accountId ||
    currentSpace.coupleId !== coupleId
  ) {
    throw new Error(
      'La cuenta o vinculación ha cambiado.'
    );
  }

  const { data: remote, error: readError } =
    await supabase
      .from('shared_moments')
      .select('*')
      .eq('id', entityId)
      .eq('couple_id', coupleId)
      .eq('author_id', accountId)
      .maybeSingle();

  if (readError) throw readError;

  await verifyAccount(accountId);

  const sameValues = moment =>
    moment &&
    moment.title === payload?.title &&
    (moment.description ?? '') ===
    (payload?.description ?? '') &&
    moment.date === payload?.date;

  const conflict = () => ({
    conflict: true
  });

  if (operation.operation === 'create') {

    if (remote) {
      return !remote.deleted_at && sameValues(remote)
        ? { moment: remote }
        : conflict();
    }

    const moment = await createSharedMoment({
      ...payload,
      momentId: entityId,
      expectedAccountId: accountId,
      expectedCoupleId: coupleId
    });

    return { moment };
  }

  if (!remote) return conflict();

  if (operation.operation === 'delete') {

    if (remote.deleted_at) {
      return { moment: remote };
    }

  } else if (operation.operation === 'update') {

    if (remote.deleted_at) return conflict();

    if (sameValues(remote)) {
      return { moment: remote };
    }

  } else {
    throw new Error('Operación desconocida.');
  }

  if (
    !baseUpdatedAt ||
    remote.updated_at !== baseUpdatedAt
  ) {
    return conflict();
  }

  const changes =
    operation.operation === 'delete'
      ? {
        deleted_at: new Date().toISOString()
      }
      : {
        title: payload.title,
        description: payload.description,
        date: payload.date
      };

  await verifyAccount(accountId);

  const { data: moment, error } =
    await supabase
      .from('shared_moments')
      .update(changes)
      .eq('id', entityId)
      .eq('couple_id', coupleId)
      .eq('author_id', accountId)
      .eq('updated_at', baseUpdatedAt)
      .is('deleted_at', null)
      .select('*')
      .maybeSingle();

  if (error) throw error;

  if (!moment) {
    throw new Error(
      'El recuerdo cambió durante la sincronización.'
    );
  }

  if (moment.deleted_at && moment.photo_path) {
    try {
      await cleanupDeletedMomentPhoto(
        moment,
        accountId,
        coupleId
      );
    } catch {
      // La limpieza podrá reintentarse después.
    }
  }

  return { moment };
}

async function runMomentSynchronization({
  accountId,
  coupleId
}) {
  const currentSpace = await requireSharedSpace();

  if (
    currentSpace.accountId !== accountId ||
    currentSpace.coupleId !== coupleId
  ) {
    throw new Error('La vinculación ha cambiado.');
  }

  const operations = (
    await db.sharedOperations
      .where('[accountId+coupleId]')
      .equals([accountId, coupleId])
      .toArray()
  )
    .filter(item => item.entityType === 'moment')
    .sort((a, b) =>
      a.createdAt.localeCompare(b.createdAt)
    );

  let synced = 0;

  for (const item of operations) {

    await verifyAccount(accountId);

    const operation = await db.transaction(
      'rw',
      db.sharedOperations,
      async () => {
        const current =
          await db.sharedOperations.get(item.id);

        if (
          !current ||
          current.status !== 'pending'
        ) return null;

        current.attemptedAt =
          current.attemptedAt ||
          new Date().toISOString();

        await db.sharedOperations.put(current);

        return current;
      }
    );

    if (!operation) continue;

    try {
      const result =
        await applyOfflineMomentOperation(operation);

      await verifyAccount(accountId);

      await db.transaction(
        'rw',
        db.sharedOperations,
        db.sharedMoments,
        async () => {
          const current =
            await db.sharedOperations.get(operation.id);

          if (
            !current ||
            current.attemptedAt !==
            operation.attemptedAt ||
            current.status !== 'pending'
          ) return;

          if (result.conflict) {
            await db.sharedOperations.update(
              operation.id,
              { status: 'conflict' }
            );

            return;
          }

          const moment = result.moment;

          const localId = JSON.stringify([
            accountId,
            coupleId,
            moment.id
          ]);

          if (moment.deleted_at) {
            await db.sharedMoments.delete(localId);
          } else {
            const previous =
              await db.sharedMoments.get(localId);

            await db.sharedMoments.put({
              id: localId,
              remoteId: moment.id,
              accountId,
              coupleId,
              authorId: moment.author_id,
              date: moment.date,
              updatedAt: moment.updated_at,
              syncStatus: 'synced',
              snapshot: moment,
              cachedPhoto:
                previous?.snapshot?.photo_path ===
                  moment.photo_path
                  ? previous?.cachedPhoto
                  : undefined
            });
          }

          await db.sharedOperations.delete(
            operation.id
          );

          synced++;
        }
      );

    } catch (error) {
      console.error('ERROR DE SINCRONIZACIÓN:', {
        name: error?.name,
        code: error?.code,
        message: error?.message
      });

      break;
    }
  }

  await verifyAccount(accountId);

  const remaining = (
    await db.sharedOperations
      .where('[accountId+coupleId]')
      .equals([accountId, coupleId])
      .toArray()
  ).filter(item => item.entityType === 'moment');

  return {
    synced,
    pending: remaining.filter(
      item => item.status === 'pending'
    ).length,
    conflicts: remaining.filter(
      item => item.status === 'conflict'
    ).length
  };
}

export async function syncSharedMomentOperations({
  accountId,
  coupleId
}) {
  const key = JSON.stringify([accountId, coupleId]);

  if (momentSyncLocks.has(key)) {
    return momentSyncLocks.get(key);
  }

  const execute = () =>
    runMomentSynchronization({
      accountId,
      coupleId
    });

  const task = (
    typeof navigator.locks?.request === 'function'
      ? navigator.locks.request(
        `thetime-moments:${key}`,
        execute
      )
      : execute()
  ).finally(() => {
    momentSyncLocks.delete(key);
  });

  momentSyncLocks.set(key, task);

  return task;
}