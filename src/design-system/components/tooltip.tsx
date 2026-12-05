import * as React from "react"
import * as TooltipPrimitive from "@radix-ui/react-tooltip"
import * as PopoverPrimitive from "@radix-ui/react-popover"
import { cn } from "@ds/utils/cn"

/** Hover time before a tooltip shows, and the window after one closes in which the next shows at once. */
export const TOOLTIP_DELAY_MS = 120
export const TOOLTIP_SKIP_DELAY_MS = 500

/**
 * The tooltip bubble: a compact pill in inverted colours (light on dark, dark on light — it and its arrow stand out
 * against any surface) that fades in and slides a few pixels away from its trigger (from above when
 * below it, and so on). Shared by <Tooltip> and the app-wide `title` tooltips (TitleTooltips). `transition-none`:
 * `duration-150` also sets a transition duration, which would animate the bubble's move into place (left / top)
 * and make it glide in from the corner it was measured in.
 */
export const tooltipBubbleClass =
  "transition-none z-[1000] max-w-[260px] whitespace-pre-line rounded-md bg-foreground px-2 py-1 text-[11px] font-medium leading-snug text-background shadow-lg animate-in fade-in-0 zoom-in-95 duration-150 data-[side=bottom]:slide-in-from-top-1 data-[side=top]:slide-in-from-bottom-1 data-[side=left]:slide-in-from-right-1 data-[side=right]:slide-in-from-left-1 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=closed]:duration-100 motion-reduce:animate-none"

/** The app's tooltip timing: a short hover, then instant hand-off while moving between triggers. */
function TooltipProvider(props: React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Provider>) {
  return <TooltipPrimitive.Provider delayDuration={TOOLTIP_DELAY_MS} skipDelayDuration={TOOLTIP_SKIP_DELAY_MS} {...props} />
}
const TooltipRoot = TooltipPrimitive.Root
const TooltipTrigger = TooltipPrimitive.Trigger

const TooltipContent = React.forwardRef<
  React.ElementRef<typeof TooltipPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Content>
>(({ className, sideOffset = 6, ...props }, ref) => (
  <TooltipPrimitive.Portal>
    <TooltipPrimitive.Content ref={ref} sideOffset={sideOffset} className={cn(tooltipBubbleClass, className)} {...props} />
  </TooltipPrimitive.Portal>
))
TooltipContent.displayName = TooltipPrimitive.Content.displayName

/**
 * Wraps one element with a hover tooltip. Without content it renders the child unchanged. A small pointer towards the
 * trigger is drawn unless `arrow` is false; `className` styles the bubble.
 */
function Tooltip({
  content,
  side,
  arrow = true,
  className,
  children,
}: {
  content?: React.ReactNode
  side?: "top" | "bottom" | "left" | "right"
  arrow?: boolean
  className?: string
  children: React.ReactElement
}) {
  if (!content) return children
  return (
    <TooltipRoot>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side={side} className={className}>
        {content}
        {arrow && <TooltipPrimitive.Arrow width={10} height={5} className="fill-foreground" />}
      </TooltipContent>
    </TooltipRoot>
  )
}

const Popover = PopoverPrimitive.Root
const PopoverTrigger = PopoverPrimitive.Trigger
const PopoverAnchor = PopoverPrimitive.Anchor
const PopoverClose = PopoverPrimitive.Close

const PopoverContent = React.forwardRef<
  React.ElementRef<typeof PopoverPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof PopoverPrimitive.Content>
>(({ className, align = "end", sideOffset = 8, ...props }, ref) => (
  <PopoverPrimitive.Portal>
    <PopoverPrimitive.Content
      ref={ref}
      align={align}
      sideOffset={sideOffset}
      className={cn(
        "z-[950] rounded-xl border border-border bg-popover text-popover-foreground shadow-xl outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95",
        className
      )}
      {...props}
    />
  </PopoverPrimitive.Portal>
))
PopoverContent.displayName = PopoverPrimitive.Content.displayName

export { Tooltip, TooltipProvider, TooltipRoot, TooltipTrigger, TooltipContent, Popover, PopoverTrigger, PopoverAnchor, PopoverClose, PopoverContent }
