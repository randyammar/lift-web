import * as React from "react"
import { cn } from "@ds/utils/cn"

/**
 * Layout building blocks: views compose these instead of styling their own boxes, so spacing, radius and
 * colours change in one place.
 */

/** A titled section. `floating` = translucent over the map (OverlayView boxes); default = solid card. */
export function Panel({
  title,
  actions,
  subtitle,
  floating,
  className,
  bodyClassName,
  children,
  ...rest
}: Omit<React.HTMLAttributes<HTMLDivElement>, "title"> & {
  title?: React.ReactNode
  subtitle?: React.ReactNode
  actions?: React.ReactNode
  floating?: boolean
  bodyClassName?: string
}) {
  return (
    <section
      className={cn(
        "flex min-h-0 flex-col overflow-hidden rounded-xl border text-card-foreground",
        floating ? "border-border/70 bg-overlay shadow-lg backdrop-blur-md" : "border-border bg-card shadow-sm",
        className
      )}
      {...rest}
    >
      {(title || actions) && <PanelHeader title={title} subtitle={subtitle} actions={actions} />}
      <div className={cn("relative min-h-0 flex-1", bodyClassName)}>{children}</div>
    </section>
  )
}

export function PanelHeader({ title, subtitle, actions, className }: { title?: React.ReactNode; subtitle?: React.ReactNode; actions?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-h-[40px] shrink-0 items-center gap-2 border-b border-border px-3 py-1.5", className)}>
      <div className="min-w-0 flex-1">
        {title && <h3 className="truncate text-[13px] font-semibold tracking-tight text-foreground">{title}</h3>}
        {subtitle && <p className="truncate text-[11px] text-muted-foreground">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
    </div>
  )
}

/** Horizontal bar of controls at the top / bottom of a view. */
export function Toolbar({ className, children, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("flex min-h-[44px] shrink-0 flex-wrap items-center gap-2 border-b border-border bg-card px-3 py-1.5", className)} {...rest}>
      {children}
    </div>
  )
}

export function ToolbarSeparator({ className }: { className?: string }) {
  return <span aria-hidden className={cn("mx-1 h-5 w-px shrink-0 bg-border", className)} />
}

