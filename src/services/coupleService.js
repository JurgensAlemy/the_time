import { supabase } from './supabaseClient';
import { getAccountSession } from './authService';
import { isNetworkConnected } from './networkService';

function validateUuid(value) {
    const uuid = String(value ?? '').trim();

    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(uuid)) {
        throw new Error('El código o identificador no es válido.');
    }

    return uuid;
}

async function executeCoupleRpc(functionName, params = {}) {
    if (!supabase) {
        throw new Error(
            'El servicio de Nuestro espacio no está disponible.'
        );
    }

    if (!(await isNetworkConnected())) {
        throw new Error(
            'Necesitas conexión a internet para realizar esta acción.'
        );
    }

    const session = await getAccountSession();

    if (!session?.user?.id) {
        throw new Error('Debes iniciar sesión.');
    }

    const accountId = session.user.id;

    const { data, error } = await supabase.rpc(
        functionName,
        params
    );

    if (error) {
        throw error;
    }

    const currentSession = await getAccountSession();

    if (currentSession?.user?.id !== accountId) {
        throw new Error(
            'La cuenta ha cambiado. Vuelve a consultar el estado de Nuestro espacio.'
        );
    }

    return data;
}

export async function getCoupleStatus() {
    return executeCoupleRpc('get_couple_status');
}

export async function createCoupleInvitation() {
    return executeCoupleRpc('create_couple_invitation');
}

export async function previewCoupleInvitation(code) {
    return executeCoupleRpc(
        'preview_couple_invitation',
        {
            p_code: validateUuid(code)
        }
    );
}

export async function acceptCoupleInvitation(code) {
    const result = await executeCoupleRpc(
        'accept_couple_invitation',
        {
            p_code: validateUuid(code)
        }
    );

    window.dispatchEvent(
        new Event('thetime:shared-push-changed')
    );

    return result;
}

export async function cancelCoupleInvitation(invitationId) {
    return executeCoupleRpc(
        'cancel_couple_invitation',
        {
            p_invitation_id: validateUuid(invitationId)
        }
    );
}

export async function endCouple(coupleId) {
    const result = await executeCoupleRpc(
        'end_couple',
        {
            p_couple_id: validateUuid(coupleId)
        }
    );

    window.dispatchEvent(
        new Event('thetime:shared-push-changed')
    );

    return result;
}