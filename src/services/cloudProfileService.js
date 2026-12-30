import { supabase } from './supabaseClient';

export async function getCloudProfile() {
    if (!supabase) return null;

    const { data: authData, error: authError } =
        await supabase.auth.getUser();

    if (authError) throw authError;
    if (!authData.user) return null;

    const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', authData.user.id)
        .maybeSingle();

    if (error) throw error;

    return data;
}

export async function saveCloudProfile({
    displayName,
    favoriteColor,
    expectedAccountId
}) {
    if (!supabase) {
        throw new Error(
            'El servicio de cuentas no está disponible.'
        );
    }

    const { data: authData, error: authError } =
        await supabase.auth.getUser();

    if (authError) throw authError;

    if (!authData.user) {
        throw new Error('Debes iniciar sesión.');
    }

    if (
        expectedAccountId &&
        authData.user.id !== expectedAccountId
    ) {
        throw new Error(
            'La cuenta ha cambiado. No se guardaron los cambios.'
        );
    }

    const name = String(displayName ?? '').trim();

    if (!name || name.length > 80) {
        throw new Error('El nombre no es válido.');
    }

    if (!/^#[0-9a-fA-F]{6}$/.test(favoriteColor)) {
        throw new Error('El color no es válido.');
    }

    const { data, error } = await supabase
        .from('profiles')
        .upsert({
            id: authData.user.id,
            display_name: name,
            favorite_color: favoriteColor,
            updated_at: new Date().toISOString()
        }, {
            onConflict: 'id'
        })
        .select()
        .single();

    if (error) throw error;

    return data;
}