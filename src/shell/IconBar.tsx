import { useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@ds/utils/cn";
import { Popover, PopoverContent, PopoverTrigger, Tooltip } from "@ds/components/tooltip";
import { useTranslation } from "react-i18next";

const iconButton =
  "relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40 data-[active=true]:bg-primary/15 data-[active=true]:text-primary [&_svg]:h-[18px] [&_svg]:w-[18px]";

/**
 * Hover target for a header icon's name. A disabled button gets no pointer events, so the label hangs on this
 * wrapper instead — the name shows for greyed-out icons too. Focus inside it (keyboard) shows the name as well.
 */
function NameTip({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Tooltip content={title} side="bottom">
      <span className="inline-flex shrink-0">{children}</span>
    </Tooltip>
  );
}

/** A shell tool button in the header: icon + tooltip, named by `title` for assistive tech and tests. */
export function ShellIcon({
  icon,
  title,
  onClick,
  active,
  disabled,
  badge,
  attrs,
}: {
  icon: ReactNode;
  title: string;
  onClick?: () => void;
  active?: boolean;
  disabled?: boolean;
  badge?: ReactNode;
  /** Extra attributes for the button (e.g. data-* state). */
  attrs?: Record<`data-${string}`, string | number>;
}) {
  return (
    <NameTip title={title}>
      <button type="button" aria-label={title} disabled={disabled} onClick={onClick} data-active={active || undefined} className={iconButton} {...attrs}>
        {icon}
        {badge}
      </button>
    </NameTip>
  );
}

/** Small count badge on a shell icon. */
export function IconBadge({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn("absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold leading-none text-primary-foreground ring-2 ring-card", className)}>
      {children}
    </span>
  );
}

/**
 * A shell icon that opens a panel (Windows, Units, Exit…): heading, close button, content. Closes on outside click
 * and Escape. The panel is a dialog named by `heading` (or `title`).
 */
export function IconPopup({
  icon,
  title,
  children,
  width = 320,
  open,
  onOpenChange,
  disabled,
  badge,
  heading,
}: {
  icon: ReactNode;
  title: string;
  heading?: string;
  children: ReactNode | ((close: () => void) => ReactNode);
  width?: number;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  disabled?: boolean;
  badge?: ReactNode;
}) {
  const { t } = useTranslation();
  const [innerOpen, setInnerOpen] = useState(false);
  const isOpen = open ?? innerOpen;
  const setOpen = (v: boolean) => (onOpenChange ? onOpenChange(v) : setInnerOpen(v));
  const close = () => setOpen(false);
  return (
    <Popover open={isOpen} onOpenChange={setOpen}>
      <NameTip title={title}>
        <PopoverTrigger asChild>
          <button type="button" aria-label={title} disabled={disabled} data-active={isOpen || undefined} className={iconButton}>
            {icon}
            {badge}
          </button>
        </PopoverTrigger>
      </NameTip>
      <PopoverContent style={{ width }} aria-label={heading ?? title} className="overflow-hidden p-0">
        <div className="flex items-center justify-between border-b border-border px-3 py-2">
          <span className="text-[13px] font-semibold tracking-tight text-foreground">{heading ?? title}</span>
          <button title={t("Common_Close")} className="ds-icon-button h-6 w-6" onClick={close}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="p-2 text-[13px]">{typeof children === "function" ? children(close) : children}</div>
      </PopoverContent>
    </Popover>
  );
}
