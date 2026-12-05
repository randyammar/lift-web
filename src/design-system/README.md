# Nybl design system

Reusable styling, theming, config and components for the Nybl web apps (LIFT today; SEC / Pepsi can share it
later). It lives in `src/design-system/` and is imported through the `@ds/*` alias.

**Rule:** nothing in this folder imports app code (`@/…`), app APIs, translations or Enso specifics. If a
component needs app data, the app passes it in as props.

| Folder | What |
|---|---|
| `styles/tokens.css` | **The only place colours are defined** — surfaces, brand / accents, feedback, status, severity, risk, production, chart palette. Light in `:root`, dark in `.dark`, accents in `[data-color-theme]`. |
| `styles/base.css` | Base element styles, `ds-*` helper classes, scrollbars, theme cross-fade. Import it before `@tailwind`. |
| `tailwind.preset.cjs` | Maps every token to Tailwind colours (`bg-primary/10`, `text-severity-critical`, `bg-chart-3`…). Apps: `presets: [require("…/tailwind.preset.cjs")]`. |
| `theme/` | `ThemeProvider` (light / dark with a view-transition cross-fade), `ColorThemeProvider` (accent), `ScaleProvider` (text size, bold labels), `tokens.ts` (`tokenColor()` for DOM, `useTokens().resolve()` for canvases, server colour names → tokens). |
| `components/` | Button, Input / Textarea / NativeSelect / Field, Checkbox / Switch, Tabs, Tooltip / Popover, Dialog, Sheet, DropdownMenu, Select, Card, Table, Skeleton + shaped skeletons (`skeletons.tsx`), layout (`Panel`, `Toolbar`), feedback (`EmptyState`, `ErrorState`, `Callout`, `Spinner`), display (`Badge`, `StatusDot`, `StatTile`, `Segmented`, `LegendItem`), `DataGrid` (sort, distinct filters, extended selection, grouping, row details, virtualisation), theme controls. |
| `hooks/`, `utils/` | `useMediaQuery`, `cn`. |

Re-branding = editing `tokens.css`. Adding an accent = one `--accent-<name>` token + a `[data-color-theme="<name>"]` block + an entry in `ACCENTS`.
