import { createContext, useContext, useEffect, useState } from "react"
import { flushSync } from "react-dom"

type Theme = "dark" | "light"

type ThemeProviderProps = {
  children: React.ReactNode
  defaultTheme?: Theme
  storageKey?: string
}

type ThemeProviderState = {
  theme: Theme
  setTheme: (theme: Theme) => void
}

const initialState: ThemeProviderState = {
  theme: "dark",
  setTheme: () => null,
}

const ThemeProviderContext = createContext<ThemeProviderState>(initialState)

function applyThemeClass(theme: Theme) {
  const root = window.document.documentElement
  root.classList.remove("light", "dark")
  root.classList.add(theme)
}

export function ThemeProvider({
  children,
  defaultTheme = "dark",
  storageKey = "lift-theme",
  ...props
}: ThemeProviderProps) {
  const [theme, setTheme] = useState<Theme>(
    () => (localStorage.getItem(storageKey) as Theme) || defaultTheme
  )

  useEffect(() => applyThemeClass(theme), [theme])

  const value = {
    theme,
    setTheme: (next: Theme) => {
      localStorage.setItem(storageKey, next)
      // Cross-fade the whole page between a snapshot of the old theme and the new one (View
      // Transitions, see index.css) instead of every colour snapping at once. Instant where
      // unsupported or motion is reduced.
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      // (A hidden page renders no frames, so the transition would sit waiting for one.)
      if (!document.startViewTransition || reduceMotion || document.visibilityState !== "visible") {
        setTheme(next)
        return
      }
      // flushSync also runs the effects, so the charts take their new colours before the "after"
      // snapshot. (Don't wait on requestAnimationFrame here — rendering is paused during the update,
      // so it never fires and the transition aborts with "DOM update timed out".)
      document.startViewTransition(() => {
        flushSync(() => setTheme(next))
        applyThemeClass(next)
      })
    },
  }

  return (
    <ThemeProviderContext.Provider {...props} value={value}>
      {children}
    </ThemeProviderContext.Provider>
  )
}

export const useTheme = () => {
  const context = useContext(ThemeProviderContext)
  if (context === undefined)
    throw new Error("useTheme must be used within a ThemeProvider")
  return context
}

// --- Accent color theme (separate from light/dark) -------------------------------------
// "purple" = NyblPurple (default), "blue" = the alternative accent. Both are defined only in
// styles/tokens.css ([data-color-theme="blue"]); this provider just switches the attribute.
export type ColorTheme = "purple" | "blue"

type ColorThemeProviderProps = {
  children: React.ReactNode
  storageKey?: string
}

type ColorThemeProviderState = {
  colorTheme: ColorTheme
  setColorTheme: (t: ColorTheme) => void
}

const colorThemeInitialState: ColorThemeProviderState = {
  colorTheme: "purple",
  setColorTheme: () => null,
}

const ColorThemeProviderContext = createContext<ColorThemeProviderState>(colorThemeInitialState)

export function ColorThemeProvider({
  children,
  storageKey = "lift-color-theme",
  ...props
}: ColorThemeProviderProps) {
  const [colorTheme, setColorTheme] = useState<ColorTheme>(
    () => (localStorage.getItem(storageKey) as ColorTheme) || "purple"
  )

  useEffect(() => {
    const root = window.document.documentElement
    if (colorTheme === "blue") root.setAttribute("data-color-theme", "blue")
    else root.removeAttribute("data-color-theme")
  }, [colorTheme])

  const value = {
    colorTheme,
    setColorTheme: (t: ColorTheme) => {
      localStorage.setItem(storageKey, t)
      setColorTheme(t)
    },
  }

  return (
    <ColorThemeProviderContext.Provider {...props} value={value}>
      {children}
    </ColorThemeProviderContext.Provider>
  )
}

export const useColorTheme = () => {
  const context = useContext(ColorThemeProviderContext)
  if (context === undefined)
    throw new Error("useColorTheme must be used within a ColorThemeProvider")
  return context
}
