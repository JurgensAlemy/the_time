import { uiT } from "../services/i18n";

import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Clock, Sparkles, UserRound, Palette,
  Heart, ArrowRight, ArrowLeft, Check,
  CalendarHeart
} from 'lucide-react';

import {
  DEFAULT_PROFILE,
  educationLevels
} from '../services/profileService';
import '../styles/onboarding.css';
import { GraduationCap } from 'lucide-react';

const colors = [
  { name: uiT('Lavanda'), value: '#8b7cf6' },
  { name: uiT('Rosa'), value: '#f472b6' },
  { name: uiT('Azul'), value: '#60a5fa' },
  { name: uiT('Verde'), value: '#34d399' },
  { name: uiT('Dorado'), value: '#fbbf24' },
  { name: 'Coral', value: '#fb7185' },
  { name: uiT('Turquesa'), value: '#2dd4bf' },
  { name: uiT('Naranja'), value: '#fb923c' }
];

function ColorPicker({ value, onChange }) {
  return (
    <div className="ob-colors">
      {colors.map(color => (
        <motion.button
          key={color.value}
          type="button"
          whileTap={{ scale: 0.88 }}
          className={`ob-color ${value === color.value ? 'selected' : ''}`}
          onClick={() => onChange(color.value)}
          aria-pressed={value === color.value}
          aria-label={color.name}
        >
          <span style={{ background: color.value }}>
            {value === color.value && <Check size={22} />}
          </span>
          <small>{color.name}</small>
        </motion.button>
      ))}
    </div>
  );
}

export default function Onboarding({ onComplete }) {
  const [step, setStep] = useState(0);
  const [history, setHistory] = useState([]);
  const [profile, setProfile] = useState({ ...DEFAULT_PROFILE });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function update(field, value) {
    setProfile(current => ({
      ...current,
      [field]: value
    }));
  }

  function goTo(nextStep) {
    setHistory(current => [...current, step]);
    setStep(nextStep);
  }

  function goBack() {
    if (!history.length) return;

    setStep(history[history.length - 1]);
    setHistory(current => current.slice(0, -1));
  }

  async function finish() {
    if (saving) return;

    setSaving(true);
    setError('');

    try {
      await onComplete({
        ...profile,
        name: profile.name.trim(),
        specialPersonName: profile.specialSectionEnabled
          ? profile.specialPersonName.trim()
          : '',
        anniversaryDate: profile.specialSectionEnabled
          ? profile.anniversaryDate
          : '',
        onboardingCompleted: true
      });
    } catch (err) {
      console.error(err);
      setError(uiT('No se pudo guardar. Inténtalo nuevamente.'));
    } finally {
      setSaving(false);
    }
  }

  const icons = [
    Clock, UserRound, Palette, Heart,
    Sparkles, Heart, CalendarHeart,
    GraduationCap, GraduationCap, Check
  ];

  const StepIcon = icons[step];

  return (
    <div
      className="ob-screen"
      style={{
        '--ob-accent': profile.favoriteColor,
        '--ob-special': profile.specialPersonColor
      }}
    >
      <div className="ob-orb ob-orb-one" />
      <div className="ob-orb ob-orb-two" />

      <header className="ob-header">
        <div className="ob-brand">
          <Clock size={21} />
          <span>the time.</span>
        </div>

        <span className="ob-step">
          {step === 0 ? uiT('Bienvenido') : `${step} / 9`}
        </span>
      </header>

      <div className="ob-progress">
        <motion.div
          animate={{ width: `${((step + 1) / 10) * 100}%` }}
          transition={{ duration: 0.4 }}
        />
      </div>

      <main className="ob-main">
        <AnimatePresence mode="wait">
          <motion.section
            key={step}
            className="ob-content"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -18 }}
            transition={{ duration: 0.3 }}
          >
            <motion.div
              className={`ob-icon ${step >= 3 && step <= 6 ? 'romantic' : ''}`}
              initial={{ scale: 0.7 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', stiffness: 180 }}
            >
              <StepIcon size={42} strokeWidth={1.6} />
            </motion.div>

            {step === 0 && (
              <>
                <span className="ob-eyebrow">
                  <Sparkles size={15} />{uiT("UNA NUEVA EXPERIENCIA")}</span>

                <h1>{uiT("Tu tiempo.")}<br />{uiT("Tu propia historia.")}</h1>

                <p>{uiT("Organiza tus días, cumple tus metas y conserva los momentos que hacen especial tu vida.")}</p>

                <button
                  className="ob-primary"
                  onClick={() => goTo(1)}
                >{uiT("Comenzar ")}<ArrowRight size={20} />
                </button>
              </>
            )}

            {step === 1 && (
              <>
                <h1>{uiT("Empecemos por ti.")}</h1>
                <p>{uiT("¿Cómo te gustaría que te llamemos?")}</p>

                <input
                  className="ob-input"
                  placeholder={uiT("Tu nombre o apodo")}
                  maxLength={40}
                  value={profile.name}
                  onChange={e => update('name', e.target.value)}
                />

                <button
                  className="ob-primary"
                  disabled={!profile.name.trim()}
                  onClick={() => goTo(2)}
                >{uiT("Continuar ")}<ArrowRight size={20} />
                </button>
              </>
            )}

            {step === 2 && (
              <>
                <h1>{uiT("Dale tu propio color.")}</h1>
                <p>{uiT("Elige el color que mejor te represente.")}</p>

                <ColorPicker
                  value={profile.favoriteColor}
                  onChange={value => update('favoriteColor', value)}
                />

                <button
                  className="ob-primary"
                  onClick={() => goTo(3)}
                >{uiT("Continuar ")}<ArrowRight size={20} />
                </button>
              </>
            )}

            {step === 3 && (
              <>
                <h1>{uiT("¿Tienes una persona especial?")}</h1>

                <p>{uiT("Hay personas que convierten los días comunes en recuerdos inolvidables.")}</p>

                <button
                  className="ob-primary"
                  onClick={() => {
                    update('hasSpecialPerson', true);
                    goTo(4);
                  }}
                >
                  <Heart size={20} />{uiT(" Sí, tengo")}</button>

                <button
                  className="ob-secondary"
                  onClick={() => {
                    update('hasSpecialPerson', false);
                    update('specialSectionEnabled', false);
                    goTo(7);
                  }}
                >{uiT("No, continuar")}</button>
              </>
            )}

            {step === 4 && (
              <>
                <h1>{uiT("Un espacio para alguien especial.")}</h1>

                <p>{uiT("¿Te gustaría dedicarle un lugar para guardar recuerdos, fechas y momentos juntos?")}</p>

                <button
                  className="ob-primary"
                  onClick={() => {
                    update('specialSectionEnabled', true);
                    goTo(5);
                  }}
                >{uiT("Sí, me encantaría ")}<Heart size={19} />
                </button>

                <button
                  className="ob-secondary"
                  onClick={() => {
                    update('specialSectionEnabled', false);
                    goTo(7);
                  }}
                >{uiT("Por ahora no")}</button>
              </>
            )}

            {step === 5 && (
              <>
                <h1>{uiT("¿Cómo llamas a esa persona?")}</h1>
                <p>{uiT("Un nombre, un apodo o una palabra especial.")}</p>

                <input
                  className="ob-input"
                  placeholder={uiT("Su nombre o apodo")}
                  maxLength={40}
                  value={profile.specialPersonName}
                  onChange={e =>
                    update('specialPersonName', e.target.value)
                  }
                />

                <h3>{uiT("Elige un color para su espacio")}</h3>

                <ColorPicker
                  value={profile.specialPersonColor}
                  onChange={value =>
                    update('specialPersonColor', value)
                  }
                />

                <button
                  className="ob-primary"
                  disabled={!profile.specialPersonName.trim()}
                  onClick={() => goTo(6)}
                >{uiT("Continuar ")}<ArrowRight size={20} />
                </button>
              </>
            )}

            {step === 6 && (
              <>
                <h1>{uiT("Una fecha para recordar.")}</h1>

                <p>{uiT("Si tienen una fecha de aniversario, puedes guardarla aquí.")}</p>

                <input
                  className="ob-input"
                  type="date"
                  aria-label={uiT("Fecha de aniversario")}
                  value={profile.anniversaryDate}
                  onChange={e =>
                    update('anniversaryDate', e.target.value)
                  }
                />

                <button
                  className="ob-primary"
                  onClick={() => goTo(7)}
                >{uiT("Continuar ")}<ArrowRight size={20} />
                </button>

                <button
                  className="ob-secondary"
                  onClick={() => {
                    update('anniversaryDate', '');
                    goTo(7);
                  }}
                >{uiT("Configurar más adelante")}</button>
              </>
            )}

            {step === 7 && (
              <>
                <h1>{uiT("¿Actualmente estás estudiando?")}</h1>

                <p>{uiT("Organiza tus clases, horarios, tareas y próximos exámenes en un solo lugar.")}</p>

                <button
                  className="ob-primary"
                  onClick={() => {
                    update('studiesEnabled', true);
                    goTo(8);
                  }}
                >
                  <GraduationCap size={21} />{uiT("Sí, estoy estudiando")}</button>

                <button
                  className="ob-secondary"
                  onClick={() => {
                    update('studiesEnabled', false);
                    update('educationLevel', '');
                    goTo(9);
                  }}
                >{uiT("No, continuar")}</button>
              </>
            )}

            {step === 8 && (
              <>
                <h1>{uiT("¿Dónde estás estudiando?")}</h1>

                <p>{uiT("Personaliza tu espacio académico según tu etapa de estudios.")}</p>

                {educationLevels.map(level => (
                  <button
                    key={level.id}
                    type="button"
                    className={
                      profile.educationLevel === level.id
                        ? 'ob-primary'
                        : 'ob-secondary'
                    }
                    onClick={() =>
                      update('educationLevel', level.id)
                    }
                  >
                    {level.label}

                    {profile.educationLevel === level.id && (
                      <Check size={19} />
                    )}
                  </button>
                ))}

                <button
                  className="ob-primary"
                  disabled={!profile.educationLevel}
                  onClick={() => goTo(9)}
                >{uiT("Continuar ")}<ArrowRight size={20} />
                </button>
              </>
            )}

            {step === 9 && (
              <>
                <span className="ob-eyebrow">{uiT("TODO ESTÁ LISTO")}</span>

                <h1>{uiT("Bienvenido, ")}{profile.name.trim()}.</h1>

                <p>{uiT("Desde hoy, cada momento cuenta. The Time es tu espacio personal.")}</p>

                {profile.specialSectionEnabled && (
                  <div className="ob-special-preview">
                    <Heart size={30} />
                    <strong>{profile.specialPersonName}</strong>
                    <span>{uiT("Tu espacio especial")}</span>
                  </div>
                )}

                {error && <p role="alert">{error}</p>}

                <button
                  className="ob-primary"
                  disabled={saving}
                  onClick={finish}
                >
                  {saving ? uiT('Guardando...') : uiT('Entrar a The Time')}
                  <ArrowRight size={20} />
                </button>
              </>
            )}
          </motion.section>
        </AnimatePresence>
      </main>

      <footer className="ob-footer">
        {step > 0 && (
          <button
            className="ob-back"
            disabled={saving}
            onClick={goBack}
          >
            <ArrowLeft size={18} />{uiT(" Volver")}</button>
        )}

        <span>{uiT("Tu tiempo, tus recuerdos, tu vida.")}</span>
      </footer>
    </div>
  );
}
