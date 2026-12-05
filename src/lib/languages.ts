// Pure helpers behind the language picker: which languages exist, which one to start in, and the browser-side
// memory of the user's choice. A language is a folder under src/locales/<code>/ holding meta.json and
// translation.json — see src/locales/README.md for how to add one.

export interface LanguageMeta {
  /** English name, e.g. "German". */
  name: string;
  /** Name in its own language, shown in the picker, e.g. "Deutsch". */
  nativeName: string;
  dir: "ltr" | "rtl";
  /** false keeps a half-translated language in the repo without offering it. Defaults to true. */
  enabled?: boolean;
}

export interface Language extends LanguageMeta {
  code: string;
}

export const FALLBACK_LANGUAGE = "en";
export const LANGUAGE_STORAGE_KEY = "lift-language";

/** Turns the glob of meta.json files ("../locales/de/meta.json" → meta) into the enabled languages, English first. */
export function buildLanguages(metas: Record<string, LanguageMeta>): Language[] {
  const languages: Language[] = [];
  for (const [path, meta] of Object.entries(metas)) {
    const code = /locales\/([^/]+)\/meta\.json$/.exec(path)?.[1];
    if (!code || meta.enabled === false) continue;
    languages.push({ ...meta, code });
  }
  return languages.sort((a, b) =>
    a.code === FALLBACK_LANGUAGE ? -1 : b.code === FALLBACK_LANGUAGE ? 1 : a.code.localeCompare(b.code)
  );
}

/** Exact code first ("ar" ← "ar"), then its base language ("ar-SA" → "ar"); undefined when unsupported. */
export function matchLanguage(codes: string[], wanted: string | null | undefined): string | undefined {
  if (!wanted) return undefined;
  const lower = wanted.toLowerCase();
  return (
    codes.find((c) => c.toLowerCase() === lower) ??
    codes.find((c) => c.toLowerCase() === lower.split("-")[0])
  );
}

/** Saved choice, then the browser's languages, then English. */
export function resolveInitialLanguage(codes: string[], saved: string | null, browser: readonly string[]): string {
  const fromSaved = matchLanguage(codes, saved);
  if (fromSaved) return fromSaved;
  for (const b of browser) {
    const m = matchLanguage(codes, b);
    if (m) return m;
  }
  return FALLBACK_LANGUAGE;
}

// Storage can throw (blocked site data, private windows), so the choice is simply not remembered then.
export function readSavedLanguage(): string | null {
  try {
    return localStorage.getItem(LANGUAGE_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function saveLanguage(code: string): void {
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, code);
  } catch {
    /* not remembered */
  }
}

/**
 * Marks a module-level string as a translation key ("label: lk("Feature_Text")"). Constants are built once at import,
 * before the language is known, so they hold the key and whatever displays them translates it with useTx().
 */
export const lk = (key: string): string => key;
