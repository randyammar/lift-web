import i18n from "i18next";
import { initReactI18next } from "react-i18next";

import enTranslations from "../locales/en/translation.json";
import {
  FALLBACK_LANGUAGE,
  buildLanguages,
  readSavedLanguage,
  resolveInitialLanguage,
  saveLanguage,
  type Language,
  type LanguageMeta,
} from "./languages";

// Every folder under src/locales/ with a meta.json is a language. English ships in the main bundle (it is the
// fallback); the others are fetched the first time they are picked, so adding one costs nobody else anything.
const metas = import.meta.glob<LanguageMeta>("../locales/*/meta.json", { eager: true, import: "default" });
const loaders = import.meta.glob<Record<string, string>>(["../locales/*/translation.json", "!../locales/en/translation.json"], { import: "default" });

export const languages: Language[] = buildLanguages(metas);
const codes = languages.map((l) => l.code);

const loaded = new Set<string>([FALLBACK_LANGUAGE]);

async function loadLanguage(code: string): Promise<void> {
  if (loaded.has(code)) return;
  const load = loaders[`../locales/${code}/translation.json`];
  if (!load) throw new Error(`No translation.json for language "${code}"`);
  i18n.addResourceBundle(code, "translation", await load(), true, true);
  loaded.add(code);
}

function applyDocumentLanguage(code: string) {
  const dir = languages.find((l) => l.code === code)?.dir ?? "ltr";
  document.documentElement.lang = code;
  document.documentElement.dir = dir;
}

/** Switches the UI language and remembers it in this browser. Unknown codes are ignored. */
export async function setLanguage(code: string): Promise<void> {
  if (!codes.includes(code)) return;
  await loadLanguage(code);
  await i18n.changeLanguage(code);
  saveLanguage(code);
}

/** Translates a key from lk() or free text (shown as is when it is not a key). For code outside components. */
export const tx = (text: string, options?: Record<string, unknown>): string => i18n.t(text, { defaultValue: text, ...options });

// WPF LIFT is English only. The shell and login keep their text in i18next (as on SEC/Pepsi web) so more languages
// can be dropped in as locale folders; the LIFT screens still carry the same literal English text as their XAML.
i18n.use(initReactI18next).init({
  resources: { [FALLBACK_LANGUAGE]: { translation: enTranslations } },
  lng: FALLBACK_LANGUAGE,
  fallbackLng: FALLBACK_LANGUAGE, // a key missing from a translation shows its English text
  supportedLngs: codes,
  keySeparator: false, // keys are flat; this also lets t() take free text such as "Diagnostics - Alarms"
  nsSeparator: false,
  // Replicates WPF behavior of returning [Key]; free text passed with a defaultValue (tx / useTx) shows as itself.
  parseMissingKeyHandler: (key, defaultValue) => (defaultValue !== undefined && defaultValue !== null && defaultValue !== "" ? defaultValue : `[${key}]`),
  interpolation: { escapeValue: false },
});

i18n.on("languageChanged", applyDocumentLanguage);
applyDocumentLanguage(FALLBACK_LANGUAGE);

// Start in the remembered / browser language. English is already in place, so a non-English start flips a moment later.
const initial = resolveInitialLanguage(codes, readSavedLanguage(), navigator.languages ?? [navigator.language]);
if (initial !== FALLBACK_LANGUAGE) {
  loadLanguage(initial)
    .then(() => i18n.changeLanguage(initial))
    .catch(() => undefined); // stay in English if the file can't be fetched
}

export default i18n;
