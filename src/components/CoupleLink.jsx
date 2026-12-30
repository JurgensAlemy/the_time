import { useEffect, useRef, useState } from 'react';

import {
    Heart,
    Link2,
    RefreshCw,
    Copy,
    Check,
    X,
    Clock,
    Plus
} from 'lucide-react';

import {
    createCoupleInvitation,
    cancelCoupleInvitation,
    previewCoupleInvitation,
    acceptCoupleInvitation
} from '../services/coupleService';

import {
    getAccountSession
} from '../services/authService';

export default function CoupleLink({
    accountId,
    status,
    loading,
    error,
    onRefresh,
    onInteractionChange
}) {
    const [busy, setBusy] = useState(false);
    const [actionError, setActionError] = useState('');
    const [copied, setCopied] = useState(false);
    const [showCancel, setShowCancel] = useState(false);
    const [showJoin, setShowJoin] = useState(false);
    const [joinCode, setJoinCode] = useState('');
    const [invitationPreview, setInvitationPreview] = useState(null);
    const [joinError, setJoinError] = useState('');
    const [joinBusy, setJoinBusy] = useState(false);

    const actionLock = useRef(false);

    useEffect(() => {
        const interacting =
            busy ||
            joinBusy ||
            showJoin ||
            showCancel;

        onInteractionChange?.(interacting);

        return () => {
            onInteractionChange?.(false);
        };
    }, [
        busy,
        joinBusy,
        showJoin,
        showCancel,
        onInteractionChange
    ]);

    const invitation = status?.invitation;

    const unavailable = status?.status === 'unavailable';

    async function verifyAccount() {
        const session = await getAccountSession();

        if (session?.user?.id !== accountId) {
            throw new Error(
                'La cuenta ha cambiado. Vuelve a comprobar tu vinculación.'
            );
        }
    }

    async function handleCreateInvitation() {
        if (
            actionLock.current ||
            loading ||
            error ||
            unavailable ||
            invitation ||
            status?.linked
        ) return;

        actionLock.current = true;

        setBusy(true);
        setActionError('');
        setCopied(false);

        try {
            await verifyAccount();

            await createCoupleInvitation();

            onRefresh();

        } catch (err) {
            setActionError(
                err.message ||
                'No se pudo crear la invitación.'
            );
        } finally {
            actionLock.current = false;
            setBusy(false);
        }
    }

    async function handleCopyCode() {
        if (
            actionLock.current ||
            !invitation?.code ||
            busy ||
            joinBusy ||
            loading
        ) return;

        setActionError('');

        try {
            await navigator.clipboard.writeText(
                invitation.code
            );

            setCopied(true);

        } catch {
            setActionError(
                'No se pudo copiar automáticamente. Puedes seleccionar el código y copiarlo manualmente.'
            );
        }
    }

    async function handleCancelInvitation() {
        if (
            actionLock.current ||
            loading ||
            error ||
            !invitation?.id
        ) return;

        actionLock.current = true;

        setBusy(true);
        setActionError('');

        try {
            await verifyAccount();

            await cancelCoupleInvitation(
                invitation.id
            );

            setShowCancel(false);
            setCopied(false);

            onRefresh();

        } catch (err) {
            setActionError(
                err.message ||
                'No se pudo cancelar la invitación.'
            );
        } finally {
            actionLock.current = false;
            setBusy(false);
        }
    }

    async function handlePreviewInvitation(event) {
        event.preventDefault();

        if (
            actionLock.current ||
            loading ||
            error ||
            unavailable ||
            status?.linked
        ) return;

        const code = joinCode.trim();

        setJoinError('');
        setInvitationPreview(null);

        if (
            !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(code)
        ) {
            setJoinError(
                'Ingresa un código de invitación válido.'
            );
            return;
        }

        actionLock.current = true;
        setJoinBusy(true);

        try {
            await verifyAccount();

            const result = await previewCoupleInvitation(code);

            await verifyAccount();

            if (!result?.invitation_id) {
                throw new Error(
                    'La invitación no está disponible.'
                );
            }

            setInvitationPreview({
                ...result,
                code
            });

        } catch (err) {
            setJoinError(
                err.message ||
                'No se pudo consultar la invitación.'
            );
        } finally {
            actionLock.current = false;
            setJoinBusy(false);
        }
    }

    async function handleAcceptInvitation() {
        if (
            actionLock.current ||
            loading ||
            error ||
            unavailable ||
            status?.linked ||
            !invitationPreview?.code
        ) return;

        actionLock.current = true;
        setJoinBusy(true);
        setJoinError('');

        try {
            await verifyAccount();

            await acceptCoupleInvitation(
                invitationPreview.code
            );

            await verifyAccount();

            setShowJoin(false);
            setJoinCode('');
            setInvitationPreview(null);
            setShowCancel(false);
            setCopied(false);

            onRefresh();

        } catch (err) {
            setJoinError(
                err.message ||
                'No se pudo aceptar la invitación.'
            );
        } finally {
            actionLock.current = false;
            setJoinBusy(false);
        }
    }

    function closeJoinInvitation() {
        if (actionLock.current) return;

        setShowJoin(false);
        setJoinCode('');
        setInvitationPreview(null);
        setJoinError('');
    }

    function formatExpiration(value) {
        if (!value) return '';

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return '';
        }

        return date.toLocaleString('es-PE', {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
            hour: 'numeric',
            minute: '2-digit'
        });
    }

    return (
        <section className="couple-link">

            <div className="couple-link-icon">
                <Heart size={32} />
            </div>

            <h2>Conecta con tu persona especial</h2>

            <p>
                Crea un espacio para compartir momentos,
                deseos, fechas especiales y cartas.
            </p>

            {loading ? (
                <div className="couple-link-loading">
                    <RefreshCw size={20} />

                    <span>
                        Comprobando vinculación...
                    </span>
                </div>

            ) : error ? (
                <div className="couple-link-error">
                    <p>{error}</p>

                    <button
                        type="button"
                        onClick={onRefresh}
                    >
                        <RefreshCw size={16} />
                        Reintentar
                    </button>
                </div>

            ) : unavailable ? (
                <div className="couple-link-error">
                    <p>
                        Tu vinculación no está disponible
                        en este momento.
                    </p>

                    <button
                        type="button"
                        onClick={onRefresh}
                    >
                        <RefreshCw size={16} />
                        Comprobar nuevamente
                    </button>
                </div>

            ) : invitation ? (
                <>
                    <div className="couple-link-status">
                        <Link2 size={20} />

                        <span>
                            Tienes una invitación pendiente
                        </span>
                    </div>

                    <div className="couple-invitation-card">

                        <h3>Tu código de invitación</h3>

                        <p>
                            Comparte este código únicamente
                            con tu persona especial.
                        </p>

                        <div
                            className="couple-invitation-code"
                            style={{
                                overflowWrap: 'anywhere',
                                userSelect: 'text'
                            }}
                        >
                            {invitation.code}
                        </div>

                        <button
                            type="button"
                            onClick={handleCopyCode}
                            disabled={busy || joinBusy}
                        >
                            {copied ? (
                                <Check size={16} />
                            ) : (
                                <Copy size={16} />
                            )}

                            {copied
                                ? 'Código copiado'
                                : 'Copiar código'}
                        </button>

                        <div className="couple-invitation-expiration">
                            <Clock size={15} />

                            <span>
                                Válido hasta el{' '}
                                {formatExpiration(
                                    invitation.expires_at
                                )}
                            </span>
                        </div>

                    </div>

                    {showCancel ? (
                        <div className="couple-cancel-confirm">

                            <h3>¿Cancelar invitación?</h3>

                            <p>
                                El código dejará de ser válido.
                                Podrás crear otra invitación
                                cuando quieras.
                            </p>

                            <button
                                type="button"
                                disabled={busy || joinBusy}
                                onClick={handleCancelInvitation}
                            >
                                {busy
                                    ? 'Cancelando...'
                                    : 'Sí, cancelar'}
                            </button>

                            <button
                                type="button"
                                disabled={busy || joinBusy}
                                onClick={() =>
                                    setShowCancel(false)
                                }
                            >
                                Conservar invitación
                            </button>

                        </div>
                    ) : (
                        <button
                            type="button"
                            disabled={busy || joinBusy}
                            onClick={() => setShowCancel(true)}
                        >
                            <X size={16} />
                            Cancelar invitación
                        </button>
                    )}

                    <button
                        type="button"
                        disabled={busy || joinBusy}
                        onClick={() => {
                            setCopied(false);
                            setShowCancel(false);
                            setActionError('');
                            onRefresh();
                        }}
                    >
                        <RefreshCw size={16} />
                        Actualizar estado
                    </button>
                </>

            ) : (
                <>
                    <div className="couple-link-status">
                        <Link2 size={20} />

                        <span>
                            Todavía no tienes una pareja vinculada
                        </span>
                    </div>

                    <button
                        type="button"
                        disabled={busy || joinBusy}
                        onClick={handleCreateInvitation}
                    >
                        {busy ? (
                            <RefreshCw size={18} />
                        ) : (
                            <Plus size={18} />
                        )}

                        {busy
                            ? 'Creando invitación...'
                            : 'Crear invitación'}
                    </button>
                </>
            )}

            {!loading && !error && !unavailable && !status?.linked && (
                <div className="couple-join-section">

                    {!showJoin ? (
                        <button
                            type="button"
                            className="couple-join-button"
                            disabled={busy || joinBusy || showCancel}
                            onClick={() => {
                                setActionError('');
                                setJoinError('');
                                setShowJoin(true);
                            }}
                        >
                            <Link2 size={18} />
                            Ingresar código de invitación
                        </button>
                    ) : (
                        <div className="couple-join-card">

                            <h3>Únete a tu persona especial</h3>

                            <p>
                                Ingresa el código que te compartió
                                tu persona especial.
                            </p>

                            <form
                                className="couple-join-form"
                                onSubmit={handlePreviewInvitation}
                            >
                                <input
                                    type="text"
                                    placeholder="Pega el código aquí"
                                    value={joinCode}
                                    maxLength={36}
                                    autoComplete="off"
                                    spellCheck={false}
                                    disabled={busy || joinBusy}
                                    onChange={event => {
                                        setJoinCode(event.target.value);
                                        setInvitationPreview(null);
                                        setJoinError('');
                                    }}
                                />

                                <button
                                    type="submit"
                                    disabled={
                                        busy ||
                                        joinBusy ||
                                        !joinCode.trim()
                                    }
                                >
                                    <RefreshCw size={16} />

                                    {joinBusy
                                        ? 'Comprobando...'
                                        : 'Comprobar invitación'}
                                </button>
                            </form>

                            {joinError && (
                                <div
                                    className="couple-link-error"
                                    role="alert"
                                >
                                    <p>{joinError}</p>
                                </div>
                            )}

                            {invitationPreview && (
                                <div className="couple-join-preview">

                                    <div
                                        className="couple-preview-avatar"
                                        style={{
                                            backgroundColor:
                                                invitationPreview.favorite_color ||
                                                '#f472b6'
                                        }}
                                    >
                                        <Heart size={28} />
                                    </div>

                                    <h3>
                                        {invitationPreview.display_name}
                                    </h3>

                                    <p>
                                        Quiere compartir un espacio contigo.
                                    </p>

                                    <p className="couple-join-notice">
                                        Al aceptar, ambas cuentas quedarán vinculadas.
                                        Tus momentos, deseos, fechas y cartas personales
                                        no se compartirán automáticamente.
                                    </p>

                                    <button
                                        type="button"
                                        disabled={busy || joinBusy}
                                        onClick={handleAcceptInvitation}
                                    >
                                        {joinBusy ? (
                                            <RefreshCw size={18} />
                                        ) : (
                                            <Heart size={18} />
                                        )}

                                        {joinBusy
                                            ? 'Procesando...'
                                            : 'Aceptar y vincularnos'}
                                    </button>

                                    <div className="couple-invitation-expiration">
                                        <Clock size={15} />

                                        <span>
                                            Válido hasta el{' '}
                                            {formatExpiration(
                                                invitationPreview.expires_at
                                            )}
                                        </span>
                                    </div>

                                </div>
                            )}

                            <button
                                type="button"
                                className="couple-join-button"
                                disabled={busy || joinBusy}
                                onClick={closeJoinInvitation}
                            >
                                <X size={16} />
                                Cerrar
                            </button>

                        </div>
                    )}

                </div>
            )}

            {actionError && (
                <div
                    className="couple-link-error"
                    role="alert"
                >
                    <p>{actionError}</p>
                </div>
            )}

            <div className="couple-link-privacy">
                Tu información personal seguirá siendo privada.
                Solo compartirás aquello que decidas.
            </div>

        </section>
    );
}