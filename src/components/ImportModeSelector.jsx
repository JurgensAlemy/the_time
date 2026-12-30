import {
    Layers,
    RefreshCw,
    ShieldCheck,
    AlertTriangle,
    CheckCircle2
} from 'lucide-react';

export default function ImportModeSelector({
    existingData,
    mode,
    onChange
}) {
    if (!existingData?.hasExistingData) {
        return (
            <div className="icf-card">
                <h3>
                    <ShieldCheck size={21} />
                    Importación nueva
                </h3>

                <p>
                    Este ciclo no contiene cursos ni horarios.
                    Puedes importar tus datos directamente.
                </p>
            </div>
        );
    }

    return (
        <div className="icf-card">
            <h3>
                <Layers size={21} />
                Método de importación
            </h3>

            <p>
                Este ciclo ya contiene
                {' '}{existingData.totalCourses} cursos y
                {' '}{existingData.totalSchedules} horarios.
            </p>

            <button
                type="button"
                className={`ims-option ${mode === 'merge' ? 'selected' : ''
                    }`}
                onClick={() => onChange('merge')}
            >
                <Layers size={25} />

                <div>
                    <strong>Combinar horarios</strong>

                    <small>Recomendado</small>

                    <p>
                        Conserva los datos existentes y agrega
                        los nuevos sin duplicarlos.
                    </p>
                </div>

                {mode === 'merge' && (
                    <CheckCircle2 size={20} />
                )}
            </button>

            <button
                type="button"
                className={`ims-option ${mode === 'replace' ? 'selected' : ''
                    }`}
                onClick={() => onChange('replace')}
            >
                <RefreshCw size={25} />

                <div>
                    <strong>Reemplazar horarios</strong>

                    <p>
                        Sustituye los horarios anteriores
                        por los del documento importado.
                    </p>
                </div>

                {mode === 'replace' && (
                    <CheckCircle2 size={20} />
                )}
            </button>

            {mode === 'replace' && (
                <div className="ims-warning">
                    <AlertTriangle size={21} />

                    <p>
                        Se eliminarán los
                        {' '}{existingData.totalSchedules}
                        {' '}horarios anteriores de este ciclo
                        y sus recordatorios. Los cursos y
                        actividades académicas se conservarán.
                    </p>
                </div>
            )}

            <div className="ims-protection">
                <ShieldCheck size={18} />

                <span>
                    Tus demás ciclos y datos personales
                    no serán modificados.
                </span>
            </div>
        </div>
    );
}