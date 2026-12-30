import { db } from './database';

export async function getWishes() {
  return db.wishes
    .orderBy('createdAt')
    .reverse()
    .toArray();
}

export async function createWish(data) {
  return db.wishes.add({
    ...data,
    status: 'pending',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    completedAt: null
  });
}

export async function updateWish(id, data) {
  return db.wishes.update(Number(id), {
    ...data,
    updatedAt: new Date().toISOString()
  });
}

export async function completeWish(id) {
  return db.wishes.update(Number(id), {
    status: 'completed',
    completedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  });
}

export async function reopenWish(id) {
  return db.wishes.update(Number(id), {
    status: 'pending',
    completedAt: null,
    updatedAt: new Date().toISOString()
  });
}

export async function deleteWish(id) {
  return db.wishes.delete(Number(id));
}