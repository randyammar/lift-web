import { cn } from "@ds/utils/cn";
import { useTranslation } from "react-i18next";

/** The nybl "n" mark on the accent colour (follows the user's accent, unlike the fixed-purple PNG). */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm shadow-primary/30", className)} aria-hidden>
      <svg viewBox="0 0 32 32" className="h-[62%] w-[62%]" fill="currentColor">
        <path d="M5 28V6h7.2v3.1C13.9 6.8 16.6 5.5 19.7 5.5 24.6 5.5 27.5 8.7 27.5 14v14h-7.4V15.4c0-2.6-1.4-4.1-3.7-4.1-2.5 0-4.1 1.7-4.1 4.5V28H5z" />
      </svg>
    </span>
  );
}

/** Mark + "Nybl lift.ai" wordmark. */
export function BrandLogo({ className, size = "md" }: { className?: string; size?: "sm" | "md" | "lg" }) {
  const { t } = useTranslation();
  const mark = size === "lg" ? "h-11 w-11" : size === "sm" ? "h-7 w-7" : "h-8 w-8";
  const text = size === "lg" ? "text-2xl" : size === "sm" ? "text-sm" : "text-[15px]";
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <BrandMark className={mark} />
      <span className={cn("whitespace-nowrap font-semibold tracking-tight text-foreground", text)}>
        {t("Auth_Nybl")} <span className="text-primary">{t("Nav_ProductName")}</span>
      </span>
    </span>
  );
}
