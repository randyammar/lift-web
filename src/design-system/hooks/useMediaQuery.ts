import { useEffect, useState } from "react"

// Tailwind's default breakpoints (px). Media queries ignore the root font-size override used by the
// 125% scale setting, so these match the Tailwind classes exactly.
export const BREAKPOINTS = { sm: 640, md: 768, lg: 1024, xl: 1280, "2xl": 1536 } as const

function matches(query: string): boolean {
  if (typeof window === "undefined") return false
  if (typeof window.matchMedia === "function") return window.matchMedia(query).matches
  // No matchMedia (jsdom): answer "(min-width: Npx)" from the window width.
  const min = /min-width:\s*(\d+)px/.exec(query)
  return min ? window.innerWidth >= Number(min[1]) : false
}

export function useMediaQuery(query: string): boolean {
  const [value, setValue] = useState(() => matches(query))
  useEffect(() => {
    if (typeof window.matchMedia !== "function") {
      setValue(matches(query))
      return
    }
    const mql = window.matchMedia(query)
    const update = () => setValue(mql.matches)
    update()
    mql.addEventListener("change", update)
    return () => mql.removeEventListener("change", update)
  }, [query])
  return value
}

/** True when the viewport is at least the given Tailwind breakpoint wide (same as `bp:` classes). */
export function useMinWidth(bp: keyof typeof BREAKPOINTS): boolean {
  return useMediaQuery(`(min-width: ${BREAKPOINTS[bp]}px)`)
}
