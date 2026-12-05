import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowBigDown, ArrowBigUp, Plus } from "lucide-react";
import { apiGet, apiPost } from "@/lib/api";
import { useMappings, useTagValues } from "@/enso/hooks";
import { useEnsoShellActions } from "@/enso/context";
import { replaceDeviceNameInTag } from "@/enso/tagHelper";
import { formatDate, formatNumber } from "@/enso/dotnetFormat";
import type { Asset, TagValue } from "@/enso/types";
import { AutoCompleteBox } from "@ds/components/autocomplete";
import { ConfirmWriteDialog, type PendingWrite } from "@/components/enso/ConfirmWriteDialog";
import { DataGrid, type DataGridColumn } from "@ds/components/data-grid";
import { StatusDot } from "@ds/components/display";
import { selection } from "@/shell/selection";
import { OVERVIEW_VARS, OVERVIEW_VARS_GUID } from "../overviewVariables";
import { overviewState } from "../overviewState";
import { useDashboardAreas, useFieldOrAllWells } from "../areaWells";
import { defineDashboard, type DashboardProps } from "../dashboards";
import { statusCellBrush } from "../wellStatus";
import { AreaHeader, pickArea } from "./AreaHeader";
import { useTranslation } from "react-i18next";

type ColumnKind = "status" | "timestamp" | "remarks" | "value";
type KocColumn = { key: string; header: string; tag: string; kind: ColumnKind };
type AssetTypeProperty = { name: string; assetTypeId: number; dataType: string | null; dimension: number };

/** KOCDashboardViewmodel.GetAlarmValue: 1 Up, -3 Failed, anything else Down. */
const kocAlarmValue = (v: number) => (v === 1 ? "Up" : v === -3 ? "Failed" : "Down");

/** Columns added with "Add Column" live for the session, like the WPF view model (never saved). */
let addedColumns: string[] = [];
const addedListeners = new Set<() => void>();
const addedStore = {
  get: () => addedColumns,
  add(name: string) {
    if (addedColumns.includes(name)) return;
    addedColumns = [...addedColumns, name];
    addedListeners.forEach((l) => l());
  },
  subscribe(l: () => void) {
    addedListeners.add(l);
    return () => {
      addedListeners.delete(l);
    };
  },
};

/**
 * KOCDashboardViewmodel.GetMappings → Columns: the Alarm mapping's Status column, then — where the
 * "Additional Columns" mapping is — a TimeStamp column and each "tag;header" entry (headed by the tag's
 * point name, a "…Remarks" one editable), then the session's added columns. TimeStamp shows third (DisplayIndex 2).
 */
export function kocColumns(mappings: { variableName: string; tagName: string | null; defaultValue: string | null }[], added: string[]): KocColumn[] {
  const list: KocColumn[] = [];
  for (const m of mappings) {
    if (m.variableName === OVERVIEW_VARS.Alarm && m.tagName) list.push({ key: `status:${m.tagName}`, header: "Status", tag: m.tagName, kind: "status" });
    if (m.variableName === OVERVIEW_VARS.AdditionalColumns) {
      list.push({ key: "timestamp", header: "TimeStamp", tag: "test.Timestamp", kind: "timestamp" });
      for (const entry of (m.defaultValue ?? "").split(",")) {
        const tag = entry.split(";")[0].trim();
        if (!tag || !tag.includes(".")) continue;
        const header = tag.split(".")[1];
        if (list.some((c) => c.header === header)) continue;
        list.push({ key: `col:${tag}`, header, tag, kind: header.includes("Remarks") ? "remarks" : "value" });
      }
    }
  }
  for (const name of added) if (!list.some((c) => c.header === name)) list.push({ key: `added:${name}`, header: name, tag: `test.${name}`, kind: "value" });
  const ts = list.findIndex((c) => c.kind === "timestamp");
  if (ts > 1) list.splice(1, 0, ...list.splice(ts, 1));
  return list;
}

/** GetScaledFontSizeWRTScreenSize (logical screen width → cell font size). */
function scaledFontSize() {
  const w = typeof window !== "undefined" ? window.screen.width : 1920;
  return w < 1280 ? 12 : w < 1600 ? 13 : w < 1920 ? 14 : w < 2560 ? 15 : 16;
}

type Row = { asset: Asset; name: string; displayName: string; tags: Record<string, string> };

/**
 * Enso.Sole.Lift.Overview.UI.KOCDashboard.KOCDashboardView: every well of the selected area with its live
 * status and the configured / added columns, the up / down well counts, "Add Column" from the asset type
 * properties, and an editable Remarks column (written through the gateway's guarded setpoint writer).
 */
export function KocDashboard(_: DashboardProps) {
  const { t } = useTranslation();
  const { areas, loading } = useDashboardAreas();
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const effectiveName = pickArea(areas, selectedName, overviewState.getSelectedField());
  const area = areas.find((a) => a.name === effectiveName) ?? null;

  const { data: mappings } = useMappings(OVERVIEW_VARS_GUID);
  const added = useSyncExternalStore(addedStore.subscribe, addedStore.get);
  const columns = useMemo(() => kocColumns(mappings ?? [], added), [mappings, added]);

  const { wells } = useFieldOrAllWells(area?.name);
  const rows: Row[] = useMemo(
    () =>
      (wells ?? []).map((w) => ({
        asset: w,
        name: w.name,
        displayName: w.displayName ?? w.name,
        tags: Object.fromEntries(columns.filter((c) => c.kind !== "timestamp").map((c) => [c.key, replaceDeviceNameInTag(c.tag, w.name)])),
      })),
    [wells, columns],
  );
  const values = useTagValues(rows.flatMap((r) => Object.values(r.tags)));

  // LoadAssetTypeProperties: properties of the listed wells' types that aren't columns yet.
  const { data: properties } = useQuery<AssetTypeProperty[]>({ queryKey: ["assets", "type-properties"], queryFn: () => apiGet("/api/assets/type-properties"), staleTime: 10 * 60 * 1000 });
  const listedTypes = useMemo(() => new Set((wells ?? []).map((w) => w.assetTypeId)), [wells]);
  const candidates = useMemo(() => {
    const names: string[] = [];
    for (const p of properties ?? []) {
      if (!listedTypes.has(p.assetTypeId) || columns.some((c) => c.header === p.name) || names.includes(p.name)) continue;
      names.push(p.name);
    }
    return names;
  }, [properties, listedTypes, columns]);
  const [picked, setPicked] = useState<string | null>(null);

  const statusColumn = columns.find((c) => c.kind === "status");
  const statusOf = (r: Row) => {
    const v = statusColumn ? values[r.tags[statusColumn.key]]?.v : undefined;
    return typeof v === "number" ? kocAlarmValue(v) : "";
  };
  const up = rows.filter((r) => statusOf(r) === "Up").length;
  const down = rows.length - up;

  // Remarks: optimistic text until the live value catches up.
  const [localRemarks, setLocalRemarks] = useState<Record<string, string>>({});
  const [pending, setPending] = useState<PendingWrite | null>(null);
  const shell = useEnsoShellActions();

  const fontSize = scaledFontSize();
  const timestampOf = (r: Row) => {
    let latest = 0;
    for (const c of columns) {
      if (c.kind !== "value") continue;
      const ts = values[r.tags[c.key]]?.ts;
      if (ts) latest = Math.max(latest, Date.parse(ts));
    }
    return latest || null;
  };

  const gridColumns: DataGridColumn<Row>[] = [
    {
      key: "well",
      header: t("Common_WellName"),
      minWidth: 140,
      value: (r) => r.displayName,
      onCellDoubleClick: (r) => {
        // ViewPropertiesCommandExecute: select the well, then LoadAssetPropertiesViewCommand.
        if (!selection.get().includes(r.name)) selection.set([...selection.get(), r.name]);
        shell.openAssetProperties?.(r.name);
      },
    },
    ...columns.map<DataGridColumn<Row>>((c) => {
      if (c.kind === "status")
        return { key: c.key, header: t("Overview_Status"), width: 130, value: statusOf, render: (r) => <StatusDot size={14} glow color={statusCellBrush(statusOf(r))} /> };
      if (c.kind === "timestamp")
        return { key: c.key, header: t("Overview_TimeStamp"), width: 160, value: (r) => timestampOf(r) ?? 0, format: (v) => (typeof v === "number" && v > 0 ? formatDate(new Date(v), "M/d/yyyy h:mm:ss tt") : "") };
      if (c.kind === "remarks")
        return {
          key: c.key,
          header: t("Overview_Remarks"),
          width: 400,
          minWidth: 400,
          align: "left",
          value: (r) => localRemarks[r.name] ?? text(values[r.tags[c.key]]),
          render: (r) => (
            <RemarksCell
              value={localRemarks[r.name] ?? text(values[r.tags[c.key]])}
              onCommit={(next, previous) =>
                setPending({
                  title: t("Overview_UpdateRemarks"),
                  target: `${r.displayName} remarks`,
                  from: previous,
                  to: next,
                  run: async () => {
                    await apiPost("/api/koc/remarks", { well: r.name, value: next });
                    setLocalRemarks((m) => ({ ...m, [r.name]: next }));
                  },
                })
              }
            />
          ),
        };
      return { key: c.key, header: c.header, minWidth: 160, value: (r) => cellValue(values[r.tags[c.key]]), format: (v) => (typeof v === "number" ? (formatNumber(v, "N0") ?? "") : text(v)) };
    }),
  ];

  // Forget an optimistic remark once the live value shows it.
  useEffect(() => {
    const remarks = columns.find((c) => c.kind === "remarks");
    if (!remarks) return;
    setLocalRemarks((m) => {
      const next = { ...m };
      let changed = false;
      for (const r of rows) {
        if (next[r.name] !== undefined && text(values[r.tags[remarks.key]]) === next[r.name]) {
          delete next[r.name];
          changed = true;
        }
      }
      return changed ? next : m;
    });
  }, [values, rows, columns]);

  return (
    <div className="flex h-full flex-col text-[12px] text-foreground" data-testid="koc-dashboard">
      <AreaHeader areas={areas} selected={area} onSelect={setSelectedName} loading={loading} />
      <div className="mt-2.5 flex items-start">
        <div className="flex items-center">
          <span className="mr-2.5 text-[14px] font-light">{t("Overview_SelectColumn")}</span>
          <AutoCompleteBox label={t("Overview_SelectDataPoint")} placeholder={t("Overview_SelectDataPoint")} items={candidates} value={picked} onChange={setPicked} className="min-w-[200px]" />
          <button
            title={t("Overview_AddColumn")}
            disabled={!picked}
            className="m-[5px] flex h-[30px] items-center gap-[5px] border border-border bg-card px-2.5 hover:bg-accent disabled:opacity-50"
            onClick={() => {
              if (!picked) return;
              addedStore.add(picked);
              setPicked(null);
            }}
          >
            <Plus className="h-4 w-4" />
            {t("Overview_AddColumn")}
          </button>
        </div>
        <div className="ml-5 flex items-center" data-testid="koc-up">
          <ArrowBigUp className="h-10 w-10 text-success" fill="currentColor" />
          <span className="ml-[5px] text-[16px] font-semibold text-success">{countText(up)}</span>
        </div>
        <div className="ml-5 flex items-center" data-testid="koc-down">
          <ArrowBigDown className="h-10 w-10 text-danger" fill="currentColor" />
          <span className="ml-[5px] text-[16px] font-semibold text-danger">{countText(down)}</span>
        </div>
      </div>
      <div className="relative mt-2.5 min-h-0 flex-1">
        <DataGrid search
          rows={rows}
          columns={gridColumns}
          rowKey={(r) => r.name}
          selectable
          rowHeight={45}
          cellClassName="font-semibold"
          className="h-full"
          style={{ fontSize }}
          testId="koc-grid"
        />
        {wells === null && (
          <div className="absolute inset-0 flex items-center justify-center bg-card/60">
            <div className="border border-border bg-card px-4 py-3 shadow">{t("Overview_GeneratingSummary")}</div>
          </div>
        )}
      </div>
      <ConfirmWriteDialog pending={pending} onClose={() => setPending(null)} />
    </div>
  );
}

const countText = (n: number) => `${n} well${n > 1 ? "s" : ""}`;
const text = (v: TagValue | undefined | unknown): string => {
  const raw = v && typeof v === "object" && "v" in (v as TagValue) ? (v as TagValue).v : v;
  return raw === null || raw === undefined ? "" : String(raw);
};
/** OnWellsLoaded: strings as they are, numbers as numbers, anything else 0. */
const cellValue = (v: TagValue | undefined): unknown => (typeof v?.v === "string" || typeof v?.v === "number" ? v.v : 0);

/** The Remarks cell: double-click (or F2 / Enter) to edit; Enter or leaving commits, Escape cancels. */
function RemarksCell({ value, onCommit }: { value: string; onCommit: (next: string, previous: string) => void }) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const input = useRef<HTMLInputElement>(null);
  const done = useRef(false);
  useEffect(() => {
    if (editing) {
      done.current = false;
      input.current?.focus();
    }
  }, [editing]);
  const commit = () => {
    if (done.current) return;
    done.current = true;
    setEditing(false);
    // After this key / blur event: the confirmation dialog must not receive it.
    if (draft !== value) setTimeout(() => onCommit(draft, value), 0);
  };
  if (editing)
    return (
      <input
        ref={input}
        aria-label={t("Overview_Remarks")}
        maxLength={1000}
        value={draft}
        className="ds-input h-7 text-xs w-full"
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commit();
          } else if (e.key === "Escape") {
            e.preventDefault();
            done.current = true;
            setEditing(false);
          }
          e.stopPropagation();
        }}
        onClick={(e) => e.stopPropagation()}
      />
    );
  return (
    <div
      tabIndex={0}
      title={t("Overview_DoubleClickToEdit")}
      className="min-h-[20px] w-full cursor-text whitespace-pre-wrap break-words outline-none"
      onDoubleClick={() => {
        setDraft(value);
        setEditing(true);
      }}
      onKeyDown={(e) => {
        if (e.key === "F2" || e.key === "Enter") {
          setDraft(value);
          setEditing(true);
        }
      }}
    >
      {value}
    </div>
  );
}

defineDashboard("koc", KocDashboard);
