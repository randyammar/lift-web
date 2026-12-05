import * as React from "react"
import { motion } from "framer-motion"
import { AlertTriangle, Inbox, Loader2 } from "lucide-react"
import { cn } from "@ds/utils/cn"

/** Nothing to show (no well selected, no rows…). */
export function EmptyState({ icon, title, description, action, className }: { icon?: React.ReactNode; title: React.ReactNode; description?: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className={cn("flex h-full w-full flex-col items-center justify-center gap-2 p-6 text-center", className)}
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">{icon ?? <Inbox className="h-6 w-6" />}</div>
      <div className="text-sm font-medium text-foreground">{title}</div>
      {description && <div className="max-w-sm text-xs text-muted-foreground">{description}</div>}
      {action}
    </motion.div>
  )
}

/** A failed request / refused action, in the view. */
export function ErrorState({ title = "Something went wrong", description, action, className }: { title?: React.ReactNode; description?: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <EmptyState
      className={className}
      icon={<AlertTriangle className="h-6 w-6 text-danger" />}
      title={title}
      description={description}
      action={action}
    />
  )
}

/** Inline warning / info / error message box. */
export function Callout({ tone = "info", icon, children, className }: { tone?: "info" | "warning" | "danger" | "success"; icon?: React.ReactNode; children: React.ReactNode; className?: string }) {
  const tones = {
    info: "border-info/30 bg-info/10 text-foreground [&_svg]:text-info",
    warning: "border-warning/30 bg-warning/10 text-foreground [&_svg]:text-warning",
    danger: "border-danger/30 bg-danger/10 text-foreground [&_svg]:text-danger",
    success: "border-success/30 bg-success/10 text-foreground [&_svg]:text-success",
  }
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={cn("flex items-start gap-2 rounded-lg border px-3 py-2 text-[13px]", tones[tone], className)}>
      {icon ?? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}

export function Spinner({ className, label }: { className?: string; label?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-xs text-muted-foreground", className)} role="status">
      <Loader2 className="h-4 w-4 animate-spin text-primary" />
      {label}
    </span>
  )
}

