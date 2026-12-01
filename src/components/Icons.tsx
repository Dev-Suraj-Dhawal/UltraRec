import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

export function BrandMark(props: IconProps) {
  return (
    <svg viewBox="0 0 28 28" fill="none" aria-hidden="true" {...props}>
      <rect x="3" y="11" width="2.5" height="6" rx="1.25" fill="#22D3EE" opacity="0.7" />
      <rect x="7.5" y="7" width="2.5" height="14" rx="1.25" fill="#22D3EE" opacity="0.9" />
      <rect x="12" y="4" width="2.5" height="20" rx="1.25" fill="#38BDF8" />
      <rect x="16.5" y="8" width="2.5" height="12" rx="1.25" fill="#22D3EE" opacity="0.9" />
      <rect x="21" y="10" width="2.5" height="8" rx="1.25" fill="#22D3EE" opacity="0.7" />
    </svg>
  );
}

export function StudioStageIllustration(props: IconProps) {
  return (
    <svg viewBox="0 0 320 170" fill="none" aria-hidden="true" {...props}>
      <defs>
        <linearGradient id="stage-glow" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#0891B2" stopOpacity="0.05" />
        </linearGradient>
        <linearGradient id="card-bg" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#1B2E3B" />
          <stop offset="100%" stopColor="#0E1A24" />
        </linearGradient>
      </defs>

      {/* Pedestal rings */}
      <ellipse cx="160" cy="142" rx="115" ry="18" stroke="#22D3EE" strokeOpacity="0.18" strokeWidth="1" />
      <ellipse cx="160" cy="142" rx="74" ry="11" fill="#22D3EE" fillOpacity="0.1" stroke="#22D3EE" strokeOpacity="0.4" strokeWidth="1.2" />
      <ellipse cx="160" cy="142" rx="34" ry="5" fill="#22D3EE" fillOpacity="0.45" />

      {/* Main Studio Window Card */}
      <rect x="92" y="28" width="136" height="94" rx="12" fill="url(#card-bg)" stroke="#22D3EE" strokeOpacity="0.35" strokeWidth="1.25" />
      {/* Window traffic lights */}
      <circle cx="107" cy="42" r="3" fill="#EF4444" fillOpacity="0.85" />
      <circle cx="117" cy="42" r="3" fill="#F59E0B" fillOpacity="0.85" />
      <circle cx="127" cy="42" r="3" fill="#22C55E" fillOpacity="0.85" />
      <line x1="92" y1="52" x2="228" y2="52" stroke="#22D3EE" strokeOpacity="0.14" strokeWidth="1" />

      {/* Play triangle */}
      <circle cx="160" cy="86" r="21" fill="url(#stage-glow)" stroke="#22D3EE" strokeOpacity="0.45" strokeWidth="1.2" />
      <path d="M155 77.5L169 86L155 94.5V77.5Z" fill="#E0F2FE" />

      {/* Floating Left Crop Card */}
      <rect x="44" y="56" width="38" height="38" rx="9" fill="#13232F" stroke="#22D3EE" strokeOpacity="0.3" strokeWidth="1" />
      <path d="M56 69v-3h3M67 66h3v3M70 79v3h-3M59 82h-3v-3" stroke="#22D3EE" strokeWidth="1.6" strokeLinecap="round" />

      {/* Floating Right Waveform Card */}
      <rect x="236" y="38" width="46" height="30" rx="8" fill="#13232F" stroke="#22D3EE" strokeOpacity="0.3" strokeWidth="1" />
      <rect x="246" y="50" width="2.2" height="6" rx="1" fill="#22D3EE" />
      <rect x="251" y="46" width="2.2" height="14" rx="1" fill="#38BDF8" />
      <rect x="256" y="43" width="2.2" height="20" rx="1" fill="#22D3EE" />
      <rect x="261" y="47" width="2.2" height="12" rx="1" fill="#38BDF8" />
      <rect x="266" y="50" width="2.2" height="6" rx="1" fill="#22D3EE" />

      {/* Floating Right Camera Card */}
      <rect x="238" y="80" width="40" height="34" rx="8" fill="#13232F" stroke="#22D3EE" strokeOpacity="0.3" strokeWidth="1" />
      <rect x="248" y="90" width="14" height="11" rx="2" stroke="#E0F2FE" strokeWidth="1.4" />
      <circle cx="255" cy="95.5" r="2.2" fill="#22D3EE" />
    </svg>
  );
}

export function IconRecord(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <circle cx="10" cy="10" r="7" />
      <circle cx="10" cy="10" r="3.2" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconStop(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" {...props}>
      <rect x="5" y="5" width="10" height="10" rx="2" />
    </svg>
  );
}

export function IconPlay(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M6.2 4.3a.8.8 0 0 1 1.22-.68l8.6 5.7a.8.8 0 0 1 0 1.36l-8.6 5.7A.8.8 0 0 1 6.2 15.7V4.3Z" />
    </svg>
  );
}

export function IconPause(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" {...props}>
      <rect x="5.5" y="4.5" width="3.2" height="11" rx="1" />
      <rect x="11.3" y="4.5" width="3.2" height="11" rx="1" />
    </svg>
  );
}

export function IconMic(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <rect x="7.5" y="2.5" width="5" height="9" rx="2.5" />
      <path d="M4.5 9.5a5.5 5.5 0 0 0 11 0M10 15v2.5M7.5 17.5h5" />
    </svg>
  );
}

export function IconSpeaker(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M3.5 8h3l4-3.5v11L6.5 12h-3V8Z" />
      <path d="M13.5 7.2a4 4 0 0 1 0 5.6M15.8 5a7 7 0 0 1 0 10" />
    </svg>
  );
}

export function IconCamera(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <rect x="2.5" y="5" width="10.5" height="10" rx="2" />
      <path d="m13 8.5 4.5-2.5v8L13 11.5" />
    </svg>
  );
}

export function IconTimer(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <circle cx="10" cy="11" r="6.5" />
      <path d="M10 7.5V11l2.5 1.5M8 2.5h4" />
    </svg>
  );
}

export function IconSnapshot(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M3.5 6.5h2.2l1.3-2h6l1.3 2h2.2a1.5 1.5 0 0 1 1.5 1.5v7.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 2 15.5V8a1.5 1.5 0 0 1 1.5-1.5Z" />
      <circle cx="10" cy="11.5" r="2.75" />
    </svg>
  );
}

export function IconTrim(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <circle cx="5.5" cy="6" r="2.2" />
      <circle cx="5.5" cy="14" r="2.2" />
      <path d="M7.4 7.3 16.5 14M7.4 12.7 16.5 6" />
    </svg>
  );
}

export function IconResize(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <rect x="3" y="4" width="14" height="12" rx="2" />
      <path d="M7 8h6v4H7z" strokeOpacity="0.55" />
    </svg>
  );
}

export function IconDownload(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M10 3.5v9.5m0 0-3.5-3.5M10 13l3.5-3.5M4 16.5h12" />
    </svg>
  );
}

export function IconEdit(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M13.5 3.5a2 2 0 0 1 2.8 2.8L7 15.6l-3.5.9.9-3.5 9.1-9.5Z" />
    </svg>
  );
}

export function IconTrash(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M3.5 5.5h13M8 3.5h4M5.5 5.5l.8 10.5a1.5 1.5 0 0 0 1.5 1.4h4.4a1.5 1.5 0 0 0 1.5-1.4l.8-10.5" />
    </svg>
  );
}

export function IconSun(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" aria-hidden="true" {...props}>
      <circle cx="10" cy="10" r="3.5" />
      <path d="M10 2.5v1.5M10 16v1.5M2.5 10H4M16 10h1.5M4.7 4.7l1.1 1.1M14.2 14.2l1.1 1.1M15.3 4.7l-1.1 1.1M5.8 14.2l-1.1 1.1" />
    </svg>
  );
}

export function IconMoon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M16.2 12.6A6.5 6.5 0 0 1 7.4 3.8a6.5 6.5 0 1 0 8.8 8.8Z" />
    </svg>
  );
}

export function IconFilm(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="m10 9.5 5 2.5-5 2.5v-5Z" fill="currentColor" stroke="none" />
    </svg>
  );
}
