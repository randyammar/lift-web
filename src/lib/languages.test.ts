import { describe, expect, it } from "vitest";
import { buildLanguages, matchLanguage, resolveInitialLanguage, type LanguageMeta } from "./languages";

const meta = (nativeName: string, extra: Partial<LanguageMeta> = {}): LanguageMeta => ({ name: nativeName, nativeName, dir: "ltr", ...extra });

describe("buildLanguages", () => {
  it("derives the code from the folder, puts English first and sorts the rest", () => {
    const list = buildLanguages({
      "../locales/de/meta.json": meta("Deutsch"),
      "../locales/ar/meta.json": meta("العربية", { dir: "rtl" }),
      "../locales/en/meta.json": meta("English"),
    });
    expect(list.map((l) => l.code)).toEqual(["en", "ar", "de"]);
    expect(list[1].dir).toBe("rtl");
  });

  it("leaves out languages marked enabled:false", () => {
    const list = buildLanguages({
      "../locales/en/meta.json": meta("English"),
      "../locales/es/meta.json": meta("Español", { enabled: false }),
    });
    expect(list.map((l) => l.code)).toEqual(["en"]);
  });
});

describe("resolveInitialLanguage", () => {
  const codes = ["en", "ar", "de"];
  it("prefers the saved choice", () => expect(resolveInitialLanguage(codes, "de", ["ar"])).toBe("de"));
  it("ignores a saved language that no longer exists", () => expect(resolveInitialLanguage(codes, "fr", ["en-US"])).toBe("en"));
  it("matches the browser language by its base code", () => expect(resolveInitialLanguage(codes, null, ["fr-FR", "ar-SA"])).toBe("ar"));
  it("falls back to English", () => expect(resolveInitialLanguage(codes, null, ["fr-FR"])).toBe("en"));
  it("matchLanguage is case-insensitive", () => expect(matchLanguage(codes, "DE-at")).toBe("de"));
});
