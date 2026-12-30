import {
    useCallback,
    useEffect,
    useRef,
    useState
} from 'react';
import {
    Heart,
    RefreshCw,
    Unlink,
    AlertTriangle
} from 'lucide-react';

import {
    syncSharedPlanOperations
} from '../services/sharedPlanOperationsService';

import CoupleLink from './CoupleLink';
import CoupleCelebration from './CoupleCelebration';
import SharedSpaceSections from './SharedSpaceSections';
import { createPortal } from 'react-dom';
import { getCloudProfile } from '../services/cloudProfileService';

import {
    syncSharedMomentOperations
} from '../services/sharedSpaceService';

import {
    getCoupleStatus,
    endCouple
} from '../services/coupleService';

import {
    isNetworkConnected,
    subscribeToNetwork
} from '../services/networkService';

import {
    getAccountSession,
    subscribeToAccount
} from '../services/authService';

import {
    syncSharedLetters
} from '../services/sharedLetterCacheService';

import OfflineSharedSpace from './OfflineSharedSpace';

import {
    saveSharedCoupleState,
    finalizeCachedSharedSpace
} from '../services/sharedSpaceCacheService';

import '../styles/shared-space.css';

export default function SharedSpace({
    profile,
    notificationTarget = null,
    onNotificationHandled
}) {
    const [accountId, setAccountId] = useState(null);
    const [networkConnected, setNetworkConnected] =
        useState(null);
    const [sessionLoading, setSessionLoading] = useState(true);
    const [sessionError, setSessionError] = useState('');
    const [status, setStatus] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [reload, setReload] = useState(0);
    const [backgroundError, setBackgroundError] = useState('');
    const [unlinkTarget, setUnlinkTarget] = useState(null);
    const [unlinkBusy, setUnlinkBusy] = useState(false);
    const [unlinkError, setUnlinkError] = useState('');
    const [celebrationKey, setCelebrationKey] = useState(null);
    const seenCelebrationsRef = useRef(new Set());
    const unlinkLockRef = useRef(false);
    const statusRequestRef = useRef(0);

    const interactionRef = useRef(false);
    const interactionRevisionRef = useRef(0);

    const handleInteractionChange = useCallback(
        interacting => {
            interactionRef.current = interacting;

            if (interacting) {
                interactionRevisionRef.current++;
            }
        },
        []
    );

    useEffect(() => {
        let active = true;
        let sessionChanged = false;

        const unsubscribe = subscribeToAccount(session => {
            if (!active) return;

            sessionChanged = true;
            setAccountId(session?.user?.id || null);
            setSessionError('');
            setSessionLoading(false);
        });

        getAccountSession()
            .then(session => {
                if (!active || sessionChanged) return;

                setAccountId(session?.user?.id || null);
            })
            .catch(() => {
                if (!active || sessionChanged) return;

                setSessionError(
                    'No se pudo comprobar tu sesión.'
                );
            })
            .finally(() => {
                if (active) {
                    setSessionLoading(false);
                }
            });

        return () => {
            active = false;
            unsubscribe();
        };
    }, []);

    useEffect(() => {
        let active = true;
        let requesting = false;
        let lastConnected = null;

        const requestId = ++statusRequestRef.current;

        setStatus(null);
        setError('');
        setBackgroundError('');

        if (!accountId) {
            setLoading(false);
            return;
        }

        setLoading(true);

        function isCurrentRequest() {
            return (
                active &&
                statusRequestRef.current === requestId
            );
        }

        async function loadStatus(silent = false) {
            if (!isCurrentRequest() || requesting) return;

            if (silent && interactionRef.current) return;

            const interactionRevision =
                interactionRevisionRef.current;

            requesting = true;

            if (!silent) {
                setLoading(true);
                setError('');
            }

            try {
                const connected = await isNetworkConnected();

                if (!isCurrentRequest()) return;

                setNetworkConnected(connected);

                if (!connected) {
                    throw new Error(
                        'No tienes conexión a internet.'
                    );
                }

                if (!isCurrentRequest()) return;

                const result = await getCoupleStatus();

                let ownProfile = null;

                if (result?.linked) {
                    try {
                        const profile = await getCloudProfile();

                        if (profile?.id === accountId) {
                            ownProfile = profile;
                        }
                    } catch (profileError) {
                        console.warn(
                            'No se pudo recuperar el perfil propio.',
                            profileError
                        );
                    }
                }

                if (!isCurrentRequest()) return;

                const currentSession = await getAccountSession();

                if (!isCurrentRequest()) return;

                if (currentSession?.user?.id !== accountId) {
                    throw new Error(
                        'La cuenta ha cambiado.'
                    );
                }

                if (
                    silent &&
                    (
                        interactionRef.current ||
                        interactionRevisionRef.current !== interactionRevision
                    )
                ) {
                    return;
                }

                try {
                    await saveSharedCoupleState({
                        accountId,
                        status: result
                    });
                } catch (cacheError) {
                    console.warn(
                        'No se pudo guardar el estado de vinculación.',
                        cacheError
                    );
                }

                if (!isCurrentRequest()) return;

                if (result?.linked && result?.couple_id) {
                    const context = {
                        accountId,
                        coupleId: result.couple_id
                    };

                    try {
                        await syncSharedMomentOperations(context);
                    } catch (syncError) {
                        console.warn(
                            'Sincronización de recuerdos pendiente.',
                            syncError
                        );
                    }

                    try {
                        await syncSharedPlanOperations(context);
                    } catch (syncError) {
                        console.warn(
                            'Sincronización de deseos y fechas pendiente.',
                            syncError
                        );
                    }
                }

                if (!isCurrentRequest()) return;

                try {
                    await syncSharedLetters({
                        accountId,

                        activeCoupleId: result?.linked
                            ? result.couple_id
                            : null
                    });
                } catch (letterError) {
                    console.warn(
                        'La sincronización de cartas sigue pendiente.',
                        letterError
                    );
                }

                if (!isCurrentRequest()) return;

                setStatus(previous => ({
                    accountId,
                    data: result,
                    ownProfile: result?.linked
                        ? ownProfile || (
                            previous?.accountId === accountId
                                ? previous.ownProfile
                                : null
                        )
                        : null
                }));

                setError('');
                setBackgroundError('');

            } catch (err) {
                if (!isCurrentRequest()) return;

                const message =
                    err.message ||
                    'No se pudo consultar Nuestro espacio.';

                if (silent) {
                    setBackgroundError(message);
                } else {
                    setError(message);
                }

            } finally {
                requesting = false;

                if (isCurrentRequest()) {
                    setLoading(false);
                }
            }
        }

        function refreshSilently() {
            if (document.visibilityState !== 'visible') {
                return;
            }

            void loadStatus(true);
        }

        function handleVisibilityChange() {
            if (document.visibilityState === 'visible') {
                refreshSilently();
            }
        }

        const unsubscribeNetwork = subscribeToNetwork(
            connected => {
                const wasConnected = lastConnected;

                lastConnected = connected;
                setNetworkConnected(connected);

                if (!connected) {
                    setBackgroundError(
                        'Sin conexión a internet.'
                    );
                    return;
                }

                if (wasConnected === false) {
                    refreshSilently();
                }
            }
        );

        const interval = window.setInterval(() => {
            if (lastConnected !== false) {
                refreshSilently();
            }
        }, 30000);

        document.addEventListener(
            'visibilitychange',
            handleVisibilityChange
        );

        void loadStatus();

        return () => {
            active = false;

            window.clearInterval(interval);

            unsubscribeNetwork();

            document.removeEventListener(
                'visibilitychange',
                handleVisibilityChange
            );
        };
    }, [accountId, reload]);

    const coupleStatus =
        status?.accountId === accountId
            ? status.data
            : null;

    const ownProfile =
        status?.accountId === accountId
            ? status.ownProfile
            : null;

    const ownName =
        ownProfile?.display_name || 'Tú';

    const ownColor =
        ownProfile?.favorite_color || '#8b7cf6';

    const partner = coupleStatus?.partner;

    const partnerName =
        partner?.display_name || 'Tu persona especial';

    const partnerColor =
        partner?.favorite_color || '#f472b6';

    const currentCelebrationKey =
        accountId && coupleStatus?.linked && coupleStatus?.couple_id
            ? `thetime:coupleCelebration:${accountId}:${coupleStatus.couple_id}`
            : null;

    useEffect(() => {
        if (!currentCelebrationKey) {
            setCelebrationKey(null);
            return;
        }

        if (
            loading ||
            error ||
            backgroundError ||
            !ownProfile ||
            !partner?.display_name
        ) return;

        if (
            seenCelebrationsRef.current.has(currentCelebrationKey)
        ) return;

        try {
            const alreadySeen = localStorage.getItem(
                currentCelebrationKey
            );

            if (alreadySeen === 'true') return;

        } catch (err) {
            console.warn(
                'No se pudo consultar el registro de celebración.',
                err
            );
        }

        setCelebrationKey(currentCelebrationKey);

    }, [
        currentCelebrationKey,
        loading,
        error,
        backgroundError,
        ownProfile,
        partner?.display_name
    ]);

    function closeCoupleCelebration() {
        if (!celebrationKey) return;

        seenCelebrationsRef.current.add(celebrationKey);

        try {
            localStorage.setItem(
                celebrationKey,
                'true'
            );
        } catch (err) {
            console.warn(
                'No se pudo guardar el registro de celebración.',
                err
            );
        }

        setCelebrationKey(null);
    }

    function formatLinkedDate(value) {
        if (!value) return '';

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) return '';

        return date.toLocaleDateString('es-PE', {
            day: 'numeric',
            month: 'long',
            year: 'numeric'
        });
    }

    function refreshStatus() {
        setReload(value => value + 1);
    }

    const showUnlink = Boolean(
        unlinkTarget &&
        unlinkTarget.accountId === accountId &&
        unlinkTarget.coupleId === coupleStatus?.couple_id
    );

    function openUnlinkConfirmation() {
        if (
            unlinkLockRef.current ||
            backgroundError ||
            !coupleStatus?.linked ||
            !coupleStatus?.couple_id
        ) return;

        handleInteractionChange(true);

        setUnlinkError('');

        setUnlinkTarget({
            accountId,
            coupleId: coupleStatus.couple_id
        });
    }

    function closeUnlinkConfirmation() {
        if (unlinkLockRef.current) return;

        setUnlinkTarget(null);
        setUnlinkError('');

        handleInteractionChange(false);
    }

    async function handleEndCouple() {
        if (
            unlinkLockRef.current ||
            !showUnlink ||
            !coupleStatus?.linked
        ) return;

        unlinkLockRef.current = true;

        setUnlinkBusy(true);
        setUnlinkError('');

        try {
            if (!(await isNetworkConnected())) {
                throw new Error(
                    'Necesitas internet para finalizar la vinculación.'
                );
            }

            const session = await getAccountSession();

            if (session?.user?.id !== unlinkTarget.accountId) {
                throw new Error(
                    'La cuenta ha cambiado.'
                );
            }

            await endCouple(unlinkTarget.coupleId);

            window.dispatchEvent(
                new Event('thetime:shared-reminders-changed')
            );

            try {
                await finalizeCachedSharedSpace({
                    accountId: unlinkTarget.accountId,
                    coupleId: unlinkTarget.coupleId
                });
            } catch (cacheError) {
                console.warn(
                    'Se finalizó la vinculación, pero falta actualizar la copia local.',
                    cacheError
                );
            }

            setUnlinkTarget(null);
            setUnlinkError('');

            handleInteractionChange(false);

            refreshStatus();

        } catch (err) {
            setUnlinkError(
                err.message ||
                'No se pudo finalizar la vinculación.'
            );
        } finally {
            unlinkLockRef.current = false;
            setUnlinkBusy(false);
        }
    }

    useEffect(() => {
        if (!showUnlink) {
            setUnlinkTarget(null);
            setUnlinkError('');
        }
    }, [showUnlink, accountId]);

    return (
        <div className="shared-space">

            {celebrationKey &&
                celebrationKey === currentCelebrationKey &&
                coupleStatus?.linked &&
                createPortal(
                    <CoupleCelebration
                        key={celebrationKey}
                        ownName={ownName}
                        ownColor={ownColor}
                        partnerName={partnerName}
                        partnerColor={partnerColor}
                        soundEnabled={profile?.notificationSound !== false}
                        vibrationEnabled={profile?.notificationVibration !== false}
                        onClose={closeCoupleCelebration}
                    />,
                    document.body
                )
            }

            <header className="shared-space-header">
                <Heart size={26} />

                <div>
                    <h2>Nuestro espacio</h2>
                    <p>Un lugar para los dos</p>
                </div>
            </header>

            {sessionLoading ? (
                <div className="shared-space-loading">
                    <RefreshCw size={22} />
                    <p>Comprobando tu cuenta...</p>
                </div>
            ) : sessionError ? (
                <div className="shared-space-empty">
                    <p>{sessionError}</p>
                </div>
            ) : !accountId ? (
                <div className="shared-space-empty">
                    <Heart size={36} />

                    <h3>Un espacio para compartir</h3>

                    <p>
                        Inicia sesión desde Mi cuenta
                        para vincularte con tu persona especial.
                    </p>
                </div>
            ) : networkConnected === false ? (

                <OfflineSharedSpace
                    key={accountId}
                    accountId={accountId}
                    notificationTarget={notificationTarget}
                    onNotificationHandled={onNotificationHandled}
                />

            ) : loading || error || !coupleStatus?.linked ? (
                <CoupleLink
                    key={accountId}
                    accountId={accountId}
                    status={coupleStatus}
                    loading={loading || (!coupleStatus && !error)}
                    error={error}
                    onRefresh={refreshStatus}
                    onInteractionChange={handleInteractionChange}
                />
            ) : (
                <>
                    <div className="shared-space-connected">

                        <div className="shared-connected-status">
                            <span className="shared-connected-dot" />
                            Vinculación activa
                        </div>

                        <div className="shared-couple-avatars">

                            <div className="shared-couple-person">

                                <div
                                    className="shared-partner-avatar"
                                    style={{
                                        '--partner-color': ownColor
                                    }}
                                >
                                    <span>
                                        {ownName.charAt(0).toUpperCase()}
                                    </span>
                                </div>

                                <strong>{ownName}</strong>

                                <small>Tú</small>

                            </div>

                            <div className="shared-couple-connection">
                                <div className="shared-couple-line" />

                                <div className="shared-couple-heart">
                                    <Heart size={26} fill="currentColor" />
                                </div>

                                <div className="shared-couple-line" />
                            </div>

                            <div className="shared-couple-person">

                                <div
                                    className="shared-partner-avatar"
                                    style={{
                                        '--partner-color': partnerColor
                                    }}
                                >
                                    <span>
                                        {partnerName.charAt(0).toUpperCase()}
                                    </span>
                                </div>

                                <strong>{partnerName}</strong>

                                <small>Tu persona especial</small>

                            </div>

                        </div>

                        <div className="shared-connected-heading">
                            <h3>Nuestra historia, juntos</h3>

                            <p>
                                Tú y <strong>{partnerName}</strong>
                                {' '}ahora tienen un espacio para los dos.
                            </p>
                        </div>

                        {coupleStatus.created_at && (
                            <div className="shared-connected-date">
                                <span>Conectados desde</span>

                                <strong>
                                    {formatLinkedDate(coupleStatus.created_at)}
                                </strong>
                            </div>
                        )}

                        <div className="shared-connected-message">
                            Cada momento compartido será una nueva
                            página de su historia.
                        </div>

                        {backgroundError && (
                            <div
                                className="shared-connection-warning"
                                role="status"
                            >
                                <strong>Estado sin actualizar</strong>

                                <p>{backgroundError}</p>

                                <small>
                                    Estás viendo el último estado consultado.
                                    Se actualizará automáticamente cuando
                                    sea posible.
                                </small>
                            </div>
                        )}

                        <button
                            type="button"
                            onClick={refreshStatus}
                            disabled={showUnlink || unlinkBusy || Boolean(backgroundError)}
                        >
                            <RefreshCw size={16} />
                            Actualizar estado
                        </button>

                        <div className="shared-unlink-section">

                            {!showUnlink ? (
                                <button
                                    type="button"
                                    className="shared-unlink-button"
                                    disabled={unlinkBusy || Boolean(backgroundError)}
                                    onClick={openUnlinkConfirmation}
                                >
                                    <Unlink size={15} />
                                    Finalizar vinculación
                                </button>
                            ) : (
                                <div className="shared-unlink-confirm">

                                    <div className="shared-unlink-icon">
                                        <AlertTriangle size={26} />
                                    </div>

                                    <h3>¿Finalizar la vinculación?</h3>

                                    <p>
                                        Tú y <strong>{partnerName}</strong> dejarán
                                        de estar vinculados en Nuestro espacio.
                                    </p>

                                    <div className="shared-unlink-notice">
                                        <p>
                                            Tu información personal permanecerá intacta.
                                        </p>

                                        <p>
                                            Los recuerdos compartidos ya descargados
                                            se conservarán como historial de solo lectura.
                                        </p>

                                        <p>
                                            Los cambios pendientes de sincronización
                                            de esta vinculación serán descartados.
                                        </p>
                                    </div>

                                    <p>
                                        Si desean volver a conectarse, deberán
                                        crear una nueva invitación.
                                    </p>

                                    {unlinkError && (
                                        <div
                                            className="shared-unlink-error"
                                            role="alert"
                                        >
                                            {unlinkError}
                                        </div>
                                    )}

                                    <button
                                        type="button"
                                        className="shared-unlink-keep"
                                        disabled={unlinkBusy}
                                        onClick={closeUnlinkConfirmation}
                                    >
                                        Conservar vinculación
                                    </button>

                                    <button
                                        type="button"
                                        className="shared-unlink-confirm-button"
                                        disabled={unlinkBusy || Boolean(backgroundError)}
                                        onClick={handleEndCouple}
                                    >
                                        {unlinkBusy ? (
                                            <RefreshCw size={16} />
                                        ) : (
                                            <Unlink size={16} />
                                        )}

                                        {unlinkBusy
                                            ? 'Finalizando...'
                                            : 'Sí, finalizar vinculación'}
                                    </button>

                                </div>
                            )}

                        </div>

                    </div>

                    {!backgroundError &&
                        !showUnlink &&
                        coupleStatus?.couple_id && (
                            <SharedSpaceSections
                                key={`${accountId}:${coupleStatus.couple_id}`}
                                accountId={accountId}
                                coupleId={coupleStatus.couple_id}
                                partnerName={partnerName}
                                ownName={ownName}
                                notificationTarget={notificationTarget}
                                onNotificationHandled={onNotificationHandled}
                            />
                        )}
                </>
            )}

            {accountId &&
                networkConnected === true &&
                !loading &&
                !error &&
                !backgroundError &&
                !showUnlink &&
                coupleStatus && (
                    <OfflineSharedSpace
                        key={`history:${accountId}:${coupleStatus.couple_id}:${reload}`}
                        accountId={accountId}
                        historyOnly={true}
                    />
                )}

        </div>
    );
}