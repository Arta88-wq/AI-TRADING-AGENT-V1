import React from 'react';
import type { SymbolCode } from '../types/trading';

export const InstrumentBadge: React.FC<{ symbol: SymbolCode; size?: number }> = ({
  symbol,
  size = 34,
}) => {
  if (symbol === 'XAU/USD') {
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="goldTop" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFF0A8" />
            <stop offset="50%" stopColor="#F5C451" />
            <stop offset="100%" stopColor="#D18E19" />
          </linearGradient>
          <linearGradient id="goldSide" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#D99B26" />
            <stop offset="100%" stopColor="#8E5B08" />
          </linearGradient>
        </defs>
        {/* Top bar */}
        <path d="M13 10L27 10L30 16L10 16Z" fill="url(#goldTop)" />
        <path d="M10 16H30L29 20H11L10 16Z" fill="url(#goldSide)" />
        {/* Bottom-left bar */}
        <path d="M5 22L18 22L20 28L3 28Z" fill="url(#goldTop)" />
        <path d="M3 28H20L19 32H4L3 28Z" fill="url(#goldSide)" />
        {/* Bottom-right bar */}
        <path d="M22 22L35 22L37 28L20 28Z" fill="url(#goldTop)" />
        <path d="M20 28H37L36 32H21L20 28Z" fill="url(#goldSide)" />
      </svg>
    );
  }

  if (symbol === 'EUR/USD') {
    const stars = Array.from({ length: 12 }, (_, idx) => {
      const angle = (idx * 30 * Math.PI) / 180;
      const cx = 20 + Math.cos(angle) * 10.5;
      const cy = 20 + Math.sin(angle) * 10.5;
      return <circle key={idx} cx={cx} cy={cy} r={1.35} fill="#FCD34D" />;
    });
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r="18" fill="#1345A3" stroke="#60A5FA" strokeWidth="1.2" />
        {stars}
      </svg>
    );
  }

  if (symbol === 'GBP/USD') {
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
        <defs>
          <clipPath id="gbp-clip">
            <circle cx="20" cy="20" r="18" />
          </clipPath>
        </defs>
        <g clipPath="url(#gbp-clip)">
          <rect x="2" y="2" width="36" height="36" fill="#0B2E78" />
          <path d="M2 2L38 38M38 2L2 38" stroke="#FFFFFF" strokeWidth="6.5" />
          <path d="M2 2L38 38M38 2L2 38" stroke="#DC2626" strokeWidth="3.2" />
          <path d="M20 2V38M2 20H38" stroke="#FFFFFF" strokeWidth="9" />
          <path d="M20 2V38M2 20H38" stroke="#DC2626" strokeWidth="5.2" />
        </g>
        <circle cx="20" cy="20" r="18" fill="none" stroke="#93C5FD" strokeWidth="1.2" />
      </svg>
    );
  }

  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="20" r="18" fill="#F8FAFC" stroke="#FDA4AF" strokeWidth="1.2" />
      <circle cx="20" cy="20" r="8.2" fill="#E11D48" />
    </svg>
  );
};

export const SignalMeterBars: React.FC<{ active?: boolean }> = ({ active = true }) => (
  <svg width="20" height="16" viewBox="0 0 20 16" fill="none" aria-hidden="true">
    <rect x="1" y="9" width="4" height="6" rx="1.2" fill={active ? '#20D6A0' : '#475569'} />
    <rect x="7.5" y="5.5" width="4" height="9.5" rx="1.2" fill={active ? '#20D6A0' : '#475569'} />
    <rect x="14" y="1.5" width="4" height="13.5" rx="1.2" fill={active ? '#20D6A0' : '#475569'} />
  </svg>
);

export const ConfidenceGauge: React.FC<{
  percent: number;
  accentColor: string;
}> = ({ percent, accentColor }) => {
  const clamped = Math.max(0, Math.min(100, percent));
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clamped / 100);

  return (
    <div className="relative w-[78px] h-[78px] flex items-center justify-center shrink-0">
      <svg width="78" height="78" viewBox="0 0 78 78" className="-rotate-90">
        <circle
          cx="39"
          cy="39"
          r={radius}
          fill="rgba(7, 20, 38, 0.72)"
          stroke="rgba(56, 189, 248, 0.18)"
          strokeWidth="5"
        />
        <circle
          cx="39"
          cy="39"
          r={radius}
          fill="none"
          stroke={accentColor}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{ filter: `drop-shadow(0 0 6px ${accentColor})` }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-[9px] text-[#9BB8DC] leading-none">Konfluensi</span>
        <span className="font-mono text-sm font-bold text-white tabular-nums mt-0.5">
          {clamped}%
        </span>
      </div>
    </div>
  );
};

export const WorldDotBackdrop: React.FC = () => (
  <svg
    className="pointer-events-none absolute right-0 top-0 h-56 w-80 opacity-35 dark:opacity-50"
    viewBox="0 0 320 220"
    fill="none"
    aria-hidden="true"
  >
    <defs>
      <radialGradient id="globeGlow" cx="65%" cy="35%" r="60%">
        <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.45" />
        <stop offset="65%" stopColor="#1677F8" stopOpacity="0.12" />
        <stop offset="100%" stopColor="#071426" stopOpacity="0" />
      </radialGradient>
    </defs>
    <circle cx="220" cy="70" r="115" fill="url(#globeGlow)" />
    <circle cx="220" cy="70" r="88" stroke="#38BDF8" strokeOpacity="0.24" strokeDasharray="2 5" />
    <ellipse cx="220" cy="70" rx="46" ry="88" stroke="#38BDF8" strokeOpacity="0.18" strokeDasharray="2 5" />
    <ellipse cx="220" cy="70" rx="88" ry="34" stroke="#38BDF8" strokeOpacity="0.18" strokeDasharray="2 5" />
  </svg>
);
