import { useState, type ReactNode } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Maximize2, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@ds/utils/cn";

const CARD = "relative overflow-hidden rounded-xl border border-border bg-card shadow-sm";

export type ExpandableCardProps = {
  children: ReactNode;
  /** Layout classes of the card; the expanded window lays its copy of the content out with the same classes. */
  className?: string;
  /** Shows the expand icon (default true); false makes it a plain card. */
  expandable?: boolean;
  /** Heading of the expanded window (also its accessible name). */
  title?: string;
  /** Extra classes for the expanded window's content (e.g. a fixed height for charts). */
  expandedClassName?: string;
  /** Extra classes for the expand button (e.g. top-2 to centre it on a 40 px header). */
  expandButtonClassName?: string;
  testId?: string;
};

/**
 * The card the views are built from: a bordered, rounded panel. When `expandable` (the default), a diagonal
 * two-arrow icon in its top-right corner opens the same content in a large window over a blurred backdrop;
 * Escape, the ✕ or a click outside closes it.
 */
export function ExpandableCard({ children, className, expandable = true, title, expandedClassName, expandButtonClassName, testId }: ExpandableCardProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <div className={cn(CARD, "group/card", className)} data-testid={testId}>
      {children}
      {expandable && (
        <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
          <DialogPrimitive.Trigger asChild>
            <button
              type="button"
              title={t("Common_Expand")}
              aria-label={title ? `${t("Common_Expand")} ${title}` : t("Common_Expand")}
              data-testid={testId ? `${testId}-expand` : undefined}
              className={cn("absolute right-1.5 top-1 z-10 rounded-md border border-border/60 bg-card/80 p-1 text-muted-foreground opacity-60 shadow-sm transition-opacity hover:text-foreground hover:opacity-100 focus-visible:opacity-100 group-hover/card:opacity-100", expandButtonClassName)}
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          </DialogPrimitive.Trigger>
          <DialogPrimitive.Portal>
            <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-scrim/40 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
            <DialogPrimitive.Content
              aria-describedby={undefined}
              className="fixed left-1/2 top-1/2 z-50 flex h-[85vh] w-[min(1400px,92vw)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-xl border border-border bg-card text-foreground shadow-2xl duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95"
              data-testid={testId ? `${testId}-expanded` : undefined}
            >
              <div className="flex shrink-0 items-center border-b border-border px-3 py-2">
                <DialogPrimitive.Title className="flex-1 truncate text-[13px] font-semibold">{title ?? ""}</DialogPrimitive.Title>
                <DialogPrimitive.Close className="rounded-sm p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground" title={t("Common_Close")} aria-label={t("Common_Close")}>
                  <X className="h-4 w-4" />
                </DialogPrimitive.Close>
              </div>
              <div className="min-h-0 flex-1 overflow-auto p-2.5">
                {/* The card's own layout classes, without its box (the window is the box now). */}
                <div className={cn(className, "m-0 h-full min-h-full w-full border-0 shadow-none", expandedClassName)}>{children}</div>
              </div>
            </DialogPrimitive.Content>
          </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
      )}
    </div>
  );
}
