import { Activity, FileText, Gauge, LayoutDashboard, PanelTop, SquareArrowOutUpRight, type LucideIcon } from "lucide-react";
import { cn } from "@ds/utils/cn";

/** The WPF launch bitmaps (NyblIcons\*.png) → icons. */
const LAUNCH_ICONS: Record<string, LucideIcon> = {
  "monitoring.png": Activity,
  "optimization.png": Gauge,
  "summary.png": PanelTop,
  "documents.png": FileText,
  "dashboard.png": LayoutDashboard,
};

/** A grid row's "launch view" icon button; `icon` is the WPF bitmap name or any lucide icon. */
export function LaunchButton({ title, icon, onClick, className }: { title: string; icon: string | LucideIcon; onClick: () => void; className?: string }) {
  const Icon = typeof icon === "string" ? (LAUNCH_ICONS[icon] ?? SquareArrowOutUpRight) : icon;
  return (
    <button
      title={title}
      aria-label={title}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={cn("ds-icon-button h-7 w-7 hover:text-primary", className)}
    >
      <Icon className="h-4 w-4" />
    </button>
  );
}
