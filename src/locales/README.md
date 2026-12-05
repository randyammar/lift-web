# Localization — adding a language

A language is a folder in `src/locales/`. There is no list to edit: the app finds every folder that has a
`meta.json` and offers it in the user menu (avatar → **Language**).

```
src/locales/
  en/  meta.json  translation.json     ← English, the fallback
  de/  meta.json  translation.json     ← example: a new language
```

## Add a language (e.g. German)

1. **Copy** the `en/` folder to `de/` (folder name = language code: `de`, `ar`, `es`, `fr`, …).
2. **Edit `de/meta.json`:**
   ```json
   { "name": "German", "nativeName": "Deutsch", "dir": "ltr" }
   ```
   | Field | Meaning |
   |---|---|
   | `name` | English name (shown as a tooltip) |
   | `nativeName` | Name in its own language — this is what the picker shows |
   | `dir` | `"ltr"` or `"rtl"` (use `"rtl"` for Arabic, Hebrew, Persian, Urdu) |
   | `enabled` | optional; `false` keeps the folder in the repo but hides it from users (work in progress) |
3. **Translate `de/translation.json`.** Change only the values, never the keys:
   ```json
   { "Logout": "Abmelden", "Cancel": "Abbrechen" }
   ```
   Keep `{{placeholders}}` exactly as written.
4. **Check:** run `npm test`. `parity.test.ts` fails and lists any key that is missing from, or extra in, the new file.
5. **Run the app** (`npm run dev`) and pick the language from the user menu.

That is all — no code changes, no registration.

## How it behaves

- **Picker:** shown only when two or more enabled languages exist. With just English there is no language option.
  Up to three languages show as a toggle; more show as a list.
- **Remembered per browser:** the choice is stored in `localStorage` (`lift-language`). Nothing is saved on the server.
- **First visit:** the browser's language is used if it is supported (`de-AT` → `de`), otherwise English.
- **Missing keys:** a key absent from a translation shows its English text; a key absent everywhere shows `[Key]`.
- **Right-to-left:** `dir: "rtl"` sets `<html dir="rtl">` and the Radix components mirror. Page layouts mirror
  only where they use logical Tailwind classes (`ms-`, `pe-`, `start-`, `text-start`) rather than `ml-`, `pr-`,
  `left-`, `text-left`; use the logical ones in new code.
- **Lazy loading:** only English is in the main bundle; other languages are fetched the first time they are chosen.

## Adding text to the app

New UI text goes in `en/translation.json` under a prefixed key (`LoginPage_Login`, `SystemMessages_…`) and is read
with `const { t } = useTranslation(); t("Key")`. Add the same key to every other language folder, or `npm test` fails.
Data that comes from the server (well, tag and asset names, alarm text) is shown as received and is not translated.
