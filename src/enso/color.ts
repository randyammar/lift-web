/** "#AARRGGBB" / "#RRGGBB" (WPF) → CSS rgba(). Null for missing or fully transparent colours. */
export function wpfColor(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const hex = value.trim().replace(/^#/, "");
  let a = 255,
    r: number,
    g: number,
    b: number;
  if (hex.length === 8) {
    a = parseInt(hex.slice(0, 2), 16);
    r = parseInt(hex.slice(2, 4), 16);
    g = parseInt(hex.slice(4, 6), 16);
    b = parseInt(hex.slice(6, 8), 16);
  } else if (hex.length === 6) {
    r = parseInt(hex.slice(0, 2), 16);
    g = parseInt(hex.slice(2, 4), 16);
    b = parseInt(hex.slice(4, 6), 16);
  } else return null;
  if ([a, r, g, b].some((n) => Number.isNaN(n)) || a === 0) return null;
  return a === 255 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${(a / 255).toFixed(3)})`;
}

/** Relative luminance 0..1 of a "#AARRGGBB" colour (null if unparsable). */
export function luminance(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const hex = value.trim().replace(/^#/, "");
  const rgb = hex.length === 8 ? hex.slice(2) : hex.length === 6 ? hex : null;
  if (!rgb) return null;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(rgb.slice(i, i + 2), 16) / 255);
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/**
 * Saved control colours were picked for WPF's dark panels. In the web light theme a near-white text colour
 * would vanish (and near-black in dark), so those fall back to the panel's own colour.
 */
export function themedForeground(value: unknown, theme: "dark" | "light"): string | null {
  const css = wpfColor(value);
  if (!css) return null;
  const l = luminance(value);
  if (l === null) return css;
  if (theme === "light" && l > 0.8) return null;
  if (theme === "dark" && l < 0.02) return null;
  return css;
}

/**
 * Saved control backgrounds were picked for one WPF theme. A near-white box on the dark theme (or a near-black one on
 * the light theme) would hide the value, so those fall back to the panel's own background; coloured ones stay.
 */
export function themedBackground(value: unknown, theme: "dark" | "light"): string | null {
  const css = wpfColor(value);
  if (!css) return null;
  const l = luminance(value);
  if (l === null) return css;
  if (theme === "dark" && l > 0.6) return null;
  if (theme === "light" && l < 0.05) return null;
  return css;
}
