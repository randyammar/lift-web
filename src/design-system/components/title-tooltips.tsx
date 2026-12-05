import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { cn } from "@ds/utils/cn"
import { TOOLTIP_DELAY_MS, TOOLTIP_SKIP_DELAY_MS, tooltipBubbleClass } from "./tooltip"

const GAP = 6 // between the element and the bubble
const EDGE = 4 // kept clear of the window edges
const ARROW_W = 10
const ARROW_H = 5

type Tip = { el: Element; text: string; id: number }
type Placement = { left: number; top: number; side: "top" | "bottom"; arrowX: number }

/**
 * Shows every native `title` in the app as the styled tooltip <Tooltip> uses — same bubble, arrow, animation and
 * timing — so the hundreds of `title=` attributes need no wrapping. While an element is hovered (or focused from the
 * keyboard) its `title` is parked in `data-ds-title`, which keeps the browser's own tooltip from showing as well, and
 * put back when the pointer leaves. An element whose only name was its title gets it as `aria-label` meanwhile.
 * Mounted once, in AppProviders.
 */
export function TitleTooltips() {
  const [tip, setTip] = useState<Tip | null>(null)
  const [closing, setClosing] = useState(false)

  useEffect(() => {
    let current: Element | null = null
    let addedLabel = false
    let observer: MutationObserver | null = null
    let showTimer: ReturnType<typeof setTimeout> | undefined
    let closeTimer: ReturnType<typeof setTimeout> | undefined
    let watch: ReturnType<typeof setInterval> | undefined
    let shown = false
    let lastHidden = 0
    let seq = 0

    const park = (el: Element) => {
      const text = el.getAttribute("title")
      if (text === null) return
      el.setAttribute("data-ds-title", text)
      el.removeAttribute("title")
    }

    const restore = () => {
      const el = current
      if (!el) return
      observer?.disconnect()
      observer = null
      const text = el.getAttribute("data-ds-title")
      el.removeAttribute("data-ds-title")
      // React may have set a new title meanwhile; that one wins.
      if (text !== null && !el.hasAttribute("title")) el.setAttribute("title", text)
      if (addedLabel) el.removeAttribute("aria-label")
      addedLabel = false
      current = null
    }

    const hide = () => {
      clearTimeout(showTimer)
      clearInterval(watch)
      restore()
      if (shown) {
        shown = false
        lastHidden = Date.now()
        setClosing(true)
        clearTimeout(closeTimer)
        closeTimer = setTimeout(() => {
          setTip(null)
          setClosing(false)
        }, 100)
      }
    }

    const show = () => {
      const el = current
      const text = el?.getAttribute("data-ds-title")
      if (!el || !text || !el.isConnected) return
      shown = true
      clearTimeout(closeTimer)
      setClosing(false)
      setTip({ el, text, id: ++seq })
      // The element can vanish under the pointer (a closed popup, a re-rendered row): drop its tooltip then.
      clearInterval(watch)
      watch = setInterval(() => {
        if (!el.isConnected) hide()
      }, 250)
    }

    const start = (el: Element) => {
      if (el === current) return
      const wasShown = shown
      hide()
      const text = el.getAttribute("title")
      if (!text || !text.trim()) return
      current = el
      park(el)
      if (!el.hasAttribute("aria-label") && !el.hasAttribute("aria-labelledby") && !(el.textContent ?? "").trim()) {
        el.setAttribute("aria-label", text)
        addedLabel = true
      }
      // A title changed by a re-render while hovered: show the new text, keep the browser tooltip away.
      observer = new MutationObserver(() => {
        if (current !== el || !el.hasAttribute("title")) return
        const next = el.getAttribute("title") ?? ""
        park(el)
        if (addedLabel) el.setAttribute("aria-label", next)
        if (shown) setTip((t) => (t && t.el === el ? { ...t, text: next } : t))
      })
      observer.observe(el, { attributes: true, attributeFilter: ["title"] })
      const quick = wasShown || Date.now() - lastHidden < TOOLTIP_SKIP_DELAY_MS
      clearTimeout(showTimer)
      showTimer = setTimeout(show, quick ? 0 : TOOLTIP_DELAY_MS)
    }

    const titled = (target: EventTarget | null) => {
      if (!(target instanceof Element)) return null
      const el = target.closest("[title]")
      // An SVG <title> child is a different thing; only elements carrying the attribute count.
      return el && !(el instanceof SVGTitleElement) ? el : null
    }

    const onOver = (e: PointerEvent) => {
      if (e.pointerType === "touch") return
      const el = titled(e.target)
      if (el) start(el)
      else if (current && !(e.target instanceof Node && current.contains(e.target))) hide()
    }
    const onOut = (e: PointerEvent) => {
      if (!current) return
      const to = e.relatedTarget
      if (to instanceof Node && current.contains(to)) return
      hide()
    }
    const onFocusIn = (e: FocusEvent) => {
      const el = titled(e.target)
      if (el && el === e.target && (el as HTMLElement).matches?.(":focus-visible")) start(el)
    }
    const onFocusOut = (e: FocusEvent) => {
      if (current && e.target === current) hide()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") hide()
    }

    document.addEventListener("pointerover", onOver, true)
    document.addEventListener("pointerout", onOut, true)
    document.addEventListener("pointerdown", hide, true)
    document.addEventListener("wheel", hide, { capture: true, passive: true })
    document.addEventListener("scroll", hide, true)
    document.addEventListener("focusin", onFocusIn, true)
    document.addEventListener("focusout", onFocusOut, true)
    document.addEventListener("keydown", onKey, true)
    window.addEventListener("blur", hide)
    return () => {
      document.removeEventListener("pointerover", onOver, true)
      document.removeEventListener("pointerout", onOut, true)
      document.removeEventListener("pointerdown", hide, true)
      document.removeEventListener("wheel", hide, true)
      document.removeEventListener("scroll", hide, true)
      document.removeEventListener("focusin", onFocusIn, true)
      document.removeEventListener("focusout", onFocusOut, true)
      document.removeEventListener("keydown", onKey, true)
      window.removeEventListener("blur", hide)
      clearTimeout(showTimer)
      clearTimeout(closeTimer)
      clearInterval(watch)
      restore()
    }
  }, [])

  if (!tip) return null
  return createPortal(<TitleBubble key={tip.id} tip={tip} closing={closing} />, document.body)
}

/** The bubble below the element (above it when there is no room), kept inside the window, arrow on the element. */
function TitleBubble({ tip, closing }: { tip: Tip; closing: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const [place, setPlace] = useState<Placement | null>(null)

  useLayoutEffect(() => {
    const bubble = ref.current
    if (!bubble) return
    const r = tip.el.getBoundingClientRect()
    const b = bubble.getBoundingClientRect()
    const vw = window.innerWidth
    const vh = window.innerHeight
    let side: Placement["side"] = "bottom"
    let top = r.bottom + GAP
    if (top + b.height > vh - EDGE && r.top - GAP - b.height >= EDGE) {
      side = "top"
      top = r.top - GAP - b.height
    }
    const center = r.left + r.width / 2
    const left = Math.min(Math.max(center - b.width / 2, EDGE), Math.max(EDGE, vw - b.width - EDGE))
    const arrowX = Math.min(Math.max(center - left, ARROW_W), Math.max(ARROW_W, b.width - ARROW_W))
    setPlace({ left, top, side, arrowX })
  }, [tip.el, tip.text])

  return (
    <div
      ref={ref}
      role="tooltip"
      data-side={place?.side}
      data-state={closing ? "closed" : "open"}
      // Measured hidden first, then placed — the entry animation starts once it is in position.
      className={cn(place ? tooltipBubbleClass : "z-[1000] max-w-[260px] whitespace-pre-line px-2 py-1 text-[11px] font-medium leading-snug", "pointer-events-none fixed")}
      style={place ? { left: place.left, top: place.top } : { left: 0, top: 0, visibility: "hidden" }}
    >
      {tip.text}
      {place && (
        <svg
          width={ARROW_W}
          height={ARROW_H}
          viewBox="0 0 30 10"
          preserveAspectRatio="none"
          aria-hidden
          className="absolute fill-foreground"
          style={{
            left: place.arrowX - ARROW_W / 2,
            ...(place.side === "bottom" ? { top: -ARROW_H, transform: "rotate(180deg)" } : { bottom: -ARROW_H }),
          }}
        >
          <polygon points="0,0 30,0 15,10" />
        </svg>
      )}
    </div>
  )
}
