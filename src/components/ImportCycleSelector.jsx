import {
    GraduationCap,
    CalendarDays,
    Plus,
    ArrowLeft,
    ArrowRight,
    CheckCircle2
} from 'lucide-react';

import { motion } from 'motion/react';

export default function ImportCycleSelector({
    cycles,
    targetCycleId,
    onChange,
    onBack,
    onContinue
}) {
    return (
        <motion.section
            className="ics-container"
            initial={{ opacity: 0, x: 15 }}
            animate={{ opacity: 1, x: 0 }}
        >
            <div className="ics-heading">
                <GraduationCap size={38} />
                <small>PASO 2 DE 4</small>

                <h2>Selecciona tu ciclo académico</h2>

                <p>
                    Elige dónde deseas guardar los cursos
                    y horarios de tu documento.
                </p>
            </div>

            <div className="ics-options">
                {cycles.map(cycle => (
                    <button
                        type="button"
                        key={cycle.id}
                        className={`ics-option ${targetCycleId === cycle.id
                                ? 'selected'
                                : ''
                            }`}
                        onClick={() => onChange(cycle.id)}
                    >
                        <CalendarDays size={25} />

                        <div className="ics-info">
                            <strong>{cycle.name}</strong>

                            <small>
                                {cycle.startDate} — {cycle.endDate}
                            </small>

                            {cycle.active && (
                                <span>Ciclo activo</span>
                            )}
                        </div>

                        {targetCycleId === cycle.id && (
                            <CheckCircle2 size={22} />
                        )}
                    </button>
                ))}

                <button
                    type="button"
                    className={`ics-option ${targetCycleId === 'new'
                            ? 'selected'
                            : ''
                        }`}
                    onClick={() => onChange('new')}
                >
                    <Plus size={26} />

                    <div className="ics-info">
                        <strong>Crear nuevo ciclo</strong>
                        <small>
                            Inicia una nueva etapa académica.
                        </small>
                    </div>

                    {targetCycleId === 'new' && (
                        <CheckCircle2 size={22} />
                    )}
                </button>
            </div>

            <div className="ics-actions">
                <button
                    type="button"
                    className="ics-back"
                    onClick={onBack}
                >
                    <ArrowLeft size={18} />
                    Atrás
                </button>

                <button
                    type="button"
                    className="primary-button"
                    disabled={!targetCycleId}
                    onClick={onContinue}
                >
                    Continuar
                    <ArrowRight size={18} />
                </button>
            </div>
        </motion.section>
    );
}