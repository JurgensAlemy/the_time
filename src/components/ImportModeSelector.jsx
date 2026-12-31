import { uiT } from "../services/i18n";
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
                    <ShieldCheck size={21} />{uiT("Importación nueva")}</h3>

                <p>{uiT("Este ciclo no contiene cursos ni horarios. Puedes importar tus datos directamente.")}</p>
            </div>
        );
    }

    return (
        <div className="icf-card">
            <h3>
                <Layers size={21} />{uiT("Método de importación")}</h3>

            <p>{uiT("Este ciclo ya contiene")}{' '}{existingData.totalCourses}{uiT(" cursos y")}{' '}{existingData.totalSchedules}{uiT(" horarios.")}</p>

            <button
                type="button"
                className={`ims-option ${mode === 'merge' ? 'selected' : ''
                    }`}
                onClick={() => onChange('merge')}
            >
                <Layers size={25} />

                <div>
                    <strong>{uiT("Combinar horarios")}</strong>

                    <small>{uiT("Recomendado")}</small>

                    <p>{uiT("Conserva los datos existentes y agrega los nuevos sin duplicarlos.")}</p>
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
                    <strong>{uiT("Reemplazar horarios")}</strong>

                    <p>{uiT("Sustituye los horarios anteriores por los del documento importado.")}</p>
                </div>

                {mode === 'replace' && (
                    <CheckCircle2 size={20} />
                )}
            </button>

            {mode === 'replace' && (
                <div className="ims-warning">
                    <AlertTriangle size={21} />

                    <p>{uiT("Se eliminarán los")}{' '}{existingData.totalSchedules}
                        {' '}{uiT("horarios anteriores de este ciclo y sus recordatorios. Los cursos y actividades académicas se conservarán.")}</p>
                </div>
            )}

            <div className="ims-protection">
                <ShieldCheck size={18} />

                <span>{uiT("Tus demás ciclos y datos personales no serán modificados.")}</span>
            </div>
        </div>
    );
}