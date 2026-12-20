import React from 'react';
import appIconUrl from '../assets/app-icon.png';

interface IconProps {
  size?: number;
  className?: string;
}

const baseProps = (size: number, className?: string) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  className,
  'aria-hidden': true
});

export const IconLogo: React.FC<IconProps> = ({ size = 22, className }) => (
  <img
    src={appIconUrl}
    width={size}
    height={size}
    alt=""
    aria-hidden="true"
    draggable={false}
    className={className}
    style={{ display: 'block', width: size, height: size, objectFit: 'contain' }}
  />
);

export const IconPlaySolid: React.FC<IconProps> = ({ size = 11, className }) => (
  <svg width={size} height={size} viewBox="0 0 12 12" className={className} aria-hidden="true">
    <path d="M3 2 L10 6 L3 10 Z" fill="currentColor" />
  </svg>
);

/* Official Lucide precision athletic vector icons (MIT License) */
export const IconFlame: React.FC<IconProps> = ({ size = 19, className }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0a5 5 0 0 1 1-3a1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4"
      fill="currentColor"
      fillOpacity="0.18"
    />
  </svg>
);

export const IconFeather: React.FC<IconProps> = ({ size = 19, className }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M14.086 18.412A2 2 0 0 1 12.67 19H5v-7.672a2 2 0 0 1 .586-1.414L11.75 3.75a6 6 0 1 1 8.49 8.49z"
      fill="currentColor"
      fillOpacity="0.18"
    />
    <path d="M16 8L2 22" />
    <path d="M17.488 15H9" />
  </svg>
);

export const IconOrbit: React.FC<IconProps> = ({ size = 19, className }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M20.341 6.484A10 10 0 0 1 10.266 21.85" />
    <path d="M3.659 17.516A10 10 0 0 1 13.74 2.152" />
    <circle cx="12" cy="12" r="3" fill="currentColor" fillOpacity="0.22" />
    <circle cx="19" cy="5" r="2" fill="currentColor" />
    <circle cx="5" cy="19" r="2" fill="currentColor" />
  </svg>
);

export const IconUnfoldHorizontal: React.FC<IconProps> = ({ size = 19, className }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.95"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M12 10V8" />
    <path d="M12 16v-2" />
    <path d="M12 22v-2" />
    <path d="M12 4V2" />
    <path d="m19 15 3-3-3-3" />
    <path d="M22 12h-6" />
    <path d="m5 15-3-3 3-3" />
    <path d="M8 12H2" />
  </svg>
);

export const IconFootprints: React.FC<IconProps> = ({ size = 19, className }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.85"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M4 16v-2.38C4 11.5 2.97 10.5 3 8c.03-2.72 1.49-6 4.5-6C9.37 2 10 3.8 10 5.5c0 3.11-2 5.66-2 8.68V16a2 2 0 1 1-4 0"
      fill="currentColor"
      fillOpacity="0.18"
    />
    <path
      d="M20 20v-2.38c0-2.12 1.03-3.12 1-5.62-.03-2.72-1.49-6-4.5-6C14.63 6 14 7.8 14 9.5c0 3.11 2 5.66 2 8.68V20a2 2 0 1 0 4 0"
      fill="currentColor"
      fillOpacity="0.18"
    />
    <path d="M16 17h4" />
    <path d="M4 13h4" />
  </svg>
);

export const IconBicepsFlexed: React.FC<IconProps> = ({ size = 19, className }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.85"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M12.409 13.017A5 5 0 0 1 22 15c0 3.866-4 7-9 7-4.077 0-8.153-.82-10.371-2.462-.426-.316-.631-.832-.62-1.362C2.118 12.723 2.627 2 10 2a3 3 0 0 1 3 3 2 2 0 0 1-2 2c-1.105 0-1.64-.444-2-1"
      fill="currentColor"
      fillOpacity="0.16"
    />
    <path d="M15 14a5 5 0 0 0-7.584 2" />
    <path d="M9.964 6.825C8.019 7.977 9.5 13 8 15" />
  </svg>
);

export const IconHand: React.FC<IconProps> = ({ size = 19, className }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.85"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8"
    />
    <path
      d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"
      fill="currentColor"
      fillOpacity="0.16"
    />
  </svg>
);

export const IconPlay: React.FC<IconProps> = ({ size = 16 }) => (
  <svg {...baseProps(size)}>
    <polygon points="6 4 20 12 6 20 6 4" />
  </svg>
);

export const IconPause: React.FC<IconProps> = ({ size = 16 }) => (
  <svg {...baseProps(size)}>
    <line x1="9" y1="5" x2="9" y2="19" />
    <line x1="15" y1="5" x2="15" y2="19" />
  </svg>
);

export const IconSkip: React.FC<IconProps> = ({ size = 16 }) => (
  <svg {...baseProps(size)}>
    <polygon points="5 4 15 12 5 20 5 4" />
    <line x1="19" y1="5" x2="19" y2="19" />
  </svg>
);

export const IconClock: React.FC<IconProps> = ({ size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.8" opacity="0.34" />
    <path d="M12 7.5 V12 L15 14" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const IconVolume: React.FC<IconProps> = ({ size = 16 }) => (
  <svg {...baseProps(size)}>
    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
    <path d="M15.5 8.5a5 5 0 0 1 0 7" />
    <path d="M19 5a10 10 0 0 1 0 14" />
  </svg>
);

export const IconMute: React.FC<IconProps> = ({ size = 16 }) => (
  <svg {...baseProps(size)}>
    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
    <line x1="22" y1="9" x2="16" y2="15" />
    <line x1="16" y1="9" x2="22" y2="15" />
  </svg>
);

export const IconEye: React.FC<IconProps> = ({ size = 16 }) => (
  <svg {...baseProps(size)}>
    <path d="M2 12s3.8-6 10-6 10 6 10 6-3.8 6-10 6-10-6-10-6z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

export const IconCheck: React.FC<IconProps> = ({ size = 14 }) => (
  <svg {...baseProps(size)}>
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

export const IconChevronDown: React.FC<IconProps> = ({ size = 12, className }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M4 6l4 4 4-4" />
  </svg>
);
