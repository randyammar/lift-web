import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { Settings, X } from "lucide-react";
import { apiGet } from "@/lib/api";
import { cn } from "@ds/utils/cn";
import { TagPicker } from "@/shell/tools/TagPicker";
import { configEdits } from "./configEdits";
import { useControlConfig, useModules } from "./hooks";
import type { ControlConfig } from "./types";
import { useTranslation } from "react-i18next";

type SchemaProperty = { name: string; displayName: string; category: string; description: string | null; editor: "bool" | "enum" | "string" | "number" | "date" | "color" | "tags" | "list" | "object"; values: string[] | null };

/** BaseControlClipboard: Copy / Paste between controls of the same kind. */
let clipboard: ControlConfig | null = null;

/**
 * BaseControlA's configuration adorner: a gear in the control's corner that opens EnsoBaseControlConfigurator.
 * WPF shows it to administrators on every configurable control (LoadAdorner) and to everyone on standalone charts
 * (plot collections, trend windows). Put it inside a `relative group` container.
 */
export function ConfigureButton({ name, kind, standalone, className }: { name: string | undefined; kind: string; standalone?: boolean; className?: string }) {
  const { t: tr } = useTranslation();
  const { data: modules } = useModules();
  const [open, setOpen] = useState(false);
  if (!name || !(standalone || modules?.isAdministrator)) return null;
  return (
    <>
      <button
        type="button"
        title={tr("Common_Configure")}
        aria-label={`Configure ${name}`}
        className={cn("absolute right-1 top-1 z-10 hidden rounded border border-border bg-card/90 p-0.5 text-foreground group-hover:block", open && "block", className)}
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
      >
        <Settings className="h-4 w-4" />
      </button>
      {open && createPortal(<ControlConfigurator name={name} kind={kind} onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

/**
 * EnsoBaseControlConfigurator: the configuration's properties grouped by category (EnsoPropertyGrid), the tags
 * editor, Copy / Paste and Clear. Every change applies at once (SaveConfigurationToCache); it reaches the Director
 * with Save Configuration (view controls) or with the plot collection's Save.
 */
export function ControlConfigurator({ name, kind: defaultKind, onClose }: { name: string; kind: string; onClose: () => void }) {
  const { t: tr } = useTranslation();
  const { config: saved } = useControlConfig(name);
  const config: ControlConfig = (saved as ControlConfig | null) ?? ({ kind: defaultKind } as ControlConfig);
  const kind = (config.kind as string) || defaultKind;
  const { data: schema, error } = useQuery<{ properties: SchemaProperty[] }>({ queryKey: ["control-schema", kind], queryFn: () => apiGet(`/api/controls/schema/${encodeURIComponent(kind)}`), staleTime: Infinity });
  const [filter, setFilter] = useState("");

  const update = (key: string, value: unknown) => configEdits.set(name, { ...config, kind, [key]: value } as ControlConfig);
  const groups = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const map = new Map<string, SchemaProperty[]>();
    for (const p of schema?.properties ?? []) {
      if (q && !p.displayName.toLowerCase().includes(q)) continue;
      map.set(p.category, [...(map.get(p.category) ?? []), p]);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [schema, filter]);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-end bg-scrim/10 p-6" onClick={onClose}>
      <div role="dialog" aria-label={`Configure ${name}`} className="flex max-h-full w-[460px] flex-col bg-card text-[12px] text-foreground shadow-xl" style={{ colorScheme: "light" }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 border-b border-border px-3 py-2">
          <span className="min-w-0 flex-1 truncate font-semibold" title={name}>
            {kind.replace(/Configuration$/, "")} — {name.split(".").pop()}
          </span>
          <button className="border border-border px-2 py-0.5" title={tr("Common_CopyConfiguration")} onClick={() => (clipboard = { ...config, kind })}>
            {tr("Common_Copy")}
          </button>
          <button
            className="border border-border px-2 py-0.5 disabled:opacity-40"
            title={tr("Common_PasteConfiguration")}
            disabled={!clipboard || clipboard.kind !== kind}
            onClick={() => clipboard && configEdits.set(name, { ...clipboard, id: (config as { id?: number }).id } as ControlConfig)}
          >
            {tr("Common_Paste")}
          </button>
          <button className="border border-border px-2 py-0.5 text-danger" title={tr("Common_ClearConfiguration")} onClick={() => {
              // ConfigurationCleared: the configuration is dropped and the popup closes.
              configEdits.clear(name);
              onClose();
            }}
          >
            {tr("Common_Clear")}
          </button>
          <button aria-label={tr("Common_CloseConfigurator")} onClick={onClose}>
            <X className="h-4 w-4" />
          </button>
        </div>
        <input aria-label={tr("Common_SearchProperties")} placeholder={tr("Common_Search")} className="ds-input h-7 text-xs m-2" value={filter} onChange={(e) => setFilter(e.target.value)} />
        <div className="min-h-0 flex-1 overflow-auto px-2 pb-2" data-testid="property-grid">
          {error && <div className="p-2 text-danger">{tr("Common_CouldNotLoadTheConfigurationS")}</div>}
          {groups.map(([category, props]) => (
            <div key={category} className="mb-2">
              <div className="bg-muted px-2 py-0.5 font-semibold">{category}</div>
              {props.map((p) => (
                <PropertyRow key={p.name} property={p} value={(config as Record<string, unknown>)[p.name]} onChange={(v) => update(p.name, v)} />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function PropertyRow({ property: p, value, onChange }: { property: SchemaProperty; value: unknown; onChange: (v: unknown) => void }) {
  const input = "h-[24px] w-full border border-border bg-card px-1";
  let editor: React.ReactNode;
  switch (p.editor) {
    case "bool":
      editor = <input type="checkbox" aria-label={p.displayName} checked={value === true} onChange={(e) => onChange(e.target.checked)} />;
      break;
    case "enum":
      editor = (
        <select aria-label={p.displayName} className={input} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)}>
          {(p.values ?? []).map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      );
      break;
    case "number":
      editor = <input type="number" aria-label={p.displayName} className={input} value={value === null || value === undefined ? "" : String(value)} onChange={(e) => onChange(e.target.value === "" ? 0 : Number(e.target.value))} />;
      break;
    case "color":
      editor = (
        <span className="flex items-center gap-1">
          <input type="color" aria-label={`${p.displayName} colour`} value={toHex(value)} onChange={(e) => onChange(`#FF${e.target.value.slice(1).toUpperCase()}`)} />
          <input aria-label={p.displayName} className={input} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} />
        </span>
      );
      break;
    case "tags":
      editor = <TagsEditor value={value} onChange={onChange} />;
      break;
    case "list":
    case "object":
      editor = <span className="truncate text-muted-foreground">{value === null || value === undefined ? "(none)" : Array.isArray(value) ? `(${value.length} items)` : "(object)"}</span>;
      break;
    default:
      editor = <input aria-label={p.displayName} className={input} value={value === null || value === undefined ? "" : String(value)} onChange={(e) => onChange(e.target.value)} />;
  }
  return (
    <div className={cn("grid items-center gap-2 border-b border-border px-2 py-0.5", p.editor === "tags" ? "grid-cols-1" : "grid-cols-[160px_1fr]")} title={p.description ?? undefined}>
      <span className="truncate text-foreground">{p.displayName}</span>
      {editor}
    </div>
  );
}

/** TagsEditor: the tags in order (with their series colour when the tag type has one), add / remove. */
function TagsEditor({ value, onChange }: { value: unknown; onChange: (v: unknown) => void }) {
  const list = (Array.isArray(value) ? value : []) as Record<string, unknown>[];
  const names = list.map((t) => String(t?.tagName ?? ""));
  return (
    <div className="border border-border" data-testid="tags-editor">
      {list.map((t, i) => (
        <div key={`${names[i]}-${i}`} className="flex items-center gap-1 border-b border-border px-1 py-0.5">
          <span className="min-w-0 flex-1 truncate">{names[i]}</span>
          {"seriesColor" in t && (
            <input type="color" aria-label={`${names[i]} colour`} value={toHex(t.seriesColor)} onChange={(e) => onChange(list.map((x, j) => (j === i ? { ...x, seriesColor: `#FF${e.target.value.slice(1).toUpperCase()}` } : x)))} />
          )}
          <button aria-label={`Remove ${names[i]}`} className="px-1 text-danger" onClick={() => onChange(list.filter((_, j) => j !== i))}>
            ✕
          </button>
        </div>
      ))}
      <TagPicker tags={[]} onChange={(added) => onChange([...list, ...added.filter((a) => !names.includes(a)).map((tagName) => ({ ...(list[0] ? blank(list[0]) : {}), tagName }))])} />
    </div>
  );
}

/** A new tag entry shaped like the others (same keys, default values). */
function blank(sample: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(sample).map(([k, v]) => [k, typeof v === "boolean" ? false : typeof v === "number" ? 0 : typeof v === "string" ? "" : null]));
}

/** "#AARRGGBB" / "#RRGGBB" / named → "#rrggbb" for the colour input. */
function toHex(v: unknown) {
  const s = String(v ?? "");
  const m = /^#([0-9a-f]{2})?([0-9a-f]{6})$/i.exec(s);
  return m ? `#${m[2].toLowerCase()}` : "#000000";
}
