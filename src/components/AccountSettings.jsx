
import { useEffect, useState } from 'react';
import {
    UserRound,
    Mail,
    LockKeyhole,
    LogIn,
    LogOut,
    UserPlus,
    ShieldCheck,
    Eye,
    EyeOff
} from 'lucide-react';

import {
    registerAccount,
    loginAccount,
    logoutAccount,
    getAccountSession,
    subscribeToAccount
} from '../services/authService';

import {
    getCloudProfile,
    saveCloudProfile
} from '../services/cloudProfileService';

import {
    getProfileLink,
    setProfileLink,
    getOtherProfileLink
} from '../services/profileLinkService';

import { Link2 } from 'lucide-react';

import {
    Save,
    Palette,
    Check,
    RefreshCw
} from 'lucide-react';

import ConfirmDialog from './ConfirmDialog';

import { useLiveQuery } from 'dexie-react-hooks';

import {
    Cloud,
    CloudOff,
    WifiOff
} from 'lucide-react';

import {
    getPendingProfileSync
} from '../services/profileLinkService';

import {
    syncPendingProfile,
    subscribeToProfileSync,
    isProfileSyncing,
    pauseProfileSync,
    resumeProfileSync
} from '../services/profileSyncService';

import {
    subscribeToNetwork
} from '../services/networkService';

import '../styles/account-settings.css';

const accountColors = [
    { name: 'Lavanda', value: '#8b7cf6' },
    { name: 'Rosa', value: '#f472b6' },
    { name: 'Azul', value: '#60a5fa' },
    { name: 'Verde', value: '#34d399' },
    { name: 'Dorado', value: '#fbbf24' },
    { name: 'Coral', value: '#fb7185' },
    { name: 'Turquesa', value: '#2dd4bf' },
    { name: 'Naranja', value: '#fb923c' }
];

export default function AccountSettings({
    personalProfile,
    onSavePersonalProfile
}) {
    const [session, setSession] = useState(null);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [mode, setMode] = useState('login');
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const [cloudProfile, setCloudProfile] = useState(null);
    const [cloudName, setCloudName] = useState('');
    const [cloudColor, setCloudColor] = useState('#8b7cf6');
    const [profileLoading, setProfileLoading] = useState(true);
    const [profileSaving, setProfileSaving] = useState(false);
    const [profileError, setProfileError] = useState('');
    const [profileMessage, setProfileMessage] = useState('');
    const [profileReload, setProfileReload] = useState(0);
    const [profileLinked, setProfileLinked] = useState(false);
    const [linkLoading, setLinkLoading] = useState(true);
    const [linkSaving, setLinkSaving] = useState(false);
    const [linkError, setLinkError] = useState('');
    const [showLinkDialog, setShowLinkDialog] = useState(false);
    const [linkSource, setLinkSource] = useState('');
    const [showUnlinkDialog, setShowUnlinkDialog] = useState(false);
    const [otherProfileLink, setOtherProfileLink] = useState(null);
    const [showReplaceLinkDialog, setShowReplaceLinkDialog] = useState(false);
    const [showReconcileDialog, setShowReconcileDialog] = useState(false);

    const accountId = session?.user?.id;
    const accountName = session?.user?.user_metadata?.display_name;

    useEffect(() => {
        setShowLinkDialog(false);
        setShowUnlinkDialog(false);
        setShowReplaceLinkDialog(false);
        setShowReconcileDialog(false);
        setOtherProfileLink(null);
        setLinkSource('');
    }, [accountId]);

    const visibleProfileName =
        profileLinked
            ? personalProfile?.name || accountName || 'Mi cuenta'
            : cloudProfile?.display_name || accountName || 'Mi cuenta';

    const visibleProfileColor =
        profileLinked
            ? personalProfile?.favoriteColor || '#8b7cf6'
            : cloudProfile?.favorite_color || '#8b7cf6';

    const [online, setOnline] = useState(null);
    const [syncing, setSyncing] = useState(false);

    const pendingSync = useLiveQuery(
        async () => {
            if (!accountId) return null;

            return getPendingProfileSync(accountId);
        },
        [accountId]
    );

    const isProfileSynchronized = Boolean(
        accountId &&
        profileLinked &&
        online === true &&
        !syncing &&
        !profileError &&
        pendingSync === null &&
        cloudProfile?.id === accountId &&
        personalProfile &&
        cloudProfile.display_name === personalProfile.name &&
        cloudProfile.favorite_color === personalProfile.favoriteColor
    );

    const hasProfileConflict = Boolean(
        accountId &&
        profileLinked &&
        !linkLoading &&
        online === true &&
        !profileLoading &&
        !profileError &&
        !syncing &&
        !linkSaving &&
        !profileSaving &&
        !busy &&
        pendingSync === null &&
        cloudProfile?.id === accountId &&
        personalProfile &&
        (
            cloudProfile.display_name !== personalProfile.name ||
            cloudProfile.favorite_color !== personalProfile.favoriteColor
        )
    );

    useEffect(() => {
        return subscribeToNetwork(connected => {
            setOnline(connected);
        });
    }, []);

    useEffect(() => {
        let wasSyncing = isProfileSyncing(accountId);

        function updateSyncStatus() {
            const currentlySyncing =
                isProfileSyncing(accountId);

            setSyncing(currentlySyncing);

            if (wasSyncing && !currentlySyncing) {
                setProfileReload(value => value + 1);
            }

            wasSyncing = currentlySyncing;
        }

        const unsubscribe = subscribeToProfileSync(
            updateSyncStatus
        );

        updateSyncStatus();

        let previousConnection = null;

        const unsubscribeNetwork = subscribeToNetwork(
            connected => {
                const recoveredConnection =
                    previousConnection === false &&
                    connected === true;

                previousConnection = connected;

                if (recoveredConnection) {
                    setProfileReload(value => value + 1);
                }
            }
        );

        return () => {
            unsubscribe();

            unsubscribeNetwork();
        };
    }, [accountId]);

    async function handleRetrySync() {
        if (
            !accountId ||
            online !== true ||
            syncing ||
            linkSaving
        ) return;

        await syncPendingProfile(accountId);
    }

    useEffect(() => {
        let active = true;

        setProfileLinked(false);
        setLinkLoading(true);
        setLinkError('');

        if (!accountId) {
            setLinkLoading(false);
            return;
        }

        getProfileLink(accountId)
            .then(enabled => {
                if (active) setProfileLinked(enabled);
            })
            .catch(() => {
                if (active) {
                    setLinkError(
                        'No se pudo consultar la vinculación.'
                    );
                }
            })
            .finally(() => {
                if (active) setLinkLoading(false);
            });

        return () => {
            active = false;
        };
    }, [accountId]);

    useEffect(() => {
        let active = true;

        const unsubscribe = subscribeToAccount((value) => {
            if (active) setSession(value);
        });

        getAccountSession()
            .then((value) => {
                if (active) setSession(value);
            })
            .catch(() => {
                if (active) {
                    setError('No se pudo consultar la sesión.');
                }
            })
            .finally(() => {
                if (active) setLoading(false);
            });

        return () => {
            active = false;
            unsubscribe();
        };
    }, []);

    useEffect(() => {
        setCloudProfile(null);
        setCloudName('');
        setCloudColor('#8b7cf6');
        setProfileError('');
        setProfileMessage('');
        setProfileLoading(true);
    }, [accountId]);

    useEffect(() => {
        let active = true;

        setProfileError('');
        setProfileLoading(true);

        if (!accountId) {
            setProfileLoading(false);
            return;
        }

        async function loadProfile() {
            try {
                const profile = await getCloudProfile();

                if (!active) return;

                if (profile && profile.id !== accountId) {
                    throw new Error('La cuenta ha cambiado.');
                }

                setCloudProfile(profile);

                setCloudName(
                    profile?.display_name ||
                    accountName ||
                    ''
                );

                setCloudColor(
                    profile?.favorite_color ||
                    '#8b7cf6'
                );
            } catch {
                if (active) {
                    setProfileError(
                        'No se pudo cargar tu perfil. Comprueba tu conexión.'
                    );
                }
            } finally {
                if (active) {
                    setProfileLoading(false);
                }
            }
        }

        loadProfile();

        return () => {
            active = false;
        };
    }, [accountId, accountName, profileReload]);

    function changeMode(value) {
        setMode(value);
        setError('');
        setMessage('');
        setPassword('');
        setShowPassword(false);
    }

    async function handleSubmit(event) {
        event.preventDefault();

        if (busy) return;

        setError('');
        setMessage('');

        if (online !== true) {
            setError('Necesitas conexión a internet.');
            return;
        }

        if (mode === 'register' && !name.trim()) {
            setError('Ingresa tu nombre.');
            return;
        }

        if (password.length < 8) {
            setError('Ingresa al menos 8 caracteres.');
            return;
        }

        setBusy(true);

        try {
            if (mode === 'register') {
                const data = await registerAccount({
                    name,
                    email,
                    password
                });

                if (data.session) {
                    setSession(data.session);
                } else {
                    setMode('login');
                    setMessage(
                        'Si el registro fue aceptado, revisa tu correo para confirmar tu cuenta.'
                    );
                }
            } else {
                const data = await loginAccount({
                    email,
                    password
                });

                setSession(data.session);
            }

            setPassword('');
            setShowPassword(false);
        } catch (err) {
            const messages = {
                invalid_credentials:
                    'Correo o contraseña incorrectos.',
                email_not_confirmed:
                    'Primero confirma tu correo electrónico.',
                user_already_exists:
                    'Ya existe una cuenta con este correo.',
                over_email_send_rate_limit:
                    'Espera unos minutos antes de volver a intentarlo.',
                weak_password:
                    'Elige una contraseña más segura.'
            };

            setError(
                messages[err.code] ||
                'No se pudo completar la solicitud. Inténtalo nuevamente.'
            );
        } finally {
            setBusy(false);
        }
    }

    async function handleSaveCloudProfile(event) {
        event.preventDefault();

        if (
            profileSaving ||
            profileLoading ||
            profileError ||
            busy ||
            linkSaving ||
            linkLoading ||
            profileLinked ||
            !accountId
        ) return;

        setProfileMessage('');

        if (!cloudName.trim()) {
            setProfileMessage('Escribe un nombre válido.');
            return;
        }

        if (online !== true) {
            setProfileMessage(
                'Necesitas internet para guardar tu perfil.'
            );
            return;
        }

        setProfileSaving(true);

        try {
            const saved = await saveCloudProfile({
                displayName: cloudName,
                favoriteColor: cloudColor,
                expectedAccountId: accountId
            });

            if (saved.id !== accountId) {
                throw new Error('La cuenta ha cambiado.');
            }

            setCloudProfile(saved);
            setCloudName(saved.display_name);
            setCloudColor(saved.favorite_color);

            setProfileMessage(
                'Tu perfil se guardó correctamente.'
            );
        } catch {
            setProfileMessage(
                'No se pudo guardar tu perfil. Inténtalo nuevamente.'
            );
        } finally {
            setProfileSaving(false);
        }
    }

    async function handleLinkToggle() {
        if (
            !accountId ||
            busy ||
            linkLoading ||
            linkSaving ||
            profileLoading ||
            profileSaving ||
            profileError
        ) return;

        setLinkError('');

        if (profileLinked) {
            setShowUnlinkDialog(true);
            return;
        }

        if (!cloudProfile || cloudProfile.id !== accountId) {
            setLinkError(
                'Primero guarda tu perfil de cuenta.'
            );
            return;
        }

        try {
            const otherLink = await getOtherProfileLink(accountId);

            setLinkSource('');
            setOtherProfileLink(otherLink);

            if (otherLink) {
                setShowReplaceLinkDialog(true);
                return;
            }

            setShowLinkDialog(true);
        } catch (error) {
            console.error(error);

            setLinkError(
                'No se pudo comprobar la vinculación anterior.'
            );
        }
    }

    async function handleConfirmUnlink() {
        if (
            !accountId ||
            linkSaving ||
            !profileLinked
        ) return;

        setShowUnlinkDialog(false);
        setLinkSaving(true);
        setLinkError('');
        setProfileMessage('');

        try {
            await pauseProfileSync(accountId);

            await setProfileLink(accountId, false);

            setProfileLinked(false);

            setProfileMessage(
                'Tus perfiles se desvincularon correctamente.'
            );

            setProfileReload(value => value + 1);
        } catch {
            setLinkError(
                'No se pudieron desvincular tus perfiles.'
            );
        } finally {
            resumeProfileSync(accountId);
            setLinkSaving(false);
        }
    }

    async function handleReconcileProfiles() {
        if (
            !hasProfileConflict ||
            !linkSource ||
            linkSaving
        ) return;

        setLinkError('');
        setLinkSaving(true);

        try {
            await pauseProfileSync(accountId);

            const currentSession = await getAccountSession();

            if (currentSession?.user?.id !== accountId) {
                throw new Error('La cuenta ha cambiado.');
            }

            const linked = await getProfileLink(accountId);
            const pending = await getPendingProfileSync(accountId);

            if (!linked || pending) {
                throw new Error(
                    'El estado de la vinculación ha cambiado.'
                );
            }

            const latestCloudProfile = await getCloudProfile();

            if (
                !latestCloudProfile ||
                latestCloudProfile.id !== accountId ||
                latestCloudProfile.display_name !== cloudProfile.display_name ||
                latestCloudProfile.favorite_color !== cloudProfile.favorite_color
            ) {
                throw new Error('El perfil de cuenta ha cambiado.');
            }

            const selectedName = String(
                (linkSource === 'personal'
                    ? personalProfile?.name
                    : latestCloudProfile.display_name) || ''
            ).trim();

            const selectedColor =
                linkSource === 'personal'
                    ? personalProfile?.favoriteColor
                    : latestCloudProfile.favorite_color;

            if (
                !selectedName ||
                selectedName.length > 40 ||
                !/^#[0-9a-fA-F]{6}$/.test(selectedColor)
            ) {
                setLinkError(
                    'El nombre o el color seleccionado no es válido.'
                );
                return;
            }

            if (linkSource === 'personal') {
                const saved = await saveCloudProfile({
                    displayName: selectedName,
                    favoriteColor: selectedColor,
                    expectedAccountId: accountId
                });

                setCloudProfile(saved);
                setCloudName(saved.display_name);
                setCloudColor(saved.favorite_color);
            } else {
                await onSavePersonalProfile({
                    ...personalProfile,
                    name: selectedName,
                    favoriteColor: selectedColor
                });
            }

            setShowReconcileDialog(false);
            setLinkSource('');

            setProfileMessage(
                'Tus perfiles se sincronizaron correctamente.'
            );

        } catch (error) {
            console.error(
                'Error al resolver diferencias:',
                error
            );

            setLinkError(
                'No se pudieron sincronizar tus perfiles. Comprueba su estado antes de reintentar.'
            );
        } finally {
            resumeProfileSync(accountId);
            setLinkSaving(false);
            setProfileReload(value => value + 1);

            void syncPendingProfile(accountId);
        }
    }

    async function handleConfirmLink() {
        if (
            !accountId ||
            !linkSource ||
            linkSaving ||
            busy ||
            profileSaving ||
            !cloudProfile ||
            cloudProfile.id !== accountId
        ) return;

        if (showReconcileDialog && !hasProfileConflict) {
            setLinkError(
                'El estado de tus perfiles ha cambiado. Cierra esta ventana y vuelve a comprobarlo.'
            );
            return;
        }

        setLinkError('');

        if (online !== true) {
            setLinkError(
                'Necesitas internet para vincular tus perfiles por primera vez.'
            );
            return;
        }

        const selectedName = String(
            linkSource === 'personal'
                ? personalProfile?.name
                : cloudProfile.display_name
        ).trim();

        const selectedColor =
            linkSource === 'personal'
                ? personalProfile?.favoriteColor
                : cloudProfile.favorite_color;

        if (
            !selectedName ||
            selectedName.length > 40 ||
            !/^#[0-9a-fA-F]{6}$/.test(selectedColor)
        ) {
            setLinkError(
                'El nombre debe tener entre 1 y 40 caracteres y el color debe ser válido.'
            );
            return;
        }

        setLinkSaving(true);

        let pausedAccountId = null;

        try {
            const currentLink = await getOtherProfileLink(accountId);

            if (currentLink) {
                if (
                    currentLink.accountId !== otherProfileLink?.accountId ||
                    currentLink.hasPendingChanges !==
                    otherProfileLink?.hasPendingChanges
                ) {
                    setShowLinkDialog(false);
                    setOtherProfileLink(currentLink);
                    setShowReplaceLinkDialog(true);
                    return;
                }

                pausedAccountId = currentLink.accountId;

                await pauseProfileSync(pausedAccountId);

                const verifiedLink = await getOtherProfileLink(accountId);

                if (
                    verifiedLink?.accountId !== currentLink.accountId ||
                    verifiedLink?.hasPendingChanges !==
                    currentLink.hasPendingChanges
                ) {
                    setShowLinkDialog(false);
                    setLinkError(
                        'La vinculación anterior ha cambiado. Vuelve a iniciar el proceso.'
                    );
                    return;
                }
            }

            const currentSession = await getAccountSession();

            if (currentSession?.user?.id !== accountId) {
                throw new Error('La cuenta ha cambiado.');
            }

            if (linkSource === 'personal') {
                const saved = await saveCloudProfile({
                    displayName: selectedName,
                    favoriteColor: selectedColor,
                    expectedAccountId: accountId
                });

                setCloudProfile(saved);
                setCloudName(saved.display_name);
                setCloudColor(saved.favorite_color);
            } else {
                await onSavePersonalProfile({
                    ...personalProfile,
                    name: selectedName,
                    favoriteColor: selectedColor
                });
            }

            const verifiedSession = await getAccountSession();

            if (verifiedSession?.user?.id !== accountId) {
                throw new Error('La cuenta ha cambiado.');
            }

            await setProfileLink(accountId, true);

            setProfileLinked(true);
            setShowLinkDialog(false);
            setShowReconcileDialog(false);
            setLinkSource('');
            setOtherProfileLink(null);

            setProfileMessage(
                'Tus perfiles se vincularon correctamente.'
            );
        } catch (error) {
            console.error(error);

            setLinkError(
                'No se pudo completar la vinculación. Revisa ambos perfiles antes de reintentar.'
            );
        } finally {
            if (pausedAccountId) {
                resumeProfileSync(pausedAccountId);
            }

            setLinkSaving(false);
        }
    }

    function closeLinkDialog() {
        if (linkSaving) return;

        setShowLinkDialog(false);
        setShowReconcileDialog(false);
        setLinkSource('');
        setLinkError('');
    }

    async function handleLogout() {
        if (busy || profileSaving || linkSaving) return;

        setBusy(true);
        setError('');
        setMessage('');

        try {
            await logoutAccount();

            setSession(null);
            setPassword('');
            setMessage('Sesión cerrada correctamente.');
        } catch {
            setError('No se pudo cerrar la sesión.');
        } finally {
            setBusy(false);
        }
    }

    return (
        <section className="account-settings">
            <div className="account-heading">
                <div className="account-icon">
                    <UserRound size={24} />
                </div>

                <div>
                    <h3>Mi cuenta</h3>
                    <p>Tu identidad en The Time</p>
                </div>
            </div>

            {loading ? (
                <p className="account-description">
                    Consultando sesión...
                </p>
            ) : session ? (
                <div className="account-profile-content">

                    <div
                        className="account-profile-hero"
                        style={{
                            '--profile-color': visibleProfileColor
                        }}
                    >
                        <div className="account-avatar">
                            {visibleProfileName.charAt(0).toUpperCase()}
                        </div>

                        <h3>{visibleProfileName}</h3>

                        <p>{session.user.email}</p>

                        <span className="account-status">
                            {online === null ? (
                                <RefreshCw size={14} />
                            ) : online ? (
                                <Check size={14} />
                            ) : (
                                <WifiOff size={14} />
                            )}

                            {online === null
                                ? 'Comprobando conexión...'
                                : online
                                    ? 'Sesión iniciada'
                                    : 'Sesión local · Sin conexión'}
                        </span>
                    </div>

                    {profileLoading && cloudProfile?.id !== accountId ? (
                        <div className="account-profile-loading">
                            <RefreshCw size={19} />
                            Cargando tu perfil...
                        </div>
                    ) : profileError ? (
                        <div className="account-profile-editor">
                            <div className="account-error">
                                {!online && profileLinked
                                    ? 'Estás sin conexión. Puedes seguir modificando tu nombre y color desde tus ajustes personales.'
                                    : profileError}
                            </div>

                            <button
                                type="button"
                                className="account-submit"
                                onClick={() =>
                                    setProfileReload(value => value + 1)
                                }
                            >
                                <RefreshCw size={18} />
                                Reintentar
                            </button>
                        </div>
                    ) : (
                        <form
                            className="account-form account-profile-editor"
                            onSubmit={handleSaveCloudProfile}
                        >
                            <div className="account-profile-title">
                                <UserRound size={19} />
                                <h4>Personaliza tu perfil</h4>
                            </div>

                            <p className="account-description">
                                Este perfil te identificará en los
                                espacios compartidos de The Time.
                            </p>

                            {!cloudProfile && (
                                <p className="account-description">
                                    Guarda tus preferencias para
                                    completar tu perfil de cuenta.
                                </p>
                            )}

                            <label>
                                Nombre de cuenta

                                <div className="account-input">
                                    <UserRound size={18} />

                                    <input
                                        value={cloudName}
                                        onChange={event => {
                                            setCloudName(event.target.value);
                                            setProfileMessage('');
                                        }}
                                        placeholder="Tu nombre"
                                        maxLength={80}
                                        required
                                        disabled={
                                            profileSaving ||
                                            busy ||
                                            linkSaving ||
                                            linkLoading ||
                                            profileLinked
                                        }
                                    />
                                </div>
                            </label>

                            <div className="account-color-heading">
                                <Palette size={18} />
                                Color de tu perfil
                            </div>

                            <div className="account-color-picker">
                                {accountColors.map(color => (
                                    <button
                                        key={color.value}
                                        type="button"
                                        className={`account-color ${cloudColor === color.value
                                            ? 'selected'
                                            : ''
                                            }`}
                                        style={{
                                            '--account-swatch': color.value
                                        }}
                                        title={color.name}
                                        aria-label={color.name}
                                        aria-pressed={
                                            cloudColor === color.value
                                        }
                                        disabled={
                                            profileSaving ||
                                            busy ||
                                            linkSaving ||
                                            linkLoading ||
                                            profileLinked
                                        }
                                        onClick={() => {
                                            setCloudColor(color.value);
                                            setProfileMessage('');
                                        }}
                                    >
                                        {cloudColor === color.value && (
                                            <Check size={19} />
                                        )}
                                    </button>
                                ))}
                            </div>

                            <button
                                type="submit"
                                className="account-submit"
                                disabled={
                                    profileSaving ||
                                    busy ||
                                    linkSaving ||
                                    linkLoading ||
                                    profileLinked ||
                                    !cloudName.trim()
                                }
                            >
                                <Save size={18} />

                                {profileSaving
                                    ? 'Guardando...'
                                    : 'Guardar perfil'}
                            </button>

                            {profileMessage && (
                                <p
                                    className="account-profile-feedback"
                                    role="status"
                                >
                                    {profileMessage}
                                </p>
                            )}
                        </form>
                    )}

                    <div className="account-link-card">
                        <div className="account-link-header">
                            <div className="account-link-icon">
                                <Link2 size={21} />
                            </div>

                            <div className="account-link-info">
                                <h4>Vincular perfiles</h4>
                                <p>
                                    Usa el mismo nombre y color en tu perfil
                                    personal y en tu cuenta de The Time.
                                </p>
                            </div>

                            <button
                                type="button"
                                role="switch"
                                aria-label="Vincular perfiles"
                                aria-checked={profileLinked}
                                disabled={
                                    busy ||
                                    linkLoading ||
                                    linkSaving ||
                                    profileLoading ||
                                    profileSaving ||
                                    Boolean(profileError)
                                }
                                onClick={handleLinkToggle}
                                className={`account-link-switch ${profileLinked ? 'enabled' : ''
                                    }`}
                            >
                                <span />
                            </button>
                        </div>

                        <p className="account-link-description">
                            {linkLoading
                                ? 'Consultando preferencias...'
                                : linkError
                                    ? linkError
                                    : profileLinked
                                        ? 'Vinculación configurada.'
                                        : 'Tus perfiles permanecen independientes.'}
                        </p>
                    </div>

                    {profileLinked && (
                        <div
                            className={`account-sync-card ${syncing
                                ? 'syncing'
                                : isProfileSynchronized
                                    ? 'synced'
                                    : 'pending'
                                }`}
                        >
                            <div className="account-sync-header">
                                <div className="account-sync-icon">
                                    {syncing ? (
                                        <RefreshCw size={22} />
                                    ) : pendingSync ? (
                                        <CloudOff size={22} />
                                    ) : !online ? (
                                        <WifiOff size={22} />
                                    ) : (
                                        <Cloud size={22} />
                                    )}
                                </div>

                                <div className="account-sync-info">
                                    <h4>
                                        {syncing
                                            ? 'Sincronizando perfil...'
                                            : pendingSync
                                                ? 'Sincronización pendiente'
                                                : online === null
                                                    ? 'Comprobando conexión...'
                                                    : !online
                                                        ? 'Sin conexión'
                                                        : isProfileSynchronized
                                                            ? 'Perfil sincronizado'
                                                            : hasProfileConflict
                                                                ? 'Diferencias entre perfiles'
                                                                : 'Pendiente de verificación'}
                                    </h4>

                                    <p>
                                        {syncing
                                            ? 'Actualizando tu nombre y color.'
                                            : pendingSync
                                                ? 'Tus cambios están guardados en este dispositivo.'
                                                : !online
                                                    ? 'Podrás verificar tu perfil al recuperar internet.'
                                                    : 'Estado de vinculación de tu perfil personal y tu cuenta.'}
                                    </p>
                                </div>
                            </div>

                            {hasProfileConflict && (
                                <button
                                    type="button"
                                    className="account-sync-retry"
                                    onClick={() => {
                                        setLinkError('');
                                        setLinkSource('');
                                        setShowReconcileDialog(true);
                                    }}
                                >
                                    <RefreshCw size={15} />
                                    Resolver diferencias
                                </button>
                            )}

                            {pendingSync && online && !syncing && (
                                <button
                                    type="button"
                                    className="account-sync-retry"
                                    disabled={linkSaving || busy}
                                    onClick={handleRetrySync}
                                >
                                    <RefreshCw size={15} />
                                    Reintentar sincronización
                                </button>
                            )}
                        </div>
                    )}

                    <div className="account-profile-divider" />

                    <button
                        type="button"
                        className="account-logout"
                        onClick={handleLogout}
                        disabled={busy || profileSaving || linkSaving}
                    >
                        <LogOut size={18} />

                        {busy
                            ? 'Cerrando sesión...'
                            : 'Cerrar sesión'}
                    </button>

                </div>
            ) : (
                <>
                    <div className="account-tabs">
                        <button
                            type="button"
                            disabled={busy}
                            className={mode === 'login' ? 'active' : ''}
                            onClick={() => changeMode('login')}
                        >
                            Iniciar sesión
                        </button>

                        <button
                            type="button"
                            disabled={busy}
                            className={mode === 'register' ? 'active' : ''}
                            onClick={() => changeMode('register')}
                        >
                            Crear cuenta
                        </button>
                    </div>

                    <form
                        className="account-form"
                        onSubmit={handleSubmit}
                    >
                        {mode === 'register' && (
                            <label>
                                Nombre
                                <div className="account-input">
                                    <UserRound size={18} />
                                    <input
                                        value={name}
                                        onChange={(e) => setName(e.target.value)}
                                        placeholder="Tu nombre"
                                        autoComplete="name"
                                        required
                                        disabled={busy}
                                        maxLength={80}
                                    />
                                </div>
                            </label>
                        )}

                        <label>
                            Correo electrónico
                            <div className="account-input">
                                <Mail size={18} />
                                <input
                                    type="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    placeholder="correo@ejemplo.com"
                                    autoComplete="email"
                                    required
                                    disabled={busy}
                                />
                            </div>
                        </label>

                        <label>
                            Contraseña
                            <div className="account-input">
                                <LockKeyhole size={18} />
                                <input
                                    type={showPassword ? 'text' : 'password'}
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    placeholder="Mínimo 8 caracteres"
                                    autoComplete={
                                        mode === 'register'
                                            ? 'new-password'
                                            : 'current-password'
                                    }
                                    required
                                    minLength={8}
                                    disabled={busy}
                                />

                                <button
                                    type="button"
                                    className="account-password-toggle"
                                    aria-label={
                                        showPassword
                                            ? 'Ocultar contraseña'
                                            : 'Mostrar contraseña'
                                    }
                                    onClick={() => setShowPassword(!showPassword)}
                                >
                                    {showPassword
                                        ? <EyeOff size={18} />
                                        : <Eye size={18} />}
                                </button>
                            </div>
                        </label>

                        <button
                            type="submit"
                            className="account-submit"
                            disabled={busy}
                        >
                            {mode === 'login'
                                ? <LogIn size={18} />
                                : <UserPlus size={18} />}

                            {busy
                                ? 'Procesando...'
                                : mode === 'login'
                                    ? 'Iniciar sesión'
                                    : 'Crear mi cuenta'}
                        </button>
                    </form>
                </>
            )}

            {error && (
                <div className="account-error" role="alert">
                    {error}
                </div>
            )}

            {message && (
                <div className="account-message" role="status">
                    {message}
                </div>
            )}

            {(showLinkDialog || showReconcileDialog) && session && (
                <div className="account-link-overlay">
                    <div
                        className="account-link-dialog"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="link-dialog-title"
                    >
                        <div className="account-link-dialog-icon">
                            <Link2 size={28} />
                        </div>

                        <h3 id="link-dialog-title">
                            {showReconcileDialog
                                ? 'Sincronizar tus perfiles'
                                : 'Vincular tus perfiles'}
                        </h3>

                        <p className="account-description">
                            {showReconcileDialog
                                ? 'Detectamos diferencias entre tus perfiles. Elige qué nombre y color deseas conservar.'
                                : 'Elige qué nombre y color quieres utilizar en ambos perfiles.'}
                        </p>

                        <button
                            type="button"
                            className={`account-link-choice ${linkSource === 'personal'
                                ? 'selected'
                                : ''
                                }`}
                            aria-pressed={linkSource === 'personal'}
                            disabled={linkSaving}
                            onClick={() => setLinkSource('personal')}
                        >
                            <span
                                className="account-link-avatar"
                                style={{
                                    background:
                                        personalProfile?.favoriteColor ||
                                        '#8b7cf6'
                                }}
                            >
                                {(
                                    personalProfile?.name || 'U'
                                ).charAt(0).toUpperCase()}
                            </span>

                            <span className="account-link-choice-info">
                                <strong>Conservar perfil personal</strong>
                                <span>{personalProfile?.name}</span>
                                <small>
                                    Usar los datos de este dispositivo.
                                </small>
                            </span>

                            <span className="account-link-radio">
                                {linkSource === 'personal' && (
                                    <Check size={15} />
                                )}
                            </span>
                        </button>

                        <button
                            type="button"
                            className={`account-link-choice ${linkSource === 'cloud'
                                ? 'selected'
                                : ''
                                }`}
                            aria-pressed={linkSource === 'cloud'}
                            disabled={linkSaving}
                            onClick={() => setLinkSource('cloud')}
                        >
                            <span
                                className="account-link-avatar"
                                style={{
                                    background:
                                        cloudProfile?.favorite_color ||
                                        '#8b7cf6'
                                }}
                            >
                                {(
                                    cloudProfile?.display_name || 'U'
                                ).charAt(0).toUpperCase()}
                            </span>

                            <span className="account-link-choice-info">
                                <strong>Conservar perfil de cuenta</strong>
                                <span>{cloudProfile?.display_name}</span>
                                <small>
                                    Usar los datos guardados en la nube.
                                </small>
                            </span>

                            <span className="account-link-radio">
                                {linkSource === 'cloud' && (
                                    <Check size={15} />
                                )}
                            </span>
                        </button>

                        <div className="account-link-notice">
                            <ShieldCheck size={20} />

                            <p>
                                Solo se vincularán tu nombre y color.
                                Tus actividades, notas y recuerdos
                                no se modificarán.
                            </p>
                        </div>

                        {linkError && (
                            <div className="account-error" role="alert">
                                {linkError}
                            </div>
                        )}

                        <div className="account-link-actions">
                            <button
                                type="button"
                                className="account-link-cancel"
                                disabled={linkSaving}
                                onClick={closeLinkDialog}
                            >
                                {showReconcileDialog ? 'Ahora no' : 'Cancelar'}
                            </button>

                            <button
                                type="button"
                                className="account-submit"
                                disabled={!linkSource || linkSaving}
                                onClick={
                                    showReconcileDialog
                                        ? handleReconcileProfiles
                                        : handleConfirmLink
                                }
                            >
                                {linkSaving
                                    ? showReconcileDialog
                                        ? 'Sincronizando...'
                                        : 'Vinculando...'
                                    : showReconcileDialog
                                        ? 'Sincronizar perfiles'
                                        : 'Vincular perfiles'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <ConfirmDialog
                open={showUnlinkDialog && Boolean(accountId)}
                title="¿Desvincular tus perfiles?"
                message="Tu perfil personal y tu cuenta volverán a ser independientes."
                confirmText="Desvincular"
                cancelText="Cancelar"
                danger={false}
                onConfirm={handleConfirmUnlink}
                onCancel={() => setShowUnlinkDialog(false)}
            >
                <div style={{
                    display: 'grid',
                    gap: '12px',
                    textAlign: 'left',
                    fontSize: '13px'
                }}>
                    <div style={{ display: 'flex', gap: '10px' }}>
                        <Check size={18} color="#34d399" />
                        Ambos conservarán su nombre y color actuales.
                    </div>

                    <div style={{ display: 'flex', gap: '10px' }}>
                        <Check size={18} color="#34d399" />
                        No se eliminará ninguna información.
                    </div>

                    <div style={{ display: 'flex', gap: '10px' }}>
                        <Check size={18} color="#34d399" />
                        Podrás volver a vincularlos cuando quieras.
                    </div>
                </div>
            </ConfirmDialog>

            <ConfirmDialog
                open={showReplaceLinkDialog && Boolean(accountId)}
                title="¿Cambiar la cuenta vinculada?"
                message="Tu perfil personal ya está vinculado a otra cuenta de The Time."
                confirmText="Continuar"
                cancelText="Cancelar"
                danger={false}
                onConfirm={() => {
                    setShowReplaceLinkDialog(false);
                    setShowLinkDialog(true);
                }}
                onCancel={() => {
                    setShowReplaceLinkDialog(false);
                    setOtherProfileLink(null);
                }}
            >
                <div style={{
                    display: 'grid',
                    gap: '12px',
                    textAlign: 'left',
                    fontSize: '13px'
                }}>
                    <div style={{ display: 'flex', gap: '10px' }}>
                        <Check size={18} color="#34d399" />
                        La vinculación anterior se desactivará.
                    </div>

                    <div style={{ display: 'flex', gap: '10px' }}>
                        <Check size={18} color="#34d399" />
                        Tus actividades, notas y recuerdos permanecerán intactos.
                    </div>

                    <div style={{ display: 'flex', gap: '10px' }}>
                        <Check size={18} color="#34d399" />
                        No se eliminará ninguna de tus cuentas.
                    </div>

                    {otherProfileLink?.hasPendingChanges && (
                        <div style={{
                            padding: '12px',
                            borderRadius: '12px',
                            background: 'rgba(251, 191, 36, 0.10)',
                            color: '#d9a52c',
                            lineHeight: '1.6'
                        }}>
                            La cuenta anterior tiene cambios pendientes
                            de sincronización. Si completas la nueva
                            vinculación, esos cambios pendientes se descartarán.
                        </div>
                    )}
                </div>
            </ConfirmDialog>

            <div className="account-privacy">
                <ShieldCheck size={20} />

                <p>
                    Crear una cuenta es opcional. Tus actividades,
                    notas y recuerdos permanecen en tu dispositivo.
                </p>
            </div>
        </section>
    );
}
