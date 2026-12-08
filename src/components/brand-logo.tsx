"use client";

import { useId } from "react";

interface BrandLogoProps {
  size?: number;
  className?: string;
}

/**
 * Logo vectoriel officiel PressiPro — Concept 1
 * (« Cintre + Col de chemise repassée + Bouton + Étincelle cyan »)
 * avec identifiants de dégradés uniques par instance.
 */
export function BrandLogo({ size = 36, className = "" }: BrandLogoProps) {
  const uid = useId().replace(/:/g, "");
  const bgId = `pp-bg-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      role="img"
      aria-label="PressiPro"
      className={`shrink-0 ${className}`.trim()}
    >
      <defs>
        <linearGradient id={bgId} x1="8" y1="58" x2="58" y2="6" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1E3A8A" />
          <stop offset="52%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#3B82F6" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="16" fill={`url(#${bgId})`} />
      <rect
        x="2.75"
        y="2.75"
        width="58.5"
        height="58.5"
        rx="15.25"
        stroke="white"
        strokeOpacity="0.16"
        strokeWidth="1.5"
      />
      {/* Crochet du cintre */}
      <path
        d="M28.2 18.8C28.2 15.8 30.1 14 32.3 14C34.8 14 36.4 15.7 36.4 17.9C36.4 20.1 34.4 21.3 32 22.7V25.5"
        stroke="#FFFFFF"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Bras du cintre */}
      <path
        d="M19.5 34.5L11.8 39.2C10.4 40.1 11 42.2 12.7 42.2H20.8"
        stroke="#FFFFFF"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M44.5 34.5L52.2 39.2C53.6 40.1 53 42.2 51.3 42.2H43.2"
        stroke="#FFFFFF"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Col supérieur de chemise repassée */}
      <path
        d="M23.5 28.4C26.1 26.6 29 25.8 32 25.8C35 25.8 37.9 26.6 40.5 28.4L38.7 33.4C36.7 31.9 34.4 31.2 32 31.2C29.6 31.2 27.3 31.9 25.3 33.4L23.5 28.4Z"
        fill="#FFFFFF"
      />
      {/* Revers gauche et droit du col en V */}
      <path
        d="M21.4 29.8L29.6 39.2L22.6 47.6L17.8 36.8C17.2 35.4 17.6 33.7 18.7 32.6L21.4 29.8Z"
        fill="#FFFFFF"
      />
      <path
        d="M42.6 29.8L34.4 39.2L41.4 47.6L46.2 36.8C46.8 35.4 46.4 33.7 45.3 32.6L42.6 29.8Z"
        fill="#FFFFFF"
      />
      {/* Bouton central */}
      <circle cx="32" cy="44.2" r="1.9" fill="#FFFFFF" />
      {/* Étincelle blanche de fraîcheur */}
      <path
        d="M48.5 18.5L50.1 22.4L54 24L50.1 25.6L48.5 29.5L46.9 25.6L43 24L46.9 22.4L48.5 18.5Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

/**
 * Wordmark bicolore officiel : « Pressi » (slate/blanc) + « Pro » (bleu royal).
 */
export function BrandWordmark({ className = "text-xl font-extrabold" }: { className?: string }) {
  return (
    <span className={className}>
      <span className="text-slate-900 dark:text-white">Pressi</span>
      <span className="text-primary-600 dark:text-primary-400">Pro</span>
    </span>
  );
}
