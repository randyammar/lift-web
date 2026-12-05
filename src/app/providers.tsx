import { QueryClientProvider } from "@tanstack/react-query";
import { DirectionProvider } from "@radix-ui/react-direction";
import { useTranslation } from "react-i18next";
import { TooltipProvider } from "@ds/components/tooltip";
import { TitleTooltips } from "@ds/components/title-tooltips";
import { ThemeProvider, ColorThemeProvider } from "@ds/theme/theme";
import { ScaleProvider } from "@ds/theme/scale";
import { queryClient } from "@/lib/queryClient";
import i18n, { languages } from "@/lib/i18n"; // Import i18n to initialize it
import type { ReactNode } from "react";

/** Radix popovers, menus and tabs follow the active language's direction. */
function LanguageDirection({ children }: { children: ReactNode }) {
  const { i18n: instance } = useTranslation();
  const dir = languages.find((l) => l.code === (instance.resolvedLanguage ?? i18n.language))?.dir ?? "ltr";
  return <DirectionProvider dir={dir}>{children}</DirectionProvider>;
}

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      {/* Dark by default — WPF LIFT loads ThemeManager.LoadTheme("Dark"); light and the accent are user choices. */}
      <ThemeProvider defaultTheme="dark" storageKey="lift-theme">
        <ColorThemeProvider storageKey="lift-color-theme">
          <ScaleProvider defaultScale="100" storageKey="lift-scale">
            <LanguageDirection>
              <TooltipProvider>
                {children}
                {/* Every native `title` shows as the same styled tooltip. */}
                <TitleTooltips />
              </TooltipProvider>
            </LanguageDirection>
          </ScaleProvider>
        </ColorThemeProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
