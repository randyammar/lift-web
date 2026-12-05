import { motion } from "framer-motion"
import { Check, Moon, Sun } from "lucide-react"
import { useColorTheme, useTheme, type ColorTheme } from "@ds/theme/theme"
import { cn } from "@ds/utils/cn"
import { Button } from "./button"
import { Tooltip } from "./tooltip"
import { useTranslation } from "react-i18next";
import { lk } from "@/lib/languages";

/** Accent choices; their colours are the --accent-* tokens in tokens.css. */
export const ACCENTS: { id: ColorTheme; label: string }[] = [
  { id: "purple", label: lk("Common_Purple") },
  { id: "blue", label: lk("Common_Blue") },
]

/** Light / dark toggle with the SEC_web rotate-in icon. */
export function ThemeToggle({ className }: { className?: string }) {
  const { t } = useTranslation();
  const { theme, setTheme } = useTheme()
  return (
    <Tooltip content={t(theme === "dark" ? "Common_SwitchToLightMode" : "Common_SwitchToDarkMode")} side="bottom">
      <Button
        variant="ghost"
        size="icon"
        className={cn("rounded-full", className)}
        onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
        aria-label={t("Common_ToggleTheme")}
      >
        <motion.span key={theme} initial={{ scale: 0.5, opacity: 0, rotate: -90 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} transition={{ duration: 0.3 }}>
          {theme === "dark" ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
        </motion.span>
      </Button>
    </Tooltip>
  )
}

/** Accent colour swatches. */
export function AccentSwatches({ className }: { className?: string }) {
  const { t } = useTranslation();
  const { colorTheme, setColorTheme } = useColorTheme()
  return (
    <div className={cn("flex items-center gap-1.5", className)} role="radiogroup" aria-label={t("Common_AccentColour")}>
      {ACCENTS.map((a) => (
        <button
          key={a.id}
          type="button"
          role="radio"
          aria-checked={colorTheme === a.id}
          title={t(a.label)}
          onClick={() => setColorTheme(a.id)}
          className="relative flex h-6 w-6 items-center justify-center rounded-full border border-border/60 transition-transform hover:scale-110"
          style={{ background: `hsl(var(--accent-${a.id}))` }}
        >
          {colorTheme === a.id && <Check className="h-3 w-3 text-primary-foreground drop-shadow" />}
        </button>
      ))}
    </div>
  )
}

/** Toggle + swatches together (landing nav, settings). */
export function ThemeControls({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <AccentSwatches />
      <ThemeToggle />
    </div>
  )
}
