import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Lock, Maximize2, Minimize2, Pencil, Ruler, Search, Trash2, Undo2, Unlock, X } from "lucide-react";
import { apiGet, apiPost, apiSend, getUsername } from "@/lib/api";
import { cn } from "@ds/utils/cn";
import { AlertDialog, ConfirmDialog } from "@ds/components/dialogs";
import { EnsoDynagraph, EnsoHistorianDynagraph } from "@/enso/charts/EnsoDynagraph";
import { EnsoPlot } from "@/enso/charts/EnsoPlot";
import { EnsoTrend } from "@/enso/charts/EnsoTrend";
import { configEdits } from "@/enso/configEdits";
import { EnsoView, WellScope } from "@/enso/context";
import { controlConfigs } from "@/enso/hooks";
import { useViewMenuItems, type FrameMenuItem } from "@/shell/frameContext";
import type { ViewProps } from "@/shell/viewRegistry";
import { SLICE_NAME_HOURS, canvasSize, filterPlotCollections, type PlotCollection } from "./model";
import {
  HISTORIAN_SLIDE_OPTIONS,
  VIEW_TYPE,
  clampItem,
  copyCollection,
  fitToWindow,
  newChart,
  newCollection,
  parseVisibility,
  slideWindow,
  tileHorizontally,
  tileVertically,
  visibilityString,
  type ChartKind,
  type EditableCollection,
  type EditablePlotItem,
  type Window,
} from "./plotEditing";
import { useTranslation } from "react-i18next";

// The time slices the toolbar offers (PlotCollectionsViewModel.mTimeSliceSelectionPeriodDictionary).
const TIME_SLICE_OPTIONS: [string, string][] = [
  ["Default", "Default"],
  ["1 hour", "OneHour"],
  ["6 hours", "SixHours"],
  ["12 hours", "TwelveHours"],
  ["24 hours", "TwentyFourHours"],
  ["1 week", "OneWeek"],
  ["1 month", "OneMonth"],
  ["3 months", "ThreeMonths"],
  ["6 months", "SixMonths"],
  ["1 year", "OneYear"],
];

const toEditable = (c: PlotCollection): EditableCollection => ({ ...c, items: c.items.map((i) => ({ ...i })), isEditable: c.isEditable !== false, isUnsaved: false, isLocked: true }); // ExtendedLayoutModel.mIsLocked starts true
const localInput = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

type Confirm = { header: string; content: string; ok: string; run: () => void };

/**
 * Enso.UI.ApplicationBase.PlotCollections.PlotCollectionsView: the saved layouts this user may see; open them as
 * tabs, add trends / plots / dynagraphs, move and resize them on the canvas (unless locked), tile or fit them to
 * the window, set their time slice / custom range / historian slide, configure each chart (its gear) and the
 * devices, and save — new collections by anyone, existing ones by their owner or an administrator.
 */
export default function PlotCollectionsView(_: ViewProps) {
  const { t: tr } = useTranslation();
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery<PlotCollection[]>({ queryKey: ["plot-collections"], queryFn: () => apiGet("/api/shell/plot-collections"), staleTime: 30_000 });
  const { data: groups } = useQuery<string[]>({ queryKey: ["plot-collection-groups"], queryFn: () => apiGet("/api/shell/plot-collections/groups"), staleTime: 5 * 60_000 });
  const [search, setSearch] = useState("");
  const [drafts, setDrafts] = useState<EditableCollection[]>([]); // unsaved new collections and edited copies
  const [open, setOpen] = useState<string[]>([]); // guids
  const [active, setActive] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [alert, setAlert] = useState<string | null>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const owner = getUsername();

  // The list: saved collections (their draft when one is being edited) plus new unsaved ones.
  const list = useMemo(() => {
    const saved = (data ?? []).map((c) => drafts.find((d) => d.guid === c.guid) ?? toEditable(c));
    const fresh = drafts.filter((d) => !(data ?? []).some((c) => c.guid === d.guid));
    return [...saved, ...fresh];
  }, [data, drafts]);
  const shown = useMemo(() => filterPlotCollections(list as PlotCollection[], search) as EditableCollection[], [list, search]);
  const openCollections = useMemo(() => open.map((g) => list.find((c) => c.guid === g)).filter((c): c is EditableCollection => !!c), [open, list]);
  const current = openCollections.find((c) => c.guid === active) ?? null;

  const change = (guid: string, fn: (c: EditableCollection) => EditableCollection, markUnsaved = true) =>
    setDrafts((ds) => {
      const base = ds.find((d) => d.guid === guid) ?? list.find((c) => c.guid === guid);
      if (!base) return ds;
      const next = fn(base);
      const updated = markUnsaved && base.isEditable ? { ...next, isUnsaved: true } : next;
      return ds.some((d) => d.guid === guid) ? ds.map((d) => (d.guid === guid ? updated : d)) : [...ds, updated];
    });

  const openOne = (c: EditableCollection) => {
    setOpen((o) => (o.includes(c.guid) ? o : [...o, c.guid]));
    setActive(c.guid);
  };
  const closeTab = (c: EditableCollection) => {
    const doClose = () => {
      setOpen((o) => o.filter((g) => g !== c.guid));
      setActive((a) => (a === c.guid ? (open.filter((g) => g !== c.guid).at(-1) ?? null) : a));
      // ClosePlotCollectionCommandExecuted: an unsaved edit of a saved collection reverts; a new one disappears.
      setDrafts((ds) => ds.filter((d) => d.guid !== c.guid));
      configEdits.discard(c.items.map((i) => i.configName));
    };
    if (c.isUnsaved && !(c.id === 0 && c.items.length === 0)) setConfirm({ header: tr("Common_Close"), content: "You have unsaved changes. Are you sure you wish to close?", ok: "OK", run: doClose });
    else doClose();
  };

  const addCollection = () => {
    const c = newCollection(owner);
    setDrafts((ds) => [...ds, c]);
    openOne(c);
    setEditing(c.guid);
  };

  const save = async (c: EditableCollection) => {
    const names = c.items.map((i) => i.configName);
    const { save: configs } = configEdits.pending((n) => names.includes(n));
    try {
      const res = (await apiPost("/api/shell/plot-collections", {
        id: c.id,
        guid: c.guid,
        name: c.name,
        description: c.description ?? "",
        visibility: c.visibility ?? "Public",
        items: c.items.map((i) => ({ ...i, copyFrom: i.copyFrom })),
        configs,
      })) as { id: number };
      configEdits.discard(names);
      names.forEach((n) => controlConfigs.clear(n));
      // The same collection stays open as it was (still unlocked, if it was), now saved.
      setDrafts((ds) => ds.map((d) => (d.guid === c.guid ? { ...d, id: res.id, isUnsaved: false, items: d.items.map((i) => ({ ...i, copyFrom: undefined })) } : d)));
      await qc.invalidateQueries({ queryKey: ["plot-collections"] });
    } catch (e) {
      setAlert(e instanceof Error ? e.message : "The plot collection could not be saved.");
    }
  };

  const remove = (c: EditableCollection) => {
    const drop = () => {
      setOpen((o) => o.filter((g) => g !== c.guid));
      setActive((a) => (a === c.guid ? null : a));
      setDrafts((ds) => ds.filter((d) => d.guid !== c.guid));
    };
    if (c.id === 0 && c.items.length === 0) return drop();
    setConfirm({
      header: tr("Common_Delete"),
      content: "Are you sure you wish to delete this plot collection?",
      ok: "OK",
      run: async () => {
        try {
          if (c.id !== 0) await apiSend("DELETE", `/api/shell/plot-collections/${c.id}`);
          drop();
          await qc.invalidateQueries({ queryKey: ["plot-collections"] });
        } catch {
          setAlert("Something went wrong. Plot collection could not be deleted.");
        }
      },
    });
  };

  const viewport = () => ({ width: viewportRef.current?.clientWidth ?? 1200, height: viewportRef.current?.clientHeight ?? 700 });

  const menu = useMemo<FrameMenuItem[]>(
    () => [
      { icon: "AddIcon", toolTip: "Add new plot collection", onClick: addCollection },
      { icon: "SaveIcon", toolTip: "Save current plot collection", onClick: () => current && void save(current), disabled: !current?.isUnsaved },
      { icon: "SaveAllIcon", toolTip: "Save all plot collections", onClick: () => openCollections.filter((c) => c.isUnsaved).forEach((c) => void save(c)) },
      { icon: "RowsIcon", toolTip: "Tile Horizontally", onClick: () => current && change(current.guid, (c) => ({ ...c, items: tileHorizontally(c.items, viewport()) })), disabled: !current || current.isLocked },
      { icon: "ColumnsIcon", toolTip: "Tile Vertically", onClick: () => current && change(current.guid, (c) => ({ ...c, items: tileVertically(c.items, viewport()) })), disabled: !current || current.isLocked },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [current, openCollections],
  );
  useViewMenuItems(menu);

  return (
    <div className="grid h-full min-h-0 grid-cols-[300px_1fr] bg-card text-[12px] text-foreground" style={{ colorScheme: "light" }} data-testid="plot-collections">
      <div className="flex min-h-0 flex-col border-r border-border">
        <input aria-label={tr("ShellTools_Search")} placeholder={tr("Common_Search")} className="ds-input h-7 text-xs m-2" value={search} onChange={(e) => setSearch(e.target.value)} />
        <div className="min-h-0 flex-1 overflow-auto" data-testid="plot-collections-list">
          {isLoading && <div className="p-3 text-muted-foreground">{tr("Loading")}</div>}
          {error && <div className="p-3 text-danger">{tr("ShellTools_CouldNotLoadPlotCollections")}</div>}
          {!isLoading && !error && shown.length === 0 && <div className="p-3 text-muted-foreground">{tr("ShellTools_NoPlotCollections")}</div>}
          {shown.map((c) =>
            editing === c.guid ? (
              <EditForm
                key={c.guid}
                collection={c}
                groups={groups ?? []}
                onDone={(patch) => {
                  change(c.guid, (x) => ({ ...x, ...patch }));
                  setEditing(null);
                }}
              />
            ) : (
              <div key={c.guid} className={cn("group flex border-b border-border hover:bg-muted", active === c.guid && "bg-primary/10")}>
                <button className="min-w-0 flex-1 px-3 py-2 text-left" onClick={() => openOne(c)} onDoubleClick={() => openOne(c)}>
                  <div className="font-semibold" title={c.name}>
                    {c.name}
                    {c.isUnsaved && " *"}
                  </div>
                  <div className="grid grid-cols-[auto_1fr] gap-x-2 text-[11px] text-muted-foreground">
                    <span className="font-semibold">{tr("ShellTools_Description")}</span>
                    <span className="truncate">{c.description}</span>
                    <span className="font-semibold">{tr("ShellTools_Owner")}</span>
                    <span className="truncate">{c.owner}</span>
                    <span className="font-semibold">{tr("ShellTools_Visibility")}</span>
                    <span className="truncate">{c.visibility}</span>
                  </div>
                </button>
                {c.isEditable && (
                  <div className="flex flex-col gap-1 p-1">
                    <button title={tr("Common_Edit")} aria-label={`Edit ${c.name}`} className="rounded p-1 hover:bg-card" onClick={() => setEditing(c.guid)}>
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button title={tr("Common_Delete")} aria-label={`Delete ${c.name}`} className="rounded p-1 text-danger hover:bg-card" onClick={() => remove(c)}>
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            ),
          )}
        </div>
      </div>
      <div className="flex min-h-0 min-w-0 flex-col">
        <div role="tablist" className="flex shrink-0 border-b border-border">
          {openCollections.map((c) => (
            <div key={c.guid} className={cn("flex items-center gap-2 border-b-2 px-3 py-2", active === c.guid ? "border-primary font-semibold" : "border-transparent text-muted-foreground")}>
              <button role="tab" aria-selected={active === c.guid} onClick={() => setActive(c.guid)}>
                {c.name}
                {c.isUnsaved && " *"}
              </button>
              <button title={tr("Common_Close")} aria-label={`Close ${c.name}`} onClick={() => closeTab(c)}>
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
        {current && (
          <Toolbar
            collection={current}
            onChange={(fn, markUnsaved) => change(current.guid, fn, markUnsaved)}
            onCopy={() => {
              const copy = copyCollection(current, owner);
              setDrafts((ds) => [...ds, copy]);
              openOne(copy);
              setEditing(copy.guid);
            }}
            viewport={viewport}
            setAlert={setAlert}
          />
        )}
        <div ref={viewportRef} className="relative min-h-0 flex-1 overflow-auto bg-muted" data-testid="plot-collection-canvas">
          {current ? (
            <Canvas
              collection={current}
              onChange={(fn, markUnsaved) => change(current.guid, fn, markUnsaved)}
              confirmDelete={(run) => setConfirm({ header: tr("ShellTools_Confirm"), content: "Are you sure you want to delete?", ok: "Yes", run })}
            />
          ) : (
            <div className="p-6 text-muted-foreground">{tr("ShellTools_OpenAPlotCollectionFromThe")}</div>
          )}
        </div>
      </div>
      <ConfirmDialog
        open={!!confirm}
        header={confirm?.header ?? ""}
        content={confirm?.content ?? ""}
        okText={confirm?.ok}
        onConfirm={() => {
          const run = confirm?.run;
          setConfirm(null);
          run?.();
        }}
        onCancel={() => setConfirm(null)}
      />
      <AlertDialog message={alert} onClose={() => setAlert(null)} />
    </div>
  );
}

/** The list item's edit mode: name, description, visibility and — when public — the user groups that may see it. */
function EditForm({ collection, groups, onDone }: { collection: EditableCollection; groups: string[]; onDone: (patch: Partial<EditableCollection>) => void }) {
  const { t: tr } = useTranslation();
  const initial = parseVisibility(collection.visibility ?? "Public");
  const [name, setName] = useState(collection.name);
  const [description, setDescription] = useState(collection.description ?? "");
  const [mode, setMode] = useState(initial.mode);
  const [selected, setSelected] = useState<string[]>(initial.groups);
  const done = () => onDone({ name: name.trim() || collection.name, description, visibility: visibilityString(mode, selected) });
  return (
    <div className="border-b border-border bg-primary/10 p-2" data-testid="plot-collection-edit">
      <div className="grid grid-cols-[auto_1fr] items-center gap-1">
        <label htmlFor="pc-name">{tr("Common_Name")}</label>
        <input id="pc-name" className="ds-input h-7 text-xs" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && done()} />
        <label htmlFor="pc-description">{tr("Common_Description")}</label>
        <input id="pc-description" className="ds-input h-7 text-xs" value={description} onChange={(e) => setDescription(e.target.value)} />
        <label htmlFor="pc-visibility">{tr("Common_Visibility")}</label>
        <select id="pc-visibility" className="ds-input h-7 text-xs" value={mode} onChange={(e) => setMode(e.target.value as "Private" | "Public")}>
          <option>{tr("ShellTools_Private")}</option>
          <option>{tr("ShellTools_Public")}</option>
        </select>
      </div>
      {mode === "Public" && groups.length > 0 && <div className="mt-1 font-semibold text-muted-foreground">{tr("ShellTools_VisibleForGroups")}</div>}
      {mode === "Public" && groups.length > 0 && (
        <div className="mt-1 max-h-[120px] overflow-auto border border-border bg-card p-1">
          {groups.map((g) => (
            <label key={g} className="flex items-center gap-1">
              <input type="checkbox" className="accent-primary" checked={selected.includes(g)} onChange={(e) => setSelected((s) => (e.target.checked ? [...s, g] : s.filter((x) => x !== g)))} /> {g}
            </label>
          ))}
        </div>
      )}
      <div className="mt-1 flex justify-end">
        <button title={tr("NewPassword_Save")} aria-label={tr("ShellTools_SaveCollectionDetails")} className="rounded p-1 text-success hover:bg-card" onClick={done}>
          <Check className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

function Toolbar({
  collection: c,
  onChange,
  onCopy,
  viewport,
  setAlert,
}: {
  collection: EditableCollection;
  onChange: (fn: (c: EditableCollection) => EditableCollection, markUnsaved?: boolean) => void;
  onCopy: () => void;
  viewport: () => { width: number; height: number };
  setAlert: (m: string) => void;
}) {
  const { t: tr } = useTranslation();
  const [slice, setSlice] = useState("Default");
  const [from, setFrom] = useState(() => localInput(new Date(Date.now() - 24 * 3600000)));
  const [to, setTo] = useState(() => localInput(new Date()));
  const [slide, setSlide] = useState(480);
  const [fixedSize, setFixedSize] = useState(false);
  const [sizeModel, setSizeModel] = useState<string>("");
  const [fitted, setFitted] = useState<{ mode: string; items: EditablePlotItem[] } | null>(null);
  const [devicesOpen, setDevicesOpen] = useState(false);
  const btn = "flex items-center gap-1 border border-border bg-card px-2 py-1 hover:bg-accent disabled:opacity-40";

  const add = (kind: ChartKind) =>
    onChange((x) => {
      // GetNewWidth / GetNewHeight: the chosen chart's size while "fixed new size" is on, else 500 × 300.
      const sizeFrom = fixedSize ? x.items.find((i) => i.guid === sizeModel) : null;
      return { ...x, items: [...x.items, newChart(kind, sizeFrom ? { width: sizeFrom.width, height: sizeFrom.height } : null)] };
    });
  const fit = (mode: "both" | "horizontal" | "vertical") =>
    onChange((x) => {
      // Fit To Window is a toggle: a second press puts the charts back (UndoFitToWindow).
      if (fitted && fitted.mode === mode) {
        setFitted(null);
        return { ...x, items: fitted.items };
      }
      setFitted({ mode, items: x.items });
      return { ...x, items: fitToWindow(x.items, viewport(), mode) };
    });
  // The historian slider: the window every trend / plot shows (not saved, as in WPF for a locked collection).
  const slideAll = (op: "forward" | "backward" | "toEnd" | "toStart" | "reset") =>
    onChange(
      (x) => ({
        ...x,
        items: x.items.map((i) => {
          const base: Window = i.loadCustomHistorian ? { from: new Date(i.customStart), to: new Date(i.customEnd) } : { from: new Date(Date.now() - (SLICE_NAME_HOURS[i.timeSlice] || 24) * 3600000), to: new Date() };
          const currentWindow = i.slideFrom && i.slideTo ? { from: new Date(i.slideFrom), to: new Date(i.slideTo) } : base;
          if (op === "reset") return { ...i, slideFrom: undefined, slideTo: undefined };
          const w = slideWindow(currentWindow, base, slide, op);
          return { ...i, slideFrom: w.from.toISOString(), slideTo: w.to.toISOString() };
        }),
      }),
      !c.isLocked,
    );

  return (
    <div className="flex shrink-0 flex-wrap items-center gap-1 border-b border-border bg-card px-2 py-1" data-testid="plot-collection-toolbar">
      <span className="text-muted-foreground">{tr("ShellTools_SelectAChartType")}</span>
      <button className={btn} title={tr("ShellTools_TrendXVsTime")} disabled={c.isLocked} onClick={() => add("trend")}>
        {tr("Common_Trend")}
      </button>
      <button className={btn} title={tr("ShellTools_PlotXVsY")} disabled={c.isLocked} onClick={() => add("plot")}>
        {tr("ShellTools_Plot")}
      </button>
      <span className="mx-1 h-5 border-l border-border" />
      {/* Lock and the fit buttons: only on collections the user may edit (others stay locked). */}
      {c.isEditable && (
        <>
          <button className={btn} title={tr("ShellTools_Lock")} aria-pressed={c.isLocked} onClick={() => onChange((x) => ({ ...x, isLocked: !x.isLocked }), false)}>
            {c.isLocked ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
          </button>
          <button className={btn} title={tr("ShellTools_FitToWindow")} onClick={() => fit("both")}>
            <Maximize2 className="h-4 w-4" />
          </button>
          <button className={btn} title={tr("ShellTools_HorizontalFitToWindow")} onClick={() => fit("horizontal")}>
            ↔
          </button>
          <button className={btn} title={tr("ShellTools_VerticalFitToWindow")} onClick={() => fit("vertical")}>
            ↕
          </button>
        </>
      )}
      <button className={btn} title={tr("ShellTools_CopyLayoutToNewPlotCollection")} disabled={c.isUnsaved} onClick={onCopy}>
        <Copy className="h-4 w-4" />
      </button>
      <button className={btn} title={tr("ShellTools_ConfigureDevices")} disabled={!c.isEditable} onClick={() => setDevicesOpen(true)}>
        <Search className="h-4 w-4" />
      </button>
      <button className={btn} title={tr("ShellTools_ResetAxes")} onClick={() => onChange((x) => ({ ...x, items: x.items.map((i) => ({ ...i, resetKey: (i.resetKey ?? 0) + 1 })) }), false)}>
        <Undo2 className="h-4 w-4" />
      </button>
      <span className="mx-1 h-5 border-l border-border" />
      <span className="text-muted-foreground">{tr("ShellTools_SelectTimeSlice")}</span>
      <select
        aria-label={tr("Common_TimeSlice2")}
        className="ds-input h-7 text-xs"
        value={slice}
        onChange={(e) => {
          setSlice(e.target.value);
          // ChangeTimeSliceSelectionCommandExecuted: every chart takes the slice.
          onChange((x) => ({ ...x, items: x.items.map((i) => ({ ...i, timeSlice: e.target.value, loadCustomHistorian: false, slideFrom: undefined, slideTo: undefined })) }), c.isEditable);
        }}
      >
        {TIME_SLICE_OPTIONS.map(([label, value]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      <input type="datetime-local" aria-label={tr("Common_From")} className="ds-input h-7 text-xs" value={from} onChange={(e) => setFrom(e.target.value)} />
      <input type="datetime-local" aria-label={tr("Common_To")} className="ds-input h-7 text-xs" value={to} onChange={(e) => setTo(e.target.value)} />
      <button
        className={btn}
        onClick={() => {
          const f = new Date(from);
          const t = new Date(to);
          if (!(f < t)) return setAlert("Invalid time range selection: Start time cannot be less than or equal to end time.");
          onChange((x) => ({ ...x, items: x.items.map((i) => ({ ...i, loadCustomHistorian: true, customStart: f.toISOString(), customEnd: t.toISOString(), slideFrom: undefined, slideTo: undefined })) }), c.isEditable);
        }}
      >
        {tr("ShellTools_Go")}
      </button>
      <select aria-label={tr("ShellTools_SlidePeriod")} className="ds-input h-7 text-xs" value={slide} onChange={(e) => setSlide(Number(e.target.value))}>
        {HISTORIAN_SLIDE_OPTIONS.map(([label, minutes]) => (
          <option key={minutes} value={minutes}>
            {label}
          </option>
        ))}
      </select>
      <button className={btn} title={tr("ShellTools_SlideBackwardToStart")} disabled={!c.isEditable} onClick={() => slideAll("toStart")}>
        ⏮
      </button>
      <button className={btn} title={tr("ShellTools_SlideBackward")} disabled={!c.isEditable} onClick={() => slideAll("backward")}>
        ◀
      </button>
      <button className={btn} title={tr("ShellTools_SlideForward")} disabled={!c.isEditable} onClick={() => slideAll("forward")}>
        ▶
      </button>
      <button className={btn} title={tr("ShellTools_SlideForwardToEnd")} disabled={!c.isEditable} onClick={() => slideAll("toEnd")}>
        ⏭
      </button>
      <button className={btn} title={tr("ShellTools_ResetHistorianSettings")} disabled={!c.isEditable} onClick={() => slideAll("reset")}>
        ↺
      </button>
      <span className="mx-1 h-5 border-l border-border" />
      <span className="text-muted-foreground">{tr("ShellTools_SetFixedSize")}</span>
      <select aria-label={tr("ShellTools_SetFixedSize")} className="ds-input h-7 w-[110px] text-xs" value={sizeModel} disabled={c.isLocked} onChange={(e) => setSizeModel(e.target.value)}>
        <option value="" />
        {c.items.map((i) => (
          <option key={i.guid} value={i.guid}>
            {i.title}
          </option>
        ))}
      </select>
      <button className={btn} title={tr("ShellTools_EnableDisableFixedNewSize")} aria-pressed={fixedSize} onClick={() => setFixedSize((f) => !f)}>
        <Ruler className={cn("h-4 w-4", fixedSize && "text-primary")} />
      </button>
      {devicesOpen && <ConfigureDevices collection={c} onClose={() => setDevicesOpen(false)} onApply={(patch) => onChange((x) => ({ ...x, items: x.items.map((i) => ({ ...i, ...(patch[i.guid] ?? {}) })) }))} />}
    </div>
  );
}

/** The "Configuration Utility" overlay: per chart, a new device (its tags move to that device) and / or a new title. */
function ConfigureDevices({ collection, onClose, onApply }: { collection: EditableCollection; onClose: () => void; onApply: (patch: Record<string, Partial<EditablePlotItem>>) => void }) {
  const { t: tr } = useTranslation();
  const [rows, setRows] = useState<Record<string, { device: string; title: string }>>({});
  const { data: devices } = useQuery<{ name: string }[]>({ queryKey: ["assets"], queryFn: () => apiGet("/api/assets"), staleTime: 5 * 60_000 });
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-scrim/20" onClick={onClose}>
      <div role="dialog" aria-label={tr("ShellTools_ConfigurationUtility")} className="w-[620px] bg-card p-3 text-[12px] shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-2 text-center font-semibold">{tr("ShellTools_ConfigurationUtility")}</div>
        <datalist id="plot-devices">
          {(devices ?? []).map((d) => (
            <option key={d.name} value={d.name} />
          ))}
        </datalist>
        <div className="grid max-h-[360px] grid-cols-[1fr_1fr_1fr] gap-1 overflow-auto">
          <span className="font-semibold">{tr("ShellTools_CurrentChartName")}</span>
          <span className="font-semibold">{tr("ShellTools_NewChartName")}</span>
          <span className="font-semibold">{tr("ShellTools_DeviceName")}</span>
          {collection.items.map((i) => (
            <div key={i.guid} className="contents">
              <span className="truncate">{i.title}</span>
              <input aria-label={tr("ShellTools_NewTitleFor", { title: i.title })} className="ds-input h-7 text-xs" value={rows[i.guid]?.title ?? ""} onChange={(e) => setRows((r) => ({ ...r, [i.guid]: { device: r[i.guid]?.device ?? "", title: e.target.value } }))} />
              <input list="plot-devices" aria-label={tr("ShellTools_DeviceFor", { title: i.title })} placeholder={tr("ShellTools_EnterNameToSearch")} className="ds-input h-7 text-xs" value={rows[i.guid]?.device ?? ""} onChange={(e) => setRows((r) => ({ ...r, [i.guid]: { device: e.target.value, title: r[i.guid]?.title ?? "" } }))} />
            </div>
          ))}
        </div>
        <div className="mt-2 flex justify-end gap-2">
          <button className="border border-border px-3 py-1" onClick={onClose}>
            {tr("Common_Close")}
          </button>
          <button
            className="w-[100px] border border-border px-3 py-1"
            onClick={() => {
              const patch: Record<string, Partial<EditablePlotItem>> = {};
              for (const [guid, r] of Object.entries(rows)) {
                const p: Partial<EditablePlotItem> = {};
                if (r.device.trim()) p.deviceName = r.device.trim();
                if (r.title.trim()) p.title = r.title.trim();
                if (Object.keys(p).length) patch[guid] = p;
              }
              onApply(patch);
              onClose();
            }}
          >
            {tr("Common_Apply")}
          </button>
        </div>
      </div>
    </div>
  );
}

function Canvas({
  collection,
  onChange,
  confirmDelete,
}: {
  collection: EditableCollection;
  onChange: (fn: (c: EditableCollection) => EditableCollection, markUnsaved?: boolean) => void;
  confirmDelete: (run: () => void) => void;
}) {
  const size = canvasSize(collection.items);
  const setItem = (guid: string, fn: (i: EditablePlotItem) => EditablePlotItem, markUnsaved = true) => onChange((c) => ({ ...c, items: c.items.map((i) => (i.guid === guid ? fn(i) : i)) }), markUnsaved);
  return (
    <div className="relative" style={{ width: size.width, height: size.height, minWidth: "100%", minHeight: "100%" }}>
      <EnsoView type={VIEW_TYPE}>
        {collection.items.map((item) => (
          <ChartFrame
            key={item.guid}
            item={item}
            locked={collection.isLocked}
            onMove={(fn) => setItem(item.guid, (i) => clampItem(fn(i)))}
            onToggleMaximize={() => setItem(item.guid, (i) => ({ ...i, isMaximized: !i.isMaximized }), false)}
            onDelete={() => confirmDelete(() => onChange((c) => ({ ...c, items: c.items.filter((i) => i.guid !== item.guid) })))}
          />
        ))}
      </EnsoView>
    </div>
  );
}

/** PlotCollectionChildControl: header (title, maximize / restore, delete), MoveThumb and resizer unless locked. */
function ChartFrame({
  item,
  locked,
  onMove,
  onToggleMaximize,
  onDelete,
}: {
  item: EditablePlotItem;
  locked: boolean;
  onMove: (fn: (i: EditablePlotItem) => EditablePlotItem) => void;
  onToggleMaximize: () => void;
  onDelete: () => void;
}) {
  const { t: tr } = useTranslation();
  const drag = (kind: "move" | "resize") => (e: React.PointerEvent) => {
    if (locked || item.isMaximized) return;
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const start = { ...item };
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);
    const onPointerMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      onMove(() => (kind === "move" ? { ...start, left: start.left + dx, top: start.top + dy } : { ...start, width: start.width + dx, height: start.height + dy }));
    };
    const onUp = () => {
      target.removeEventListener("pointermove", onPointerMove);
      target.removeEventListener("pointerup", onUp);
    };
    target.addEventListener("pointermove", onPointerMove);
    target.addEventListener("pointerup", onUp);
  };
  return (
    <div
      className="absolute flex flex-col overflow-hidden border border-border bg-card shadow"
      style={item.isMaximized ? { inset: 0, zIndex: 5 } : { left: item.left, top: item.top, width: item.width, height: item.height }}
      data-plot-item={item.guid}
    >
      <div className={cn("flex shrink-0 items-center border-b border-border px-2 py-1", !locked && !item.isMaximized && "cursor-move")} onPointerDown={drag("move")} data-testid={`plot-item-header-${item.guid}`}>
        <span className="min-w-0 flex-1 truncate text-center text-[11px] font-semibold">{item.title}</span>
        <button title={item.isMaximized ? "Restore" : "Maximize"} aria-label={item.isMaximized ? "Restore" : "Maximize"} className="ml-1" onPointerDown={(e) => e.stopPropagation()} onClick={onToggleMaximize}>
          {item.isMaximized ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
        </button>
        {!locked && (
          <button title={tr("Common_Delete")} aria-label={`Delete ${item.title}`} className="ml-1 text-danger" onPointerDown={(e) => e.stopPropagation()} onClick={onDelete}>
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      {/* IsConfigurableAtRuntime = !IsLocked: no gear on a locked collection's charts. */}
      <div className={cn("min-h-0 flex-1", locked && "[&_button[title='Configure']]:!hidden")}>
        <WellScope well={item.deviceName || null}>
          <Chart item={item} />
        </WellScope>
      </div>
      {!locked && !item.isMaximized && <div className="absolute bottom-0 right-0 h-3 w-3 cursor-nwse-resize bg-[linear-gradient(135deg,transparent_50%,#ACACAC_50%)]" onPointerDown={drag("resize")} data-testid={`plot-item-resize-${item.guid}`} />}
    </div>
  );
}

function Chart({ item }: { item: EditablePlotItem }) {
  const { t: tr } = useTranslation();
  const name = item.configName.slice(VIEW_TYPE.length + 1);
  // Copy Layout: until saved, a copied chart shows the original's configuration.
  useEffect(() => {
    if (!item.copyFrom || configEdits.get(item.configName) !== undefined) return;
    let cancelled = false;
    controlConfigs.load(`${VIEW_TYPE}._${item.copyFrom.replace(/-/g, "_")}`).then((source) => {
      if (!cancelled && source) configEdits.set(item.configName, { ...source, id: 0 } as never);
    });
    return () => {
      cancelled = true;
    };
  }, [item.copyFrom, item.configName]);
  const window = item.slideFrom && item.slideTo ? { from: new Date(item.slideFrom), to: new Date(item.slideTo) } : item.loadCustomHistorian ? { from: new Date(item.customStart), to: new Date(item.customEnd) } : undefined;
  const slice = window ? -1 : (SLICE_NAME_HOURS[item.timeSlice] ?? 0);
  switch (item.kind) {
    case "trend":
      return <EnsoTrend key={item.resetKey ?? 0} name={name} standalone timeSlice={slice} customRange={window} />;
    case "plot":
      return <EnsoPlot key={item.resetKey ?? 0} name={name} standalone timeSlice={slice} customRange={window} />;
    case "dynagraph":
      return <EnsoDynagraph key={item.resetKey ?? 0} name={name} height="100%" />;
    case "historianDynagraph":
      return <EnsoHistorianDynagraph key={item.resetKey ?? 0} name={name} />;
    default:
      return <div className="flex h-full items-center justify-center text-muted-foreground">{tr("ShellTools_ThisChartTypeIsNotAvailable")}</div>;
  }
}
