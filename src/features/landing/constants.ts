import type React from "react";
import { useTheme } from "@ds/theme/theme";

/**
 * Real screen captures of the web app (scripts/capture-landing.mjs), taken against a live Director in a
 * maximized 1920x945 window in BOTH themes and converted to WebP. Nothing here is a drawn mock-up — the landing
 * only ever shows the actual product, in the theme the visitor picked.
 */
export type Screen =
  | "dash"
  | "well-status"
  | "map-street"
  | "map-aerial"
  | "map-well"
  | "well-panel"
  | "esp-well"
  | "wellbore"
  | "monitoring"
  | "optimization"
  | "trend"
  | "trend-card"
  | "diagnostics";

export const shot = (name: Screen, dark: boolean) => `/assets/landing/${name}-${dark ? "dark" : "light"}.webp`;

/** Size of the full-screen captures (CSS px), used for frame aspect ratios. */
export const SCREEN = { w: 1920, h: 945 };

export function useIsDark() {
  return useTheme().theme === "dark";
}

export const EASE = [0.22, 1, 0.36, 1] as const;

export const fadeUp = {
  hidden: { opacity: 0, y: 28 },
  show: { opacity: 1, y: 0, transition: { duration: 0.7, ease: EASE } },
};

/** Mouse-follow spotlight highlight — see .spotlight-card in landing.css. */
export function onSpotlightMove(e: React.MouseEvent<HTMLElement>) {
  const el = e.currentTarget;
  const rect = el.getBoundingClientRect();
  el.style.setProperty("--mx", `${e.clientX - rect.left}px`);
  el.style.setProperty("--my", `${e.clientY - rect.top}px`);
}
