import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react"
import { cn } from "@ds/utils/cn"

const KEY_STEP = 16

function readWidth(key: string): number | null {
  try {
    const v = Number(localStorage.getItem(key))
    return Number.isFinite(v) && v > 0 ? v : null
  } catch {
    return null
  }
}

function writeWidth(key: string, width: number | null) {
  try {
    if (width === null) localStorage.removeItem(key)
    else localStorage.setItem(key, String(Math.round(width)))
  } catch {
    /* private window / blocked storage: the width just isn't remembered */
  }
}

/** Re-renders when the window is resized, so viewport-relative limits stay current. */
function useViewportWidth() {
  const [vw, setVw] = useState(() => (typeof window === "undefined" ? 1920 : window.innerWidth))
  useEffect(() => {
    const on = () => setVw(window.innerWidth)
    window.addEventListener("resize", on)
    return () => window.removeEventListener("resize", on)
  }, [])
  return vw
}

/**
 * A side panel whose width the user drags from one edge (`edge`: the side facing the rest of the screen). The width
 * stays within [minWidth, maxWidth] and at most `maxViewportFraction` of the window, is remembered per browser under
 * `storageKey`, and goes back to `defaultWidth` on a double-click of the handle. The handle is a vertical separator:
 * focusable, with ←/→ resizing from the keyboard.
 */
export function ResizablePanel({
  storageKey,
  defaultWidth,
  minWidth,
  maxWidth,
  maxViewportFraction = 0.5,
  edge,
  label,
  className,
  children,
}: {
  storageKey: string
  defaultWidth: number
  minWidth: number
  maxWidth: number
  maxViewportFraction?: number
  edge: "left" | "right"
  /** Accessible name and tooltip of the handle. */
  label: string
  className?: string
  children: ReactNode
}) {
  const vw = useViewportWidth()
  const upper = Math.max(minWidth, Math.min(maxWidth, vw * maxViewportFraction))
  const clamp = (w: number) => Math.min(Math.max(w, minWidth), upper)
  const [stored, setStored] = useState<number | null>(() => readWidth(storageKey))
  const width = clamp(stored ?? defaultWidth)
  const [dragging, setDragging] = useState(false)
  const drag = useRef<{ x: number; w: number } | null>(null)

  // Dragging the handle on the left edge to the left makes the panel wider; on the right edge, to the right.
  const grow = (dx: number) => (edge === "right" ? dx : -dx)
  const set = (w: number, persist: boolean) => {
    const next = clamp(w)
    setStored(next)
    if (persist) writeWidth(storageKey, next)
  }

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { x: e.clientX, w: width }
    setDragging(true)
  }
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return
    set(drag.current.w + grow(e.clientX - drag.current.x), false)
  }
  const end = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return
    drag.current = null
    setDragging(false)
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
    writeWidth(storageKey, width)
  }
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return
    e.preventDefault()
    set(width + grow(e.key === "ArrowRight" ? KEY_STEP : -KEY_STEP), true)
  }

  // While dragging, the whole page shows the resize cursor and no text gets selected.
  useEffect(() => {
    if (!dragging) return
    const { cursor, userSelect } = document.body.style
    document.body.style.cursor = "col-resize"
    document.body.style.userSelect = "none"
    return () => {
      document.body.style.cursor = cursor
      document.body.style.userSelect = userSelect
    }
  }, [dragging])

  return (
    <div className={cn("relative", className)} style={{ width }}>
      {children}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={label}
        aria-valuemin={minWidth}
        aria-valuemax={Math.round(upper)}
        aria-valuenow={Math.round(width)}
        title={label}
        tabIndex={0}
        data-dragging={dragging || undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={end}
        onPointerCancel={end}
        onDoubleClick={() => {
          setStored(null)
          writeWidth(storageKey, null)
        }}
        onKeyDown={onKeyDown}
        className={cn(
          "group/handle absolute inset-y-0 z-20 flex w-2 cursor-col-resize touch-none items-center justify-center outline-none",
          edge === "right" ? "right-0" : "left-0",
        )}
      >
        {/* A slim grip that appears on hover / focus and turns the accent colour while dragging. */}
        <span className="h-10 w-1 rounded-full bg-border opacity-0 transition-opacity group-hover/handle:opacity-100 group-focus-visible/handle:opacity-100 group-focus-visible/handle:bg-ring group-data-[dragging]/handle:bg-primary group-data-[dragging]/handle:opacity-100" />
      </div>
    </div>
  )
}
