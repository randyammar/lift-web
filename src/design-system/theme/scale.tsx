import { createContext, useContext, useEffect, useState } from "react"

type Scale = "100" | "125"

type ScaleProviderProps = {
  children: React.ReactNode
  defaultScale?: Scale
  storageKey?: string
  boldStorageKey?: string
}

type ScaleProviderState = {
  scale: Scale
  setScale: (scale: Scale) => void
  boldWeight: boolean
  setBoldWeight: (bold: boolean) => void
}

const initialState: ScaleProviderState = {
  scale: "100",
  setScale: () => null,
  boldWeight: false,
  setBoldWeight: () => null,
}

const ScaleProviderContext = createContext<ScaleProviderState>(initialState)

// Mirrors GlobalScaleManager: two discrete steps (100%/125%) plus an independent
// "Label Weight" bold toggle (Bold -> ExtraBold at 125%, same as FontScaleHelper).
export function ScaleProvider({
  children,
  defaultScale = "100",
  storageKey = "lift-scale",
  boldStorageKey = "lift-bold-weight",
  ...props
}: ScaleProviderProps) {
  const [scale, setScale] = useState<Scale>(
    () => (localStorage.getItem(storageKey) as Scale) || defaultScale
  )
  const [boldWeight, setBoldWeight] = useState<boolean>(
    () => localStorage.getItem(boldStorageKey) === "true"
  )

  useEffect(() => {
    const root = window.document.documentElement
    if (scale === "125") {
      root.style.setProperty("--font-scale", "1.25")
      root.style.fontSize = "125%"
    } else {
      root.style.setProperty("--font-scale", "1")
      root.style.fontSize = "100%"
    }
  }, [scale])

  useEffect(() => {
    const root = window.document.documentElement
    if (boldWeight) root.setAttribute("data-bold-boost", "true")
    else root.removeAttribute("data-bold-boost")
  }, [boldWeight])

  const value = {
    scale,
    setScale: (scale: Scale) => {
      localStorage.setItem(storageKey, scale)
      setScale(scale)
    },
    boldWeight,
    setBoldWeight: (bold: boolean) => {
      localStorage.setItem(boldStorageKey, String(bold))
      setBoldWeight(bold)
    },
  }

  return (
    <ScaleProviderContext.Provider {...props} value={value}>
      {children}
    </ScaleProviderContext.Provider>
  )
}

export const useScale = () => {
  const context = useContext(ScaleProviderContext)
  if (context === undefined)
    throw new Error("useScale must be used within a ScaleProvider")
  return context
}
