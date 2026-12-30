import { useState, useEffect } from 'react';
import { analyzeUTPSchedule } from '../services/utpScheduleParser';
import ScheduleImportPreview from './ScheduleImportPreview';
import ImportCycleSelector from './ImportCycleSelector';
import '../styles/schedule-import.css';
import { useLiveQuery } from 'dexie-react-hooks';
import { getCycles } from '../services/universityService';
import CycleForm from './CycleForm';
import ImportReminderSettings from './ImportReminderSettings';
import ConfirmDialog from './ConfirmDialog';
import ImportConfirmation from './ImportConfirmation';
import {
    validateImportedCourses,
    inspectImportCycle,
    validateExistingSchedules,
    importAcademicSchedule
} from '../services/scheduleImportService';

import ImportSuccess from './ImportSuccess';

import {
    syncAllScheduleNotifications
} from '../services/scheduleNotificationService';

import {
    ArrowLeft,
    ArrowRight,
    FileText,
    UploadCloud,
    ScanLine,
    CheckCircle2,
    ShieldCheck,
    AlertCircle,
    Sparkles
} from 'lucide-react';

export default function ScheduleImport({
    onBack,
    backRef,
    onNavigationLock,
    selectedCycle = null
}) {
    const cycles = useLiveQuery(getCycles, [], []);
    const [file, setFile] = useState(null);
    const [processing, setProcessing] = useState(false);
    const [progress, setProgress] = useState('');
    const [result, setResult] = useState(null);
    const [draftCourses, setDraftCourses] = useState([]);
    const [error, setError] = useState('');

    const [targetCycleId, setTargetCycleId] = useState(
        selectedCycle?.id || ''
    );

    const [importStep, setImportStep] = useState('review');
    const [newCycleData, setNewCycleData] = useState(null);

    const [reminderEnabled, setReminderEnabled] = useState(true);

    const [reminders, setReminders] = useState([15]);

    const [showExitDialog, setShowExitDialog] = useState(false);

    const [importing, setImporting] = useState(false);

    const [existingData, setExistingData] = useState(null);
    const [importMode, setImportMode] = useState('merge');
    const [checkingCycle, setCheckingCycle] = useState(false);
    const [importError, setImportError] = useState('');

    const [showReplaceDialog, setShowReplaceDialog] = useState(false);
    const [importSummary, setImportSummary] = useState(null);
    const [notificationWarning, setNotificationWarning] = useState('');

    useEffect(() => {
        onNavigationLock?.(true);

        return () => {
            onNavigationLock?.(false);
        };
    }, [onNavigationLock]);

    const targetCycle = targetCycleId === 'new'
        ? newCycleData
        : cycles.find(
            cycle => Number(cycle.id) === Number(targetCycleId)
        );

    const validationErrors = [
        ...validateImportedCourses(draftCourses),

        ...validateExistingSchedules(
            draftCourses,
            existingData,
            importMode
        )
    ];

    useEffect(() => {
        if (!backRef) return;

        backRef.current = () => {

            if (processing || importing) return;

            if (showReplaceDialog) {
                setShowReplaceDialog(false);
                return;
            }

            if (showExitDialog) {
                setShowExitDialog(false);
                return;
            }

            switch (importStep) {
                case 'success':
                    onBack();
                    break;
                case 'confirmation':
                    setImportStep('reminders');
                    break;

                case 'reminders':
                    setImportStep(
                        targetCycleId === 'new'
                            ? 'new-cycle'
                            : 'cycle'
                    );
                    break;

                case 'new-cycle':
                    setImportStep('cycle');
                    break;

                case 'cycle':
                    setImportStep('review');
                    break;

                default:
                    if (result) {
                        setShowExitDialog(true);
                    } else {
                        onBack();
                    }
                    break;
            }
        };

        return () => {
            backRef.current = null;
        };

    }, [
        backRef,
        importStep,
        targetCycleId,
        processing,
        importing,
        showReplaceDialog,
        showExitDialog,
        result,
        onBack
    ]);

    useEffect(() => {
        if (importStep !== 'confirmation') return;

        let cancelled = false;

        async function checkCycle() {
            setCheckingCycle(true);
            setExistingData(null);
            setImportError('');
            setImportMode('merge');

            try {
                const data = await inspectImportCycle(
                    targetCycleId
                );

                if (!cancelled) {
                    setExistingData(data);
                }
            } catch (error) {
                if (!cancelled) {
                    setImportError(error.message);
                }
            } finally {
                if (!cancelled) {
                    setCheckingCycle(false);
                }
            }
        }

        checkCycle();

        return () => {
            cancelled = true;
        };
    }, [importStep, targetCycleId]);

    async function handleImport(replaceConfirmed = false) {
        if (
            importing ||
            importSummary ||
            checkingCycle ||
            !existingData ||
            validationErrors.length > 0 ||
            !targetCycle
        ) {
            return;
        }

        if (importMode === 'replace' && !replaceConfirmed) {
            setShowReplaceDialog(true);
            return;
        }

        setShowReplaceDialog(false);
        setImporting(true);
        setImportError('');
        setNotificationWarning('');

        try {
            const summary = await importAcademicSchedule({
                courses: draftCourses,
                targetCycleId,
                newCycleData,
                mode: importMode,
                reminderEnabled,
                reminders,
                replaceConfirmed,
                expectedSchedules: existingData.schedules
            });

            setImportSummary(summary);

            try {
                const results =
                    await syncAllScheduleNotifications();

                const failed = results.filter(
                    item => item.status === 'error'
                );

                if (failed.length > 0) {
                    setNotificationWarning(
                        `El horario se guardó correctamente, pero ` +
                        `${failed.length} horarios presentan problemas ` +
                        `con sus recordatorios.`
                    );
                }
            } catch (error) {
                setNotificationWarning(
                    'El horario se guardó, pero no se pudieron ' +
                    'sincronizar todas las notificaciones.'
                );
            }

            setImportStep('success');

        } catch (error) {
            console.error('Error de importación:', error);
            setImportError(error.message);
        } finally {
            setImporting(false);
        }
    }

    async function handleAnalyze() {
        if (!file || processing) return;

        setProcessing(true);
        setError('');
        setResult(null);
        setDraftCourses([]);
        setProgress('Preparando documento...');

        try {
            const data = await analyzeUTPSchedule(
                file,
                status => {
                    setProgress(status.message || 'Procesando...');
                }
            );

            setResult(data);

            setDraftCourses(
                structuredClone(data.courses || [])
            );

            console.log('Resultado OCR:', data);

        } catch (error) {
            console.error(error);
            setError(error.message);
        } finally {
            setProcessing(false);
        }
    }

    if (importStep === 'success' && importSummary) {
        return (
            <ImportSuccess
                summary={importSummary}
                cycle={targetCycle}
                notificationWarning={notificationWarning}
                onFinish={onBack}
            />
        );
    }

    if (importStep === 'confirmation') {
        return (
            <>
                <ImportConfirmation
                    courses={draftCourses}
                    cycle={targetCycle}
                    reminderEnabled={reminderEnabled}
                    reminders={reminders}
                    errors={validationErrors}
                    importing={importing}
                    existingData={existingData}
                    importMode={importMode}
                    onModeChange={value => {
                        if (importing) return;

                        setImportMode(value);
                        setImportError('');
                    }}
                    checkingCycle={checkingCycle}
                    importError={importError}
                    onBack={() => {
                        if (!importing) {
                            setImportStep('reminders');
                        }
                    }}
                    onReview={() => {
                        if (!importing) {
                            setImportStep('review');
                        }
                    }}
                    onConfirm={() => handleImport()}
                />

                <ConfirmDialog
                    open={showReplaceDialog}
                    title="¿Reemplazar los horarios?"
                    message="Los horarios anteriores de este ciclo serán sustituidos por los del PDF. Tus cursos y actividades académicas se conservarán."
                    cancelText="Cancelar"
                    confirmText="Reemplazar horarios"
                    onCancel={() => setShowReplaceDialog(false)}
                    onConfirm={() => handleImport(true)}
                >
                    <strong>Horarios que serán eliminados</strong>

                    <p style={{ marginTop: 8 }}>
                        {existingData?.totalSchedules || 0}
                        {' horarios registrados'}
                    </p>

                    <p style={{ marginTop: 8 }}>
                        Sus recordatorios anteriores también
                        serán cancelados durante la sincronización.
                    </p>
                </ConfirmDialog>
            </>
        );
    }

    if (importStep === 'reminders') {
        return (
            <ImportReminderSettings
                enabled={reminderEnabled}
                reminders={reminders}
                onEnabledChange={setReminderEnabled}
                onRemindersChange={setReminders}
                onBack={() => {
                    setImportStep(
                        targetCycleId === 'new'
                            ? 'new-cycle'
                            : 'cycle'
                    );
                }}
                onContinue={() => {
                    setImportStep('confirmation');
                }}
            />
        );
    }

    if (importStep === 'new-cycle') {
        return (
            <CycleForm
                initialData={newCycleData}
                onCancel={() => setImportStep('cycle')}
                onSave={async data => {
                    setNewCycleData(data);
                    setImportStep('reminders');
                }}
            />
        );
    }

    if (importStep === 'cycle') {
        return (
            <ImportCycleSelector
                cycles={cycles}
                targetCycleId={targetCycleId}
                onChange={setTargetCycleId}
                onBack={() => setImportStep('review')}
                onContinue={() => {
                    if (targetCycleId === 'new') {
                        setImportStep('new-cycle');
                    } else {
                        setImportStep('reminders');
                    }
                }}
            />
        );
    }


    return (
        <section className="si-container">

            <button
                type="button"
                className="si-back"
                onClick={() => {
                    if (backRef?.current) {
                        backRef.current();
                    } else {
                        onBack();
                    }
                }}
                disabled={processing}
            >
                <ArrowLeft size={18} />
                Volver
            </button>

            <div className="si-steps">
                {['Documento', 'Revisión', 'Ciclo', 'Recordatorios', 'Confirmar'].map(
                    (step, index) => (
                        <div
                            key={step}
                            className={`si-step ${index === (result ? 1 : 0)
                                    ? 'active'
                                    : result && index === 0
                                        ? 'completed'
                                        : ''
                                }`}
                        >
                            <span>
                                {result && index === 0
                                    ? <CheckCircle2 size={16} />
                                    : index + 1}
                            </span>
                            <small>{step}</small>
                        </div>
                    )
                )}
            </div>

            {!result && (
                <div className="si-hero">
                    <div className="si-hero-icon">
                        <FileText size={36} />
                        <Sparkles
                            size={20}
                            className="si-sparkle"
                        />
                    </div>

                    <small>IMPORTACIÓN INTELIGENTE</small>

                    <h2>Tu horario, en segundos.</h2>

                    <p>
                        Importa tu horario académico y organiza
                        tus clases sin registrarlas una por una.
                    </p>
                </div>
            )}

            <div className="si-upload-card">

                <label className={`si-upload-zone ${file ? 'has-file' : ''
                    } ${processing ? 'is-disabled' : ''}`}>

                    <input
                        type="file"
                        accept=".pdf,application/pdf"
                        disabled={processing}
                        onClick={event => {
                            event.currentTarget.value = '';
                        }}
                        onChange={event => {
                            const selected =
                                event.target.files?.[0];

                            if (!selected) return;

                            if (!selected.name.toLowerCase().endsWith('.pdf')) {
                                setError('Selecciona un archivo PDF válido.');
                                return;
                            }

                            setFile(selected);
                            setResult(null);
                            setDraftCourses([]);
                            setError('');
                        }}
                    />

                    <div className="si-upload-icon">
                        {file
                            ? <FileText size={28} />
                            : <UploadCloud size={30} />}
                    </div>

                    <strong>
                        {file
                            ? file.name
                            : 'Seleccionar documento PDF'}
                    </strong>

                    <small>
                        {file
                            ? `${(file.size / 1024).toFixed(1)} KB · Documento PDF`
                            : 'Selecciona tu horario académico'}
                    </small>

                    <span className="si-file-action">
                        {file ? 'Cambiar archivo' : 'Explorar archivos'}
                    </span>

                </label>

                <button
                    type="button"
                    className="primary-button si-analyze"
                    disabled={!file || processing}
                    onClick={handleAnalyze}
                >
                    <ScanLine size={20} />

                    {processing
                        ? 'Analizando documento...'
                        : result
                            ? 'Volver a analizar PDF'
                            : 'Analizar horario'}
                </button>

                {processing && (
                    <div
                        className="si-processing"
                        role="status"
                        aria-live="polite"
                    >
                        <div className="si-scanner">
                            <FileText size={42} />
                            <div className="si-scan-line" />
                        </div>

                        <strong>Reconociendo tu horario</strong>

                        <p>{progress}</p>

                        <div className="si-progress-track">
                            <div className="si-progress-bar" />
                        </div>

                        <small>
                            Esto puede tardar unos momentos.
                        </small>
                    </div>
                )}

                {error && (
                    <div className="si-error" role="alert">
                        <AlertCircle size={20} />
                        <span>{error}</span>
                    </div>
                )}

                {result && (
                    <div className="si-ready">
                        <CheckCircle2 size={20} />
                        <span>
                            Análisis finalizado. Revisa los datos
                            antes de continuar.
                        </span>
                    </div>
                )}

            </div>

            {!result && !processing && (
                <div className="si-privacy">
                    <ShieldCheck size={22} />
                    <div>
                        <strong>Tu información es privada</strong>
                        <p>
                            El reconocimiento del documento se
                            realiza en tu dispositivo.
                        </p>
                    </div>
                </div>
            )}

            {result && (
                <>
                    <ScheduleImportPreview
                        courses={draftCourses}
                        onChange={setDraftCourses}
                    />

                    <button
                        type="button"
                        className="primary-button si-analyze"
                        disabled={draftCourses.length === 0}
                        onClick={() => setImportStep('cycle')}
                    >
                        Continuar al ciclo académico
                        <ArrowRight size={18} />
                    </button>

                    <details className="sip-raw si-raw">
                        <summary>
                            Ver resultado original del reconocimiento OCR
                        </summary>

                        <p>
                            Confianza OCR: {
                                result.pages?.[0]?.confidence?.toFixed(2)
                                ?? 'No disponible'
                            }
                        </p>

                        <textarea
                            readOnly
                            value={result.text}
                        />
                    </details>
                </>
            )}

            <ConfirmDialog
                open={showExitDialog}
                title="¿Salir de la importación?"
                message="Los cambios que realizaste en tu horario todavía no se han guardado. Si sales ahora, perderás tu progreso."
                cancelText="Seguir editando"
                confirmText="Salir sin guardar"
                onCancel={() => setShowExitDialog(false)}
                onConfirm={() => {
                    setShowExitDialog(false);
                    onBack();
                }}
            >
                <strong>Importación en progreso</strong>

                <p style={{ marginTop: 8 }}>
                    {draftCourses.length} cursos · {
                        draftCourses.reduce(
                            (total, course) =>
                                total + (course.schedules?.length || 0),
                            0
                        )
                    } sesiones
                </p>
            </ConfirmDialog>

        </section>
    );
}
