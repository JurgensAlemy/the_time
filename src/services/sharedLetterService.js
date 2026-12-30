import { supabase } from './supabaseClient';
import { getAccountSession } from './authService';
import { letterTemplates } from './letterTemplates';

async function verifyAccount(accountId) {
    const session = await getAccountSession();

    if (
        !accountId ||
        session?.user?.id !== accountId
    ) {
        throw new Error('La cuenta ha cambiado.');
    }

    if (!supabase) {
        throw new Error('Nuestro espacio no está disponible.');
    }
}

async function executeRpc(accountId, name, params) {
    await verifyAccount(accountId);

    const { data, error } = await supabase
        .rpc(name, params);

    if (error) throw error;

    await verifyAccount(accountId);

    return data;
}

function validateDate(value) {
    if (!value) return null;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        throw new Error('Fecha de apertura inválida.');
    }

    const date = new Date(`${value}T00:00:00Z`);

    if (
        Number.isNaN(date.getTime()) ||
        date.toISOString().slice(0, 10) !== value
    ) {
        throw new Error('Fecha de apertura inválida.');
    }

    return value;
}

export function cleanSharedLetterValues(values) {
    const title = String(values.title ?? '').trim();
    const content = String(values.content ?? '').trim();
    const sender = String(values.sender ?? '').trim();
    const recipient = String(values.recipient ?? '').trim();

    if (!title || title.length > 100) {
        throw new Error(
            'El título debe tener entre 1 y 100 caracteres.'
        );
    }

    if (!content || content.length > 20000) {
        throw new Error(
            'La carta debe tener entre 1 y 20000 caracteres.'
        );
    }

    if (
        !sender || !recipient ||
        sender.length > 50 || recipient.length > 50
    ) {
        throw new Error('Completa los nombres correctamente.');
    }

    if (!letterTemplates.some(
        item => item.id === values.templateId
    )) {
        throw new Error('Selecciona un estilo de carta válido.');
    }

    const openDate = validateDate(values.openDate);

    const reminderEnabled =
        Boolean(openDate && values.reminderEnabled);

    const reminderTime = reminderEnabled
        ? values.reminderTime
        : null;

    if (
        reminderEnabled &&
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(reminderTime ?? '')
    ) {
        throw new Error('Selecciona una hora válida.');
    }

    return {
        title,
        content,
        sender,
        recipient,
        templateId: values.templateId,
        openDate,

        openTimezone:
            values.openTimezone ||
            Intl.DateTimeFormat().resolvedOptions().timeZone ||
            'America/Lima',

        reminderEnabled,
        reminderTime
    };
}

export async function getSharedLetters({
    accountId,
    coupleId = null
}) {
    await verifyAccount(accountId);

    let query = supabase
        .from('shared_letters')
        .select('*')
        .order('created_at', { ascending: false });

    if (coupleId) {
        query = query.eq('couple_id', coupleId);
    }

    const { data, error } = await query;

    if (error) throw error;

    await verifyAccount(accountId);

    return data ?? [];
}

export async function sendSharedLetter({
    accountId,
    coupleId,
    values,
    letterId = crypto.randomUUID()
}) {
    if (!coupleId) {
        throw new Error('No hay una vinculación activa.');
    }

    const letter = cleanSharedLetterValues(values);

    return executeRpc(
        accountId,
        'send_shared_letter',
        {
            p_id: letterId,
            p_couple_id: coupleId,
            p_title: letter.title,
            p_sender_name: letter.sender,
            p_recipient_name: letter.recipient,
            p_content: letter.content,
            p_template_id: letter.templateId,
            p_open_date: letter.openDate,
            p_open_timezone: letter.openTimezone,
            p_reminder_enabled: letter.reminderEnabled,
            p_reminder_time: letter.reminderTime
        }
    );
}

export async function openSharedLetter({
    accountId,
    letterId
}) {
    return executeRpc(
        accountId,
        'open_shared_letter',
        { p_letter_id: letterId }
    );
}

export async function rejectSharedLetter({
    accountId,
    letterId
}) {
    return executeRpc(
        accountId,
        'reject_shared_letter',
        { p_letter_id: letterId }
    );
}

export function canOpenSharedLetter(row, accountId) {
    if (row.author_id === accountId) return true;

    if (
        row.recipient_id !== accountId ||
        row.rejected_at
    ) {
        return false;
    }

    return !row.opens_at ||
        new Date(row.opens_at).getTime() <= Date.now();
}

export function sharedLetterToView(row) {
    return {
        ...row,

        sender: row.sender_name,
        recipient: row.recipient_name,
        templateId: row.template_id,
        openDate: row.open_date,

        status: row.opened_at
            ? 'opened'
            : 'sealed'
    };
}