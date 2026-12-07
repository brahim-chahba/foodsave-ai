"use client";

import { useId } from "react";
import type { Level } from "@/lib/food";

export const LEVEL_COLOR: Record<Level, string> = {
  expired: "#e2452b",
  today: "#e2452b",
  soon: "#f2a900",
  fresh: "#2f8f5b",
};

/**
 * A glass jar whose liquid level is the item's remaining freshness (100 − risk score).
 * The level animates when the score changes, e.g. after "Simulate +1 day".
 */
export function Jar({ score, level, size = 96 }: { score: number; level: Level; size?: number }) {
  const id = useId().replace(/:/g, "");
  const fresh = Math.max(6, 100 - score); // keep a sliver visible even when urgent
  const top = 30; // inner top of the jar body
  const bottom = 132;
  const y = bottom - ((bottom - top) * fresh) / 100;
  const color = LEVEL_COLOR[level];

  return (
    <svg width={size} height={(size * 140) / 110} viewBox="0 0 110 140" aria-hidden="true">
      <defs>
        <clipPath id={`body-${id}`}>
          <path d="M18 34 Q18 26 26 26 H84 Q92 26 92 34 V124 Q92 136 80 136 H30 Q18 136 18 124 Z" />
        </clipPath>
        <linearGradient id={`liq-${id}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.95" />
          <stop offset="1" stopColor={color} stopOpacity="0.75" />
        </linearGradient>
      </defs>
      {/* lid */}
      <rect x="24" y="8" width="62" height="16" rx="5" fill="#f2a900" />
      <rect x="24" y="18" width="62" height="6" rx="2" fill="#c98c00" />
      {/* glass body */}
      <path
        d="M18 34 Q18 26 26 26 H84 Q92 26 92 34 V124 Q92 136 80 136 H30 Q18 136 18 124 Z"
        fill="rgba(255,255,255,0.10)"
      />
      <g clipPath={`url(#body-${id})`}>
        <g style={{ transform: `translateY(${y}px)`, transition: "transform 900ms cubic-bezier(.2,.8,.2,1)" }}>
          <path
            d="M0 6 Q14 0 28 6 T56 6 T84 6 T112 6 V140 H0 Z"
            fill={`url(#liq-${id})`}
          />
        </g>
      </g>
      {/* glass edge and highlight */}
      <path
        d="M18 34 Q18 26 26 26 H84 Q92 26 92 34 V124 Q92 136 80 136 H30 Q18 136 18 124 Z"
        fill="none"
        stroke="rgba(255,255,255,0.75)"
        strokeWidth="3"
      />
      <path d="M28 40 V104" stroke="rgba(255,255,255,0.55)" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}
