import * as React from "react"
import { cn } from "@ds/utils/cn"

const fieldBase =
  "w-full rounded-md border border-input bg-background px-2.5 text-[13px] text-foreground shadow-sm transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  /** Compact height for dense toolbars. */
  inputSize?: "default" | "sm"
}

const Input = React.forwardRef<HTMLInputElement, InputProps>(({ className, type, inputSize = "default", ...props }, ref) => (
  <input
    type={type}
    ref={ref}
    className={cn(fieldBase, inputSize === "sm" ? "h-7 text-xs" : "h-8", type === "file" && "py-1", className)}
    {...props}
  />
))
Input.displayName = "Input"

const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...props }, ref) => (
  <textarea ref={ref} className={cn(fieldBase, "min-h-[64px] py-1.5", className)} {...props} />
))
Textarea.displayName = "Textarea"

/** Native <select> with the kit's look — for dense forms where a Radix Select is overkill. */
const NativeSelect = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement> & { inputSize?: "default" | "sm" }>(
  ({ className, inputSize = "default", ...props }, ref) => (
    <select ref={ref} className={cn(fieldBase, "pr-7", inputSize === "sm" ? "h-7 text-xs" : "h-8", className)} {...props} />
  )
)
NativeSelect.displayName = "NativeSelect"

const Label = React.forwardRef<HTMLLabelElement, React.LabelHTMLAttributes<HTMLLabelElement>>(({ className, ...props }, ref) => (
  <label ref={ref} className={cn("text-xs font-medium text-muted-foreground", className)} {...props} />
))
Label.displayName = "Label"

/** Label above a control, with an optional hint / error line. */
function Field({ label, hint, error, className, children, htmlFor }: { label?: React.ReactNode; hint?: React.ReactNode; error?: React.ReactNode; className?: string; children: React.ReactNode; htmlFor?: string }) {
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      {label && <Label htmlFor={htmlFor}>{label}</Label>}
      {children}
      {error ? <p className="text-xs text-danger">{error}</p> : hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  )
}

export { Input, Textarea, NativeSelect, Label, Field }
