import { useTranslation } from "react-i18next";
import { languages, setLanguage } from "./i18n";

/** The languages the build offers, the one in use, and a setter. The picker only shows when there are 2+. */
export function useLanguages() {
  const { i18n } = useTranslation(); // re-renders when the language changes
  return { languages, current: i18n.resolvedLanguage ?? i18n.language, setLanguage };
}
