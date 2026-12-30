import { useId } from 'react';
import '../styles/logo.css';

export default function Logo({
  size = 44,
  className = '',
  color = 'var(--accent, #60a5fa)',
}) {
  const gradientId = useId();

  return (
    <svg
      className={`thetime-logo ${className}`}
      width={size}
      height={size}
      viewBox="0 0 100 100"
      role="img"
      aria-label="The Time"
      style={{ '--logo-color': color }}
    >
      <defs>
        <linearGradient
          id={gradientId}
          x1="0%"
          y1="0%"
          x2="100%"
          y2="100%"
        >
          <stop
            offset="0%"
            className="logo-gradient-light"
          />
          <stop
            offset="50%"
            className="logo-gradient-dark"
          />
          <stop
            offset="100%"
            className="logo-gradient-main"
          />
        </linearGradient>
      </defs>

      {/* Fondo del logo */}
      <rect
        width="100"
        height="100"
        rx="27"
        fill={`url(#${gradientId})`}
      />

      {/* Arco del reloj */}
      <path
        d="M 77 34 A 27 27 0 0 1 40 73"
        className="logo-clock-arc"
        fill="none"
        strokeWidth="6.5"
      />

      {/* Letra T */}
      <path
        d="M 21 23
           Q 25 19 32 19
           H 78
           Q 85 19 84 25
           Q 83 31 76 31
           H 49
           L 32 77
           Q 29 84 23 81
           Q 18 79 21 71
           L 36 31
           H 24
           Q 15 33 16 27
           Q 17 25 21 23 Z"
        fill="#ffffff"
      />

      {/* Manecillas del reloj */}
      <path
        d="M 50 44 L 59 52 L 73 44"
        fill="none"
        stroke="#ffffff"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Centro del reloj */}
      <circle
        cx="59"
        cy="52"
        r="3.7"
        fill="#ffffff"
      />
    </svg>
  );
}