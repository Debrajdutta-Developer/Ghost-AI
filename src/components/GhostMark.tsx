import { useId } from 'react';

interface GhostMarkProps {
  className?: string;
}

/**
 * Original geometric spectral-prism emblem for GHOST AI.
 * Uses a unique SVG gradient ID per mount so hidden responsive containers
 * never shadow visible SVG defs.
 */
export function GhostMark({ className = 'w-6 h-6' }: GhostMarkProps) {
  const gradId = useId();

  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id={gradId} x1="4" y1="3" x2="24" y2="25" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2B5CE6" />
          <stop offset="100%" stopColor="#0D9488" />
        </linearGradient>
      </defs>
      <path
        d="M14 2.5L23.5 8V20L14 25.5L4.5 20V8L14 2.5Z"
        stroke={`url(#${gradId})`}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M14 7.5L19.5 14L14 20.5L8.5 14L14 7.5Z"
        fill={`url(#${gradId})`}
        fillOpacity="0.16"
        stroke={`url(#${gradId})`}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <circle cx="14" cy="14" r="2.2" fill={`url(#${gradId})`} />
    </svg>
  );
}
