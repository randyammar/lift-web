import { Activity, Bell, ChartSpline, FileText, Gauge, Info, List, Square, type LucideIcon } from "lucide-react";
import { cn } from "@ds/utils/cn";

/**
 * The WPF bitmap icons (white glyphs on baked-in purple squares or blue discs, or flat grey glyphs) as line icons
 * that follow the theme colour. Keyed by the bitmap path the views and marker kinds still name, so the data is
 * unchanged; a path not listed here is shown as its bitmap. Same symbols as LaunchButton's grid icons.
 */
const BITMAP_ICONS: Record<string, LucideIcon> = {
  "/lift/icons/monitoring.png": Activity,
  "/lift/gis/monitoring.png": Activity,
  "/lift/icons/optimization.png": Gauge,
  "/lift/gis/optimize.png": Gauge,
  "/lift/icons/documents.png": FileText,
  "/lift/gis/document.png": FileText,
  "/lift/gis/properties.png": Info,
  "/lift/overview/alarm.png": Bell,
  "/lift/gis/selection.png": List,
  "/lift/icons/datapoints.png": ChartSpline,
  "/lift/overview/maximize.png": Square,
};

/** True when `src` is drawn as a themed line icon. */
export const isThemedIcon = (src: string | undefined) => !!src && src in BITMAP_ICONS;

/** A bitmap icon path drawn as a theme-coloured line icon (currentColor), or the bitmap itself when it has no match. */
export function ThemedIcon({ src, className, size = 16 }: { src: string; className?: string; size?: number }) {
  const Icon = BITMAP_ICONS[src];
  if (Icon) return <Icon aria-hidden className={cn("shrink-0", className)} style={{ width: size, height: size }} strokeWidth={1.75} />;
  return <img src={src} alt="" className={cn("shrink-0 object-contain", className)} style={{ width: size, height: size }} />;
}
