import { uiT } from "../services/i18n";
import Logo from './Logo';
import '../styles/splash-screen.css';

export default function SplashScreen({ ready = false }) {
  return (
    <div className={`splash-screen ${ready ? 'ready' : ''}`}>
      <div className="splash-glow" />
      <div className="splash-ring splash-ring-one" />
      <div className="splash-ring splash-ring-two" />

      <div className="splash-brand">
        <div className="splash-logo">
          <Logo size={82} />
        </div>

        <div className="splash-name">
          the time<span>.</span>
        </div>
      </div>

      <div className="splash-footer">
        <p className="splash-tagline">{uiT("Tu tiempo, tus recuerdos, tu vida.")}</p>

        <div className="splash-progress">
          <div className="splash-progress-fill" />
        </div>
      </div>
    </div>
  );
}