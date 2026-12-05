import * as React from "react"
import { cn } from "@ds/utils/cn"
import { tokenColor, type TokenName } from "@ds/theme/tokens"

const badgeTones = {
  default: "border-transparent bg-primary/15 text-primary",
  secondary: "border-transparent bg-secondary text-secondary-foreground",
  outline: "border-border text-foreground",
  success: "border-transparent bg-success/15 text-success",
  warning: "border-transparent bg-warning/15 text-warning",
  danger: "border-transparent bg-danger/15 text-danger",
  info: "border-transparent bg-info/15 text-info",
  solid: "border-transparent bg-primary text-primary-foreground",
} as const

export function Badge({ tone = "default", className, ...rest }: React.HTMLAttributes<HTMLSpanElement> & { tone?: keyof typeof badgeTones }) {
  return <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold", badgeTones[tone], className)} {...rest} />
}

/** Round status lamp in a token colour (well status, quality, connection). */
/** Round status lamp. `color` = any CSS colour (e.g. tokenColor(...)); `color={null}` (no status) renders nothing. */
export function StatusDot({
  token,
  color,
  size = 10,
  pulse,
  glow,
  className,
  title,
}: {
  token?: TokenName
  color?: string | null
  size?: number
  pulse?: boolean
  /** Soft halo in the dot's colour (status lamps in grids). */
  glow?: boolean
  className?: string
  title?: string
}) {
  if (!color && !token) return null
  const c = color ?? (token ? tokenColor(token) : tokenColor("neutral"))
  return (
    <span title={title} aria-label={title} className={cn("relative inline-flex shrink-0 align-middle", className)} style={{ width: size, height: size }}>
      {pulse && <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60" style={{ background: c }} />}
      <span
        className="relative inline-flex h-full w-full rounded-full ring-2 ring-background/60"
        style={{ background: c, boxShadow: glow ? `0 0 8px -1px ${c}` : undefined }}
      />
    </span>
  )
}

/** KPI number with a caption (dashboards). */
export function StatTile({ value, label, sublabel, token, icon, className, onClick }: { value: React.ReactNode; label: React.ReactNode; sublabel?: React.ReactNode; token?: TokenName; icon?: React.ReactNode; className?: string; onClick?: () => void }) {
  const Comp = onClick ? "button" : "div"
  return (
    <Comp
      onClick={onClick}
      className={cn(
        "flex flex-col items-center justify-center gap-1 rounded-xl border border-border bg-card px-3 py-3 text-center shadow-sm transition-colors",
        onClick && "hover:border-primary/40 hover:bg-accent/40",
        className
      )}
    >
      <span className="text-3xl font-semibold tabular-nums leading-none tracking-tight" style={token ? { color: tokenColor(token) } : undefined}>
        {value}
      </span>
      <span className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {icon}
        {label}
      </span>
      {sublabel && <span className="text-[11px] italic text-muted-foreground/80">{sublabel}</span>}
    </Comp>
  )
}

/** Small segmented switch (time slices, chart modes). */
export function Segmented<T extends string | number>({ value, onChange, options, className, size = "sm" }: { value: T; onChange: (v: T) => void; options: { value: T; label: React.ReactNode; title?: string; disabled?: boolean }[]; className?: string; size?: "sm" | "xs" }) {
  return (
    <div role="radiogroup" className={cn("inline-flex items-center rounded-lg bg-muted p-0.5", className)}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          title={o.title}
          disabled={o.disabled}
          onClick={() => onChange(o.value)}
          className={cn(
            "rounded-md font-medium text-muted-foreground transition-colors hover:text-foreground disabled:opacity-40",
            size === "sm" ? "px-2.5 py-1 text-xs" : "px-2 py-0.5 text-[11px]",
            o.value === value && "bg-card text-foreground shadow-sm"
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** Legend entry: swatch + label. */
export function LegendItem({ token, color, label, className }: { token?: TokenName; color?: string; label: React.ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-[11px] text-muted-foreground", className)}>
      <span className="h-2.5 w-2.5 rounded-sm" style={{ background: color ?? (token ? tokenColor(token) : undefined) }} />
      {label}
    </span>
  )
}

/**
 * Flashes its background (token `value-flash`) each time `value` changes — the "this just updated" cue of live
 * grids. Mounting (e.g. a virtualised row scrolling into view) does not flash.
 */
export function FlashOnChange({ value, className, children }: { value: unknown; className?: string; children: React.ReactNode }) {
  const ref = React.useRef<HTMLDivElement>(null)
  const previous = React.useRef(value)
  React.useEffect(() => {
    if (Object.is(previous.current, value)) return
    previous.current = value
    const el = ref.current
    if (!el) return
    // Restart the animation when values arrive faster than it runs.
    el.classList.remove("ds-value-flash")
    void el.offsetWidth
    el.classList.add("ds-value-flash")
  }, [value])
  return (
    <div ref={ref} className={cn("-mx-1 rounded-sm px-1", className)} onAnimationEnd={(e) => e.currentTarget.classList.remove("ds-value-flash")}>
      {children}
    </div>
  )
}
