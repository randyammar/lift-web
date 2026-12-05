import { describe, expect, it } from "vitest";
import { buildLanguages, type LanguageMeta } from "@/lib/languages";

// A key present in English but missing from another language shows English text there; a key that exists only in
// another language shows "[Key]" under English. Both are caught here so a new locale folder is complete.
const metas = import.meta.glob<LanguageMeta>("./*/meta.json", { eager: true, import: "default" });
const translations = import.meta.glob<Record<string, string>>("./*/translation.json", { eager: true, import: "default" });
const keysOf = (code: string) => Object.keys(translations[`./${code}/translation.json`] ?? {}).sort();

describe("locale folders", () => {
  const languages = buildLanguages(Object.fromEntries(Object.entries(metas).map(([p, m]) => [p.replace("./", "../locales/"), m])));

  it("has English", () => expect(languages.some((l) => l.code === "en")).toBe(true));

  it.each(languages.map((l) => [l.code, l]))("%s has a valid meta.json and translation.json", (code, lang) => {
    expect(lang.name).toBeTruthy();
    expect(lang.nativeName).toBeTruthy();
    expect(["ltr", "rtl"]).toContain(lang.dir);
    expect(translations[`./${code}/translation.json`]).toBeDefined();
  });

  it.each(languages.filter((l) => l.code !== "en").map((l) => [l.code]))("%s has exactly the English keys", (code) => {
    expect(keysOf(code)).toEqual(keysOf("en"));
  });
});
