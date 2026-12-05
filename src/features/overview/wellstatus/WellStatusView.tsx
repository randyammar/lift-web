import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiPost, apiPostNdjson, downloadAuthedPost } from "@/lib/api";
import { useMappings } from "@/enso/hooks";
import { useEnsoShellActions } from "@/enso/context";
import { formatDate } from "@/enso/dotnetFormat";
import type { TagDescription, TagValue } from "@/enso/types";
import { cn } from "@ds/utils/cn";
import { AssetTree, withPathExpanded } from "./AssetTree";
import { DataGrid, type DataGridColumn } from "@ds/components/data-grid";
import { ExportButton } from "@/components/enso/ExportButton";
import { AlertDialog } from "@ds/components/dialogs";
import { selection } from "@/shell/selection";
import { useViewMenuItems, useViewTitle, VectorIcon, type FrameMenuItem } from "@/shell/frameContext";
import { AssetTypes, useAssetRelationships, useAssets, isSupportedWell } from "../../common/assets";
import { OVERVIEW_VARS, OVERVIEW_VARS_GUID } from "../overviewVariables";
import {
  buildShifts,
  buildTree,
  longTime,
  nodeWells,
  oilRateDisplay,
  producingMethod,
  selectedTime,
  statusColor,
  statusDescription,
  statusDisplay,
  toInt32,
  walk,
  type Shift,
  type TreeNode,
  type WellRow,
} from "./wellStatusModel";
import { useTranslation } from "react-i18next";

const V = OVERVIEW_VARS;
const TIME_OPTIONS = ["Now", "12 hours ago", "Yesterday", "2 days ago"];

type Snapshot = { values: Record<string, TagValue>; known: Set<string> };
type HistoryUnit = { ts: number; v: unknown };

const pointOf = (tag: string | null | undefined) => (tag && tag.includes(".") ? tag.split(".")[1] : null);

async function snapshot(tags: string[]): Promise<Snapshot> {
  const values: Record<string, TagValue> = {};
  const known = new Set<string>();
  for (let i = 0; i < tags.length; i += 5000) {
    const part = tags.slice(i, i + 5000);
    const [vals, descs] = await Promise.all([
      apiPost("/api/tags/values", { tags: part }) as Promise<TagValue[]>,
      apiPost("/api/tags/describe", { tags: part }) as Promise<TagDescription[]>,
    ]);
    for (const v of vals) values[v.t] = v;
    for (const d of descs) known.add(d.key);
  }
  return { values, known };
}

/**
 * GetHistorianDataForTimeView: [start - 30 min, start], ascending, and — as the WPF chunk handler sets
 * isComplete after the first chunk — only the first chunk's first unit per tag.
 */
async function firstUnits(tags: string[], from: Date, to: Date): Promise<Record<string, HistoryUnit>> {
  const result: Record<string, HistoryUnit> = {};
  if (!tags.length) return result;
  const controller = new AbortController();
  let done = false;
  await apiPostNdjson(
    "/api/historian",
    {
      tags,
      from: from.toISOString(),
      to: to.toISOString(),
      resolutionMinutes: 0,
      ascending: true,
    },
    (line) => {
      if (done || !line.chunk) return;
      for (const [tag, points] of Object.entries(line.chunk as Record<string, [number, unknown][]>)) {
        if (points.length) result[tag] = { ts: points[0][0], v: points[0][1] };
      }
      done = true;
      controller.abort();
    },
    controller.signal,
  ).catch(() => {});
  return result;
}

/**
 * Enso.Sole.Lift.Overview.UI.WellStatus.WellStatusView ("Well Status Summary"): the region tree with well
 * counts, up / down totals for Now / 12 hours ago / Yesterday / 2 days ago / a custom time (historian) or the
 * configured shifts, and the selected node's wells with properties / alarms buttons, PDF and Excel export.
 */
export default function WellStatusView() {
  const { t: tr } = useTranslation();
  const { data: assets } = useAssets();
  const { data: relationships } = useAssetRelationships();
  const { data: mappings } = useMappings(OVERVIEW_VARS_GUID);
  const actions = useEnsoShellActions();

  // ---- GetMappings ----
  const cfg = useMemo(() => {
    const m = (name: string) => mappings?.find((x) => x.variableName === name);
    const shiftHours = Number.parseFloat(m(V.ShiftDurationInHours)?.defaultValue ?? "");
    const shifts = Number.parseInt(m(V.NumberOfShiftsToDisplay)?.defaultValue ?? "", 10);
    const first = m(V.FirstShiftStartTime);
    return {
      alarm: pointOf(m(V.Alarm)?.tagName),
      oil: pointOf(m(V.OilRate)?.tagName),
      gathering: pointOf(m(V.WellGatheringCenter)?.tagName),
      shiftHours: Number.isFinite(shiftHours) ? shiftHours : 8,
      numberOfShifts: Number.isFinite(shifts) ? shifts : 3,
      firstShiftStart: first ? first.defaultValue : "0000",
    };
  }, [mappings]);

  // ---- Initialize (also the Refresh button) ----
  const [generation, setGeneration] = useState(0);
  const [now, setNow] = useState(() => new Date());
  const [tree, setTree] = useState<TreeNode[] | null>(null);
  const [selectedNode, setSelectedNode] = useState<TreeNode | null>(null);
  const [expanded, setExpanded] = useState<Set<TreeNode>>(new Set());
  const [busy, setBusy] = useState(true);
  const [productionHeader, setProductionHeader] = useState("Production");
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [selectedShift, setSelectedShift] = useState<Shift | null>(null);
  const cache = useRef<Map<number, Record<string, { status: number; ts: Date | null; oil: number }>>>(new Map());
  const historianTags = useRef<string[]>([]);

  useEffect(() => {
    if (!assets || !relationships || !mappings) return;
    let cancelled = false;
    (async () => {
      setBusy(true);
      const loadedAt = new Date();
      const wellAssets = assets.filter((a) => isSupportedWell(a.assetTypeId));
      const tagsOf = (name: string) => ({
        status: cfg.alarm ? `${name}.${cfg.alarm}` : null,
        oil: cfg.oil ? `${name}.${cfg.oil}` : null,
        gathering: cfg.gathering ? `${name}.${cfg.gathering}` : null,
      });
      const all = wellAssets.flatMap((a) => Object.values(tagsOf(a.name)).filter((t): t is string => !!t));
      const snap = all.length ? await snapshot(all) : { values: {}, known: new Set<string>() };
      if (cancelled) return;
      let header = "Production";
      const queryTags: string[] = [];
      const nowUnit: Record<string, { status: number; ts: Date | null; oil: number }> = {};
      const nodes = buildTree(assets, relationships, (a) => {
        const t = tagsOf(a.name);
        const row: WellRow = {
          name: a.name,
          displayName: a.displayName ?? a.name,
          producingMethod: producingMethod(a.assetTypeId),
          gatheringCenter: "Unknown",
          oilRate: 0,
          status: -1,
          timeStamp: null,
        };
        if (t.status && snap.known.has(t.status)) {
          const p = snap.values[t.status];
          queryTags.push(t.status);
          row.status = toInt32(p?.v ?? 0);
          row.timeStamp = p?.ts ? new Date(p.ts) : null;
        }
        if (t.oil && snap.known.has(t.oil)) {
          const p = snap.values[t.oil];
          queryTags.push(t.oil);
          if (typeof p?.v === "number" && p.k !== "i") row.oilRate = p.v;
        }
        if (t.gathering && snap.known.has(t.gathering) && typeof snap.values[t.gathering]?.v === "string")
          row.gatheringCenter = snap.values[t.gathering].v as string;
        nowUnit[a.name] = {
          status: row.status,
          ts: row.timeStamp,
          oil: row.oilRate,
        };
        return row;
      });
      // ProductionColumnHeader takes the unit of the oil rate points read while building (the last one wins).
      const oilTags = cfg.oil
        ? wellAssets
            .map((a) => `${a.name}.${cfg.oil}`)
            .filter((t) => snap.known.has(t) && typeof snap.values[t]?.v === "number")
            .slice(0, 5000)
        : [];
      const units = oilTags.length ? ((await apiPost("/api/tags/describe", { tags: oilTags }).catch(() => [])) as TagDescription[]) : [];
      if (cancelled) return;
      for (const d of units) if (d.unit?.trim()) header = `Production (${d.unit})`;
      cache.current = new Map([[loadedAt.getTime(), nowUnit]]);
      historianTags.current = queryTags;
      setNow(loadedAt);
      setProductionHeader(header);
      setTree(nodes);
      const firstRoot = nodes[0] ?? null;
      setExpanded(new Set(firstRoot ? [firstRoot] : []));
      setSelectedNode(firstRoot);
      const s = buildShifts(cfg.firstShiftStart, cfg.shiftHours, cfg.numberOfShifts, loadedAt);
      setShifts(s);
      setSelectedShift(s[0] ?? null);
      setTimeIndex(0);
      setUnit(nowUnit);
      // LoadSelectedAssetFromDataCenter: the last selected FIELD, or a selected well's parent node.
      const last = selection.get()[selection.get().length - 1];
      const lastAsset = last ? assets.find((a) => a.name === last) : undefined;
      let target: string | null = null;
      if (lastAsset?.assetTypeId === AssetTypes.FIELD) target = lastAsset.name;
      else if (lastAsset && isSupportedWell(lastAsset.assetTypeId)) {
        const rel = relationships.find((r) => r.childAssetId === lastAsset.id);
        const parent = rel ? assets.find((a) => a.id === rel.parentAssetId) : undefined;
        if (parent) {
          target = parent.name;
          if (!selection.get().includes(parent.name)) selection.set([...selection.get(), parent.name]); // SelectAsset(fieldAsset.Name)
        }
      }
      if (target) {
        for (const n of walk(nodes)) {
          if (n.asset.name !== target) continue;
          setSelectedNode(n);
          setExpanded((e) => withPathExpanded(e, n));
          break;
        }
      }
      setBusy(false);
    })().catch(() => setBusy(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assets, relationships, mappings, cfg, generation]);

  // ---- time / shift view ----
  const [timeIndex, setTimeIndex] = useState(0);
  const [custom, setCustom] = useState(() => new Date(Date.now() - 7 * 86400000));
  const [shiftView, setShiftView] = useState(false);
  const [unit, setUnit] = useState<Record<string, { status: number; ts: Date | null; oil: number }>>({});
  const start = selectedTime(timeIndex, now, custom);

  const switchTime = useCallback(
    async (index: number, customDate = custom) => {
      setTimeIndex(index);
      const at = selectedTime(index, now, customDate);
      const key = at.getTime();
      const cached = cache.current.get(key);
      if (cached) {
        setUnit(cached);
        return;
      }
      setBusy(true);
      const units = await firstUnits(historianTags.current, new Date(key - 30 * 60000), at);
      const map: Record<string, { status: number; ts: Date | null; oil: number }> = {};
      const byWell: Record<string, { status?: HistoryUnit; oil?: HistoryUnit }> = {};
      for (const [tag, u] of Object.entries(units)) {
        const [well, point] = tag.split(".");
        if (point === cfg.alarm) (byWell[well] ??= {}).status = u;
        else if (point === cfg.oil) (byWell[well] ??= {}).oil = u;
      }
      for (const n of tree ?? [])
        for (const w of nodeWells(n)) {
          const b = byWell[w.name];
          map[w.name] = {
            status: b?.status ? toInt32(b.status.v) : -1,
            ts: b?.status ? new Date(b.status.ts) : null,
            oil: b?.oil && Number.isFinite(Number(b.oil.v)) ? Number(b.oil.v) : -1,
          };
        }
      cache.current.set(key, map);
      setUnit(map);
      setBusy(false);
    },
    [custom, now, tree, cfg.alarm, cfg.oil],
  );

  // UpdateNodeForTimeView: wells without data for the selected time show UNKNOWN.
  const rows: (WellRow & { uid: string })[] = useMemo(() => {
    if (!selectedNode) return [];
    // Shift view lists only wells flagged IsVisible, which only UpdateNodeForShiftView sets — and WPF never
    // calls it (UpdateShiftView runs the time-view update), so the shift view's grid is always empty.
    if (shiftView) return [];
    // A well under two nodes (e.g. its field and its operator) is listed twice, as in WPF.
    return nodeWells(selectedNode).map((w, i) => {
      const u = unit[w.name];
      const row = u ? { ...w, status: u.status, timeStamp: u.ts, oilRate: u.oil } : { ...w, status: -1, timeStamp: null, oilRate: -1 };
      return { ...row, uid: `${w.name}#${i}` };
    });
  }, [selectedNode, unit, shiftView]);
  const totals = useMemo(() => {
    let up = 0;
    let down = 0;
    if (!shiftView) for (const r of rows) r.status === 1 ? up++ : down++;
    return { up, down };
  }, [rows, shiftView]);

  // ---- header (Title + SelectedTabMenuItems) ----
  useViewTitle(shiftView ? "Well Status - Shift View" : "Well Status - Time View");
  const menu: FrameMenuItem[] = useMemo(
    () => [
      shiftView
        ? {
            icon: "HistoryViewIcon",
            toolTip: "Switch To Time View",
            onClick: () => setShiftView(false),
          }
        : {
            icon: "HistoryViewIcon",
            toolTip: "Switch To Shift View",
            onClick: () => setShiftView(true),
          },
    ],
    [shiftView],
  );
  useViewMenuItems(menu);

  // ---- grid ----
  const selectWell = (name: string) => {
    if (!selection.get().includes(name)) selection.set([...selection.get(), name]);
  };
  const columns: DataGridColumn<WellRow & { uid: string }>[] = [
    {
      key: "Actions",
      header: tr("Common_Actions"),
      sortable: false,
      filterable: false,
      value: () => "",
      render: (r) => (
        <div className="flex items-center">
          <button
            title={tr("Overview_ViewWellProperties")}
            className="invisible opacity-80 hover:opacity-100 hover:drop-shadow group-hover:visible"
            onClick={() => {
              selectWell(r.name);
              actions.openAssetProperties?.(r.name);
            }}
          >
            <VectorIcon name="DataCenterIcon" size={18} />
          </button>
          <button
            title={tr("Overview_ViewWellAlarms")}
            className="invisible ml-[3px] opacity-80 hover:opacity-100 hover:drop-shadow group-hover:visible"
            onClick={() => {
              selectWell(r.name);
              actions.openAssetAlarms?.(r.name);
            }}
          >
            <VectorIcon name="AlarmIcon" size={18} />
          </button>
        </div>
      ),
    },
    {
      key: "Name",
      header: tr("Common_Name"),
      width: 200,
      align: "left",
      value: (r) => r.displayName,
      render: (r) => <span className="font-semibold">{r.displayName}</span>,
    },
    {
      key: "ProducingMethod",
      header: tr("Overview_ProductionType"),
      align: "left",
      value: (r) => r.producingMethod,
    },
    {
      key: "GatheringCenter",
      header: tr("Overview_GatheringCenter"),
      align: "left",
      value: (r) => r.gatheringCenter,
    },
    {
      key: "OilRate",
      header: productionHeader,
      align: "left",
      value: (r) => r.oilRate,
      render: (r) => <span className="font-semibold">{oilRateDisplay(r.oilRate)}</span>,
    },
    {
      key: "Status",
      header: tr("Overview_Status"),
      width: 100,
      align: "left",
      value: (r) => statusDisplay(r.status),
      render: (r) => (
        <span className="font-semibold" style={{ color: statusColor(r.status) }}>
          {statusDisplay(r.status)}
        </span>
      ),
    },
    {
      key: "TimeStamp",
      header: tr("Overview_TimeStamp"),
      width: 150,
      align: "left",
      value: (r) => r.timeStamp?.getTime() ?? 0,
      format: (v) => (v ? formatDate(new Date(Number(v)), "MM/dd/yyyy hh:mm:ss tt") : ""),
    },
    {
      key: "Description",
      header: tr("Common_Description"),
      align: "left",
      value: (r) => statusDescription(r.status),
    },
  ];
  const [view, setView] = useState<(WellRow & { uid: string })[]>([]);
  const [alert, setAlert] = useState<string | null>(null);

  const exportGrid = (format: "pdf" | "xlsx") => {
    const body = {
      fileName: "Well Status",
      exportDefaultStyles: format === "pdf",
      columns: [
        { header: tr("Common_Actions"), type: "none" },
        { header: tr("Common_Name") },
        { header: tr("Overview_ProductionType") },
        { header: tr("Overview_GatheringCenter") },
        { header: productionHeader, type: "number" },
        { header: tr("Overview_Status") },
        { header: tr("Overview_TimeStamp"), type: "date" },
        { header: tr("Common_Description") },
      ],
      rows: view.map((r) => [
        null,
        r.displayName,
        r.producingMethod,
        r.gatheringCenter,
        r.oilRate,
        statusDisplay(r.status),
        r.timeStamp ? r.timeStamp.toISOString() : null,
        statusDescription(r.status),
      ]),
    };
    downloadAuthedPost(`/api/export/grid/${format}`, body, `Well Status.${format}`).catch(() =>
      setAlert(format === "pdf" ? "Failed to generate PDF document" : "Failed to generate xlsx document"),
    );
  };

  return (
    <div className="grid h-full grid-cols-[0.3fr_5px_1fr] grid-rows-[auto_5px_1fr] text-foreground" data-testid="well-status">
      {/* Tree */}
      <div className="relative row-span-3 flex min-h-0 flex-col border-t border-border bg-card shadow-sm">
        <AssetTree nodes={tree ?? []} selected={selectedNode} onSelect={setSelectedNode} expanded={expanded} onExpandedChange={setExpanded} busy={busy} />
      </div>
      <div className="row-span-3" />

      {/* Status dashboard */}
      <div className="border-t border-border bg-card px-2.5 pb-[30px] pt-2.5 shadow-sm">
        <div className="mb-[25px] border-b border-border pb-2.5">
          {!shiftView ? (
            <div className="grid grid-cols-5 items-center">
              {TIME_OPTIONS.map((label, i) => (
                <TimeToggle key={label} label={label} checked={timeIndex === i} onClick={() => void switchTime(i)} />
              ))}
              <div className="flex items-center justify-center">
                <TimeToggle label={tr("Common_Custom")} checked={timeIndex === 4} onClick={() => void switchTime(4)} />
                <input
                  type="datetime-local"
                  aria-label={tr("Overview_CustomTime")}
                  className="ds-input h-7 text-xs ml-2.5 mr-px"
                  disabled={timeIndex !== 4}
                  value={toInput(custom)}
                  onChange={(e) => {
                    const d = new Date(e.target.value);
                    if (isNaN(d.getTime())) return;
                    setCustom(d);
                    void switchTime(4, d); // SelectedCustomDateTime's setter runs SwitchSelectedTimeCommandExecuted(4)
                  }}
                />
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap justify-center">
              {shifts.map((s) => (
                <span key={s.name} className="mx-[70px]">
                  <TimeToggle label={s.displayName} checked={selectedShift?.name === s.name} onClick={() => setSelectedShift(s)} />
                </span>
              ))}
            </div>
          )}
        </div>
        <div className={cn("grid items-center", shiftView ? "grid-cols-[0fr_1fr_1fr]" : "grid-cols-3")}>
          <div className={cn("flex cursor-pointer items-center justify-center", shiftView && "invisible")}>
            <VectorIcon name="WellUpIcon" size={48} />
            <span className="ml-[5px] text-[24px] font-semibold text-success" data-testid="wells-up">
              {tr("Overview_NWells", { n: totals.up })}
            </span>
          </div>
          <div className="flex cursor-pointer items-center justify-center">
            <VectorIcon name="WellDownIcon" size={48} />
            <span className="ml-[5px] text-[24px] font-semibold text-danger" data-testid="wells-down">
              {tr("Overview_NWells", { n: totals.down })}
            </span>
            {shiftView && <span className="ml-1 text-[24px] font-semibold text-danger">{tr("Overview_Tripped")}</span>}
          </div>
          <div className="flex flex-col items-center justify-center text-[16px] font-semibold">
            <div className="flex items-center text-muted-foreground">
              <span>{shiftView ? (selectedShift?.displayName ?? "") : "Time"}</span>
              <button className="ml-0.5 opacity-80 hover:opacity-100 hover:drop-shadow" title={tr("Common_Refresh")} onClick={() => setGeneration((g) => g + 1)}>
                <VectorIcon name="ReloadIcon" size={18} />
              </button>
            </div>
            {!shiftView ? (
              <span className="text-foreground">{longTime(start)}</span>
            ) : (
              selectedShift && (
                <span className="flex gap-1">
                  <span className="text-foreground">{longTime(selectedShift.start)}</span>
                  <span className="text-muted-foreground">{tr("Common_To2")}</span>
                  <span className="text-foreground">{longTime(selectedShift.end)}</span>
                </span>
              )
            )}
          </div>
        </div>
      </div>
      <div />

      {/* Wells */}
      <div className="flex min-h-0 flex-col border-t border-border bg-card shadow-sm">
        <DataGrid search
          rows={rows}
          columns={columns}
          rowKey={(r) => r.uid}
          sort={{ key: "OilRate", direction: "desc" }}
          onViewChange={setView}
          className="min-h-0 flex-1 border-0"
          testId="well-status-grid"
        />
        <div className="flex justify-end gap-2.5 border-t border-border p-2.5">
          <ExportButton icon="ExcelFileIcon" title={tr("Overview_ExportWellsStatusAsAnExcel")} onClick={() => exportGrid("xlsx")} />
          <ExportButton icon="PdfFileIcon" title={tr("Overview_ExportWellsStatusAsAPDF")} onClick={() => exportGrid("pdf")} />
        </div>
      </div>
      <AlertDialog message={alert} onClose={() => setAlert(null)} />
    </div>
  );
}

/** TransparentToggleButtonStyle: SlateGray semibold, #333333 bold when checked. */
function TimeToggle({ label, checked, onClick }: { label: string; checked: boolean; onClick: () => void }) {
  return (
    <button
      aria-pressed={checked}
      className={cn("text-center opacity-80 hover:opacity-100 hover:drop-shadow", checked ? "font-bold text-foreground" : "font-semibold text-muted-foreground")}
      onClick={onClick}
    >
      {label}
    </button>
  );
}

function toInput(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
