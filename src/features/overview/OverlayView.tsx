import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Activity,
  BellRing,
  ChartSpline,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Gauge,
  Info,
  LayoutDashboard,
  Map as MapIcon,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  PanelTop,
  Power,
  Search,
  Table2,
  X,
  type LucideIcon,
} from "lucide-react";
import { Segmented } from "@ds/components/display";
import { CollapseX, Presence, SlideSwap } from "@ds/components/motion";
import { Tooltip } from "@ds/components/tooltip";
import { ResizablePanel } from "@ds/components/resizable";
import { EnsoView, WellScope, useEnsoShellActions } from "@/enso/context";
import { EnsoLabel } from "@/enso/EnsoLabel";
import { EnsoArrayPlot } from "@/enso/charts/EnsoArrayPlot";
import { EnsoDynagraph } from "@/enso/charts/EnsoDynagraph";
import { EnsoHistorianPolarChart } from "@/enso/charts/EnsoHistorianPolarChart";
import { useMapping, useMappings, useModuleAvailable, usePermissions } from "@/enso/hooks";
import type { Asset } from "@/enso/types";
import { cn } from "@ds/utils/cn";
import { selection, useSelectedAssets } from "@/shell/selection";
import { useShellNavigation } from "@/shell/navigation";
import { MODULES } from "@/shell/modules";
import type { ViewProps } from "@/shell/viewRegistry";
import { AssetTypes, useWells, wellListEntry } from "../common/assets";
import { OVERVIEW_VARS, OVERVIEW_VARS_GUID } from "./overviewVariables";
import { SummaryOverlay } from "./SummaryOverlay";
import { overviewMap } from "./overviewState";
import { overviewDashboards, type DashboardKind } from "./dashboards";
import "./dashboards/MainDashboard";
import "./dashboards/KocDashboard";
import "./dashboards/ExecutiveDashboard";
import "./dashboards/ValiantDashboard";
import { useTranslation } from "react-i18next";

const VIEW = "Enso.Sole.Lift.Overview.UI.OverlayView";
const ROLE_MAIN = `${OVERVIEW_VARS_GUID}.LiftOverview.ViewMainDashboard`;
const ROLE_EXECUTIVE = `${OVERVIEW_VARS_GUID}.LiftOverview.ViewExecutiveDashboard`;
/** Left-to-right position of each dashboard, for the slide direction when switching between them. */
const DASH_ORDER: Record<DashboardKind, number> = { main: 0, koc: 0, valiant: 0, executive: 1 };

/**
 * Enso.Sole.Lift.Overview.UI.OverlayView — drawn over the GIS map: legend, dashboard button + well search,
 * the summary panel (left), the selected well's ESP / SRP / natural-flow details (right), and the
 * dashboards ("Loaded Dashboard Option": 0 main/executive, 1 map, 2 KOC grid, 3 Valiant).
 */
export default function OverlayView(_: ViewProps) {
  const { t } = useTranslation();
  const monitoring = useModuleAvailable(MODULES.ESP_MONITORING);
  const optimization = useModuleAvailable(MODULES.ESP_OPTIMIZATION);
  const { data: perms } = usePermissions([ROLE_MAIN, ROLE_EXECUTIVE]);
  const mainPermitted = !!perms?.[ROLE_MAIN];
  const executivePermitted = !!perms?.[ROLE_EXECUTIVE];
  const { data: overviewMappings } = useMappings(OVERVIEW_VARS_GUID);
  const option = Number(useMapping(OVERVIEW_VARS_GUID, OVERVIEW_VARS.LoadedDashboardOption)?.defaultValue ?? 0);
  const hideCalc1 = useMapping(OVERVIEW_VARS_GUID, OVERVIEW_VARS.HideRatesCalculation1)?.defaultValue === "1";

  // ---- dashboards (LoadDashboardPermissions / LoadDashboardViewCommandExecuted / LoadMapViewCommandExecuted) ----
  const [dashboard, setDashboard] = useState<DashboardKind | null>(null);
  const [showMapDetails, setShowMapDetails] = useState(true);
  const [initialised, setInitialised] = useState(false);
  const loadDashboard = () => {
    if (mainPermitted && executivePermitted) {
      if (option === 0) setDashboard("main");
      else if (option === 1) setDashboard("executive");
      else if (option === 2) setDashboard("koc");
      else if (option === 3) {
        setDashboard("valiant");
        setShowMapDetails(false);
        return;
      }
      setShowMapDetails(true);
    } else if (mainPermitted) setDashboard(option === 2 ? "koc" : "main");
    else if (executivePermitted) setDashboard("executive");
  };
  useEffect(() => {
    // InitializeMappings (the Loaded Dashboard Option) runs before LoadDashboardPermissions.
    if (initialised || !perms || !overviewMappings) return;
    setInitialised(true);
    // The constructor runs LoadDashboardPermissions (main view if permitted) then LoadDashboardViewCommandExecuted.
    if (mainPermitted) setDashboard("main");
    else if (executivePermitted) setDashboard("executive");
    loadDashboard();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [perms, option, overviewMappings]);
  const loadMap = () => {
    setDashboard(null);
    setShowMapDetails(true);
  };
  useEffect(() => overviewMap.onRequest(loadMap), []);

  // ---- selected well (LoadSelectedWellNameFromDataCenter) ----
  const { wells } = useWells();
  const selectedAssets = useSelectedAssets();
  const selectedWell = useMemo(() => {
    for (const name of selectedAssets) {
      const w = wells.find((x) => x.name === name);
      if (w) return w;
    }
    return null;
  }, [selectedAssets, wells]);
  const [detailsExpanded, setDetailsExpanded] = useState(true);
  const [summaryExpanded, setSummaryExpanded] = useState(true);
  useEffect(() => {
    if (selectedWell) setDetailsExpanded(true);
  }, [selectedWell?.name]); // eslint-disable-line react-hooks/exhaustive-deps

  const Dash = dashboard ? overviewDashboards[dashboard] : undefined;
  // The executive dashboard sits to the right of main / Valiant: its arrows slide between them like a drawer.
  const slide = useRef<{ kind: DashboardKind | null; dir: number }>({ kind: dashboard, dir: 0 });
  if (slide.current.kind !== dashboard) {
    const prev = slide.current.kind;
    slide.current = { kind: dashboard, dir: prev && dashboard ? Math.sign(DASH_ORDER[dashboard] - DASH_ORDER[prev]) : 0 };
  }

  return (
    <EnsoView type={VIEW}>
      <div className="pointer-events-none absolute inset-0 text-[12px] [&>*]:pointer-events-auto" data-testid="overlay-view">
        {/* Legend */}
        <div className="absolute bottom-2 left-2 flex items-center gap-3 rounded-full border border-border/70 bg-overlay px-3 py-1 text-[11px] shadow-md backdrop-blur-md">
          <span className="text-muted-foreground">{t("Overview_Legend")}</span>
          <LegendDot className="text-status-down" label={t("Overview_PumpFunctionallyDown")} />
          <LegendDot className="text-status-comm" label={t("Overview_CommunicationDown")} />
          <LegendDot className="text-status-up" label={t("Overview_PumpUp")} />
          <LegendDot className="text-status-failed" label={t("Overview_PumpFailed")} />
        </div>

        {showMapDetails && (
          <div className="absolute left-[60px] top-3 flex items-center gap-2">
            {(mainPermitted || executivePermitted) && <MapCornerButton title={t("Overview_ShowDashboardView")} icon={LayoutDashboard} onClick={loadDashboard} />}
            <WellSearch wells={wells} selectedWell={selectedWell} />
          </div>
        )}

        {/* Summaries (left): the toggle rides on the panel's top edge; the panel slides its width open / closed. */}
        {monitoring && optimization && (
          <div className="!pointer-events-none absolute bottom-12 left-2 top-[64px] flex items-end">
            <div className="pointer-events-auto flex items-start">
              <CollapseX open={summaryExpanded}>
                {/* Drag the panel's right edge to widen it (WPF: fixed 350 px). */}
                <ResizablePanel storageKey="lift-overview-summary-width" defaultWidth={350} minWidth={320} maxWidth={720} maxViewportFraction={0.4} edge="right" label={t("Overview_DragToResizePanel")}>
                  <div className="max-h-[calc(100dvh-3.5rem-112px)] overflow-y-auto overflow-x-hidden rounded-xl">
                    <SummaryOverlay />
                  </div>
                </ResizablePanel>
              </CollapseX>
              <ExpanderToggle side="left" expanded={summaryExpanded} onToggle={() => setSummaryExpanded((e) => !e)} expandedTip={t("Overview_ClickToHideOverview")} collapsedTip={t("Overview_ClickToShowOverview")} />
            </div>
          </div>
        )}

        {/* Selected well (right): slides in when a well is selected; same expander pattern as the summary. */}
        <Presence show={!!selectedWell} from="right" className="!pointer-events-none absolute bottom-12 right-2 top-[64px] flex items-end">
          {selectedWell && (
            <WellScope well={selectedWell.name}>
              <div className="pointer-events-auto flex items-start">
                <ExpanderToggle side="right" expanded={detailsExpanded} onToggle={() => setDetailsExpanded((e) => !e)} expandedTip={t("Overview_ClickToHideWellDetails")} collapsedTip={t("Overview_ClickToShowWellDetails")} />
                <CollapseX open={detailsExpanded}>
                  {/* Drag the panel's left edge to widen it (WPF: fixed 456 px). */}
                  <ResizablePanel storageKey="lift-overview-well-details-width" defaultWidth={456} minWidth={400} maxWidth={960} maxViewportFraction={0.55} edge="left" label={t("Overview_DragToResizePanel")}>
                    <div className="ds-panel max-h-[calc(100dvh-3.5rem-112px)] overflow-auto rounded-xl" data-testid="well-details-panel">
                      {selectedWell.assetTypeId === AssetTypes.ESP_WELL && monitoring && (
                        <EspPanel well={selectedWell} optimization={optimization} hideCalc1={hideCalc1} />
                      )}
                      {selectedWell.assetTypeId === AssetTypes.SRP_WELL && <SrpPanel well={selectedWell} optimization={optimization} />}
                      {selectedWell.assetTypeId === AssetTypes.NATURAL_FLOW_WELL && <NaturalFlowPanel well={selectedWell} />}
                    </div>
                  </ResizablePanel>
                </CollapseX>
              </div>
            </WellScope>
          )}
        </Presence>

        {/* Dashboards cover the map */}
        {dashboard && Dash && (
          <div className={cn("absolute inset-0 overflow-hidden", dashboard === "valiant" ? "bg-transparent" : "bg-background")}>
            <div className="absolute left-3 top-3 z-10">
              <MapCornerButton title={t("Overview_ShowMapView")} icon={MapIcon} onClick={loadMap} />
            </div>
            <SlideSwap id={dashboard} dir={slide.current.dir} className={cn("absolute inset-0", dashboard === "main" ? "m-[8px_8px_12px_8px]" : "m-[8px_12px_12px_12px]")}>
              <Dash onShowMap={loadMap} />
            </SlideSwap>
            {dashboard === "main" && executivePermitted && (
              <button title={t("Overview_ShowExecutiveDashboard")} className="absolute right-0 top-1/2 flex h-[100px] w-5 -translate-y-1/2 items-center justify-center rounded-l-lg border border-r-0 border-border bg-card text-muted-foreground shadow-md hover:text-primary" onClick={() => setDashboard("executive")}>
                <ChevronRight className="h-4 w-4" />
              </button>
            )}
            {(dashboard === "executive" || dashboard === "valiant") && mainPermitted && (
              <button
                title={t("Overview_ShowMainDashboard")}
                className="absolute left-0 top-1/2 flex h-[100px] w-5 -translate-y-1/2 items-center justify-center rounded-r-lg border border-l-0 border-border bg-card text-muted-foreground shadow-md hover:text-primary"
                onClick={() => setDashboard(option === 3 ? "valiant" : "main")}
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
            )}
          </div>
        )}
      </div>
    </EnsoView>
  );
}

/** The tab beside each RadExpander that hides / shows its panel: a panel icon showing what a click does. */
function ExpanderToggle({ side, expanded, onToggle, expandedTip, collapsedTip }: { side: "left" | "right"; expanded: boolean; onToggle: () => void; expandedTip: string; collapsedTip: string }) {
  const Icon = side === "left" ? (expanded ? PanelLeftClose : PanelLeftOpen) : expanded ? PanelRightClose : PanelRightOpen;
  const tip = expanded ? expandedTip : collapsedTip;
  return (
    <button
      title={tip}
      aria-label={tip}
      aria-expanded={expanded}
      onClick={onToggle}
      className={cn(
        "ds-panel mx-1 mt-0.5 flex h-12 w-7 items-center justify-center self-start rounded-md transition-colors hover:text-primary",
        expanded ? "text-muted-foreground" : "text-primary",
      )}
    >
      <Icon className="h-4 w-4" />
    </button>
  );
}

/** A glass button in the map's top-left corner (dashboard / map switch). */
function MapCornerButton({ title, icon: Icon, onClick }: { title: string; icon: LucideIcon; onClick: () => void }) {
  return (
    <Tooltip content={title} side="bottom">
      <button
        aria-label={title}
        onClick={onClick}
        className="ds-panel flex h-10 w-10 items-center justify-center rounded-xl text-primary transition-transform hover:scale-105"
      >
        <Icon className="h-5 w-5" />
      </button>
    </Tooltip>
  );
}

function LegendDot({ className, label }: { className: string; label: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 font-semibold", className)}>
      <span className="h-2 w-2 rounded-full bg-current" />
      {label}
    </span>
  );
}

/** RadAutoCompleteBox (Contains) over "Name (DisplayName)" + "i of N", clear, previous, next. */
function WellSearch({ wells, selectedWell }: { wells: Asset[]; selectedWell: Asset | null }) {
  const { t } = useTranslation();
  const [text, setText] = useState("");
  const [chosen, setChosen] = useState<string>("");
  const [open, setOpen] = useState(false);
  const entries = useMemo(() => wells.map(wellListEntry), [wells]);
  const matches = useMemo(() => (text ? entries.filter((e) => e.toLowerCase().includes(text.toLowerCase())).slice(0, 200) : []), [entries, text]);

  const select = (entry: string) => {
    setChosen(entry);
    setText(entry);
    setOpen(false);
    const well = wells.find((w) => entry.includes(w.name) || (w.displayName && entry.includes(w.displayName)));
    if (well) selection.selectAndBringIntoView(well.name);
  };
  const index = chosen ? wells.findIndex((w) => chosen.includes(w.name) || (w.displayName && chosen.includes(w.displayName))) : -1;
  const step = (delta: number) => {
    if (!wells.length) return;
    const i = index < 0 ? 0 : index;
    const next = wells[(i + delta + wells.length) % wells.length];
    select(next.displayName ?? next.name);
  };
  useEffect(() => {
    // keep the box in step when a marker is clicked on the map
    if (selectedWell && !chosen.includes(selectedWell.name)) {
      /* WPF leaves the search text as typed; nothing to do */
    }
  }, [selectedWell, chosen]);

  return (
    <div className="relative h-10 w-[380px]">
      <div className="ds-panel flex h-full items-center rounded-xl pl-3 pr-2 text-foreground focus-within:ring-2 focus-within:ring-ring">
        <Search className="mr-2 h-4 w-4 shrink-0 text-muted-foreground" />
        <input
          className="h-full min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-muted-foreground"
          placeholder={t("Overview_EnterWellNameToSearch")}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && matches[0]) select(matches[0]);
          }}
        />
        {chosen && (
          <div className="flex items-center gap-0.5">
            <span className="mr-1 whitespace-nowrap rounded-md bg-primary/10 px-2 py-0.5 text-[11px] font-medium tabular-nums text-primary">
              {index + 1} of {wells.length}
            </span>
            <button className="ds-icon-button h-7 w-7" title={t("Common_Clear")} onClick={() => { setChosen(""); setText(""); }}>
              <X className="h-3.5 w-3.5" />
            </button>
            <button className="ds-icon-button h-7 w-7" title={t("Common_Previous")} onClick={() => step(-1)}>
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button className="ds-icon-button h-7 w-7" title={t("Common_Next")} onClick={() => step(1)}>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
      <Presence show={open && matches.length > 0} from="top" className="absolute left-0 right-0 top-full z-30">
        <div className="mt-1 max-h-72 overflow-auto rounded-xl border border-border bg-popover p-1 text-popover-foreground shadow-xl">
          {matches.map((m) => (
            <button key={m} className="block w-full rounded-md px-2.5 py-1.5 text-left text-[13px] hover:bg-accent" onMouseDown={(e) => { e.preventDefault(); select(m); }}>
              {m}
            </button>
          ))}
        </div>
      </Presence>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------
// Well panels
// ---------------------------------------------------------------------------------------------------

/** One section of the well details card (WPF: one bordered box, its blocks stacked), divided from the next. */
function Box({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("overflow-hidden border-b border-border/60 last:border-b-0", className)}>{children}</div>;
}

function L({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn("ds-label", className)}>{children}</span>;
}

function ColHead({ children }: { children: ReactNode }) {
  return <span className="ml-[-3px] self-center text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{children}</span>;
}

function PanelButtons({ items }: { items: { title: string; icon: LucideIcon; onClick: () => void; show?: boolean }[] }) {
  return (
    <div className="flex flex-wrap items-start justify-end gap-1">
      {items
        .filter((i) => i.show !== false)
        .map((i) => (
          <button key={i.title} className="ds-icon-button h-8 w-8 border border-border/70 bg-card/60" title={i.title} aria-label={i.title} onClick={i.onClick}>
            <i.icon className="h-4 w-4" />
          </button>
        ))}
    </div>
  );
}

function useWellButtons(well: Asset) {
  const nav = useShellNavigation();
  const shell = useEnsoShellActions();
  return { nav, shell, payload: { AssetName: well.displayName ?? well.name } };
}

function EspPanel({ well, optimization, hideCalc1 }: { well: Asset; optimization: boolean; hideCalc1: boolean }) {
  const { t } = useTranslation();
  const { nav, shell, payload } = useWellButtons(well);
  const recordEvents = useModuleAvailable(MODULES.MAINTENANCE_SCHEDULER);
  const pumpControl = useModuleAvailable(MODULES.PUMP_CONTROL);
  const valiant = useModuleAvailable(MODULES.VALIANT_DASHBOARD);
  const [duration, setDuration] = useState<"Daily" | "Weekly" | "Monthly">("Daily");
  const [range, setRange] = useState(() => chartRange("Daily"));
  const optCol = optimization ? "1fr" : "0";

  return (
    <div data-testid="esp-panel">
      <Box className="px-[5px]">
        <div className="mb-[5px] flex items-start justify-between gap-2 border-b border-border py-2">
          <span className="min-w-0 break-words text-[18px] font-bold tracking-tight text-foreground">{well.displayName ?? well.name}</span>
          <div className="max-w-[60%]">
            <PanelButtons
              items={[
                { title: t("Overview_ESPProperties"), icon: Info, onClick: () => shell.openAssetProperties?.("") },
                { title: t("Overview_ESPTrends"), icon: ChartSpline, onClick: () => shell.openAssetTrends?.("") },
                { title: t("Overview_MonitoringDetails"), icon: Activity, onClick: () => nav.loadModuleView(MODULES.ESP_MONITORING, 0) },
                { title: t("Overview_OptimizationDetails"), icon: Gauge, onClick: () => nav.loadModuleView(MODULES.ESP_OPTIMIZATION, 0), show: optimization },
                { title: t("Overview_RecordEvents"), icon: ClipboardList, onClick: () => nav.loadModuleView(MODULES.MAINTENANCE_SCHEDULER, 0, payload), show: recordEvents },
                { title: t("Overview_ControlPump"), icon: Power, onClick: () => nav.loadModuleView(MODULES.PUMP_CONTROL, 0, payload), show: pumpControl },
                { title: t("Overview_ViewData"), icon: Table2, onClick: () => nav.loadModuleView(MODULES.VALIANT_DASHBOARD, 0, payload), show: valiant },
                { title: t("Overview_ESPSingleWellView"), icon: PanelTop, onClick: () => nav.openView("overview-esp-prediction"), show: optimization },
              ]}
            />
          </div>
        </div>
        <div className="grid items-center" style={{ gridTemplateColumns: `1.8fr ${optCol} 1fr` }}>
          <L>{t("Common_WellName")}</L><span /><EnsoLabel name="WellNameEsp" />
          <L>{t("Overview_ProducingMethod")}</L><span /><EnsoLabel name="ProducingMethodEsp" />
          <L>{t("Overview_VFDOpportunity")}</L><span /><EnsoLabel name="OpportunityEsp" />
          <L>{t("Overview_ChokeOpportunityProduction")}</L><span /><EnsoLabel name="ChokeOpportunityProductionEsp" />
          <L>{t("Overview_ChokeOpportunityEfficiency")}</L><span /><EnsoLabel name="ChokeOpportunityRunlifeEsp" />
          <L>{t("Overview_Watercut")}</L><span /><EnsoLabel name="WatercutEsp" />
          <L>{t("Overview_LatestWellTestDate")}</L><span /><EnsoLabel name="LatestTestDateEsp" />
        </div>
      </Box>

      <Box className="mt-px p-[5px]">
        <div className="grid items-center" style={{ gridTemplateColumns: "2.6fr 1fr 1fr 1fr 1fr 1fr" }}>
          <div className="col-span-6 grid grid-cols-subgrid border-b border-border">
            <span className="ds-section-title !border-0 !px-[5px]">{t("Overview_ProductionRates")}</span>
            <ColHead>{t("Overview_WellTest")}</ColHead>
            {!hideCalc1 ? <ColHead>{t("Overview_Calc1")}</ColHead> : <span />}
            <ColHead>{t("Overview_VFM")}</ColHead>
            <span />
            <span />
          </div>
          <L>{t("Overview_ProducedOil")}</L>
          <EnsoLabel name="LatestOilRateEsp" showUnit={false} />
          {!hideCalc1 ? <EnsoLabel name="CalculatedOilRateEsp" showUnit={false} /> : <span />}
          <EnsoLabel name="CalculatedOilRateEsp2" showUnit={false} />
          <EnsoLabel name="UnitOilRateEsp" tagOf="CalculatedOilRateEsp" showValue={false} />
          <span />
          <L>{t("Overview_ProducedWater")}</L>
          <EnsoLabel name="LatestWaterRateEsp" showUnit={false} />
          {!hideCalc1 ? <EnsoLabel name="CalculatedWaterRateEsp" showUnit={false} /> : <span />}
          <EnsoLabel name="CalculatedWaterRateEsp2" showUnit={false} />
          <EnsoLabel name="UnitWaterRateEsp" tagOf="CalculatedWaterRateEsp" showValue={false} />
          <span />
          <L>{t("Overview_TotalFluid")}</L>
          <EnsoLabel name="LatestTotalLiquidRateEsp" showUnit={false} />
          {!hideCalc1 ? <EnsoLabel name="CalculatedTotalLiquidRateEsp" showUnit={false} /> : <span />}
          <EnsoLabel name="CalculatedTotalLiquidRateEsp2" showUnit={false} />
          <EnsoLabel name="UnitTotalLiquidRateEsp" tagOf="CalculatedTotalLiquidRateEsp" showValue={false} />
          <span />
          <L>{t("Overview_ProducedGas")}</L>
          <EnsoLabel name="LatestGasRateEsp" showUnit={false} />
          {!hideCalc1 ? <EnsoLabel name="CalculatedGasRateEsp" showUnit={false} /> : <span />}
          <EnsoLabel name="CalculatedGasRateEsp2" showUnit={false} />
          <EnsoLabel name="UnitGasRateEsp" tagOf="CalculatedGasRateEsp" showValue={false} />
          <span />
          <span className="col-span-6 h-1" />
          <L>{t("Overview_GasLiquidRatio")}</L>
          <EnsoLabel name="LatestGasLiquidRatioEsp" showUnit={false} />
          {!hideCalc1 ? <EnsoLabel name="CalculatedGasLiquidRatio1Esp" showUnit={false} /> : <span />}
          <EnsoLabel name="CalculatedGasLiquidRatio2Esp" showUnit={false} />
          <EnsoLabel name="UnitCalculatedGasLiquidRatioEsp" tagOf="LatestGasLiquidRatioEsp" showValue={false} />
          <span />
        </div>
      </Box>

      <Box className="mt-px px-[5px] pb-[15px] pt-[5px]">
        <div className="grid items-center" style={{ gridTemplateColumns: "2.5fr 1fr 1fr 1fr 1fr" }}>
          <div className="col-span-5 grid grid-cols-subgrid border-b border-border">
            <span className="ds-section-title !border-0 !px-[5px]">{t("Overview_ChokeOptimization")}</span>
            <ColHead>{t("Common_Current")}</ColHead>
            <ColHead>{t("Overview_MaxRunlife")}</ColHead>
            <ColHead>{t("Overview_MaxProduction")}</ColHead>
            <span />
          </div>
          <L>{t("Overview_ProducedLiquidBottomhole")}</L>
          <EnsoLabel name="ProducedLiquidEsp" showUnit={false} />
          <EnsoLabel name="ProducedLiquidForMaxRunlifeEsp" showUnit={false} />
          <EnsoLabel name="ProducedLiquidForMaxProductionEsp" showUnit={false} />
          <EnsoLabel name="UnitProducedLiquidEsp" showValue={false} />
          <L>{t("Overview_WellheadTubingPressure")}</L>
          <EnsoLabel name="CurrentWellheadTubingPressureEsp" showUnit={false} />
          <EnsoLabel name="WellheadTubingPressureForMaxRunlifeEsp" showUnit={false} />
          <EnsoLabel name="WellheadTubingPressureForMaxProductionEsp" showUnit={false} />
          <EnsoLabel name="UnitCurrentWellheadTubingPressureEsp" showValue={false} />
        </div>
      </Box>

      <Box className="mt-px p-[5px]">
        <div className="grid items-center" style={{ gridTemplateColumns: `3.5fr 1fr ${optCol} 1fr` }}>
          <div className="col-span-4 grid grid-cols-subgrid border-b border-border">
            <span className="ds-section-title !border-0 !px-[5px]">{t("Overview_VFDOptimization")}</span>
            <ColHead>{t("Common_Current")}</ColHead>
            {optimization ? <ColHead>{t("Overview_Optimized")}</ColHead> : <span />}
            <span />
          </div>
          {(
            [
              ["Motor Frequency", "MotorFrequency"],
              ["Produced Oil", "ProducedOil"],
              ["Produced Water", "ProducedWater"],
              ["Bottomhole Flowing Pressure", "WellFlowingPressure"],
              ["Pump Intake Pressure", "PumpIntakePressure"],
              ["BHP", "BHP"],
              ["Pump Lift", "PumpLift"],
            ] as const
          ).map(([label, key]) => (
            <Row4 key={key} label={label} current={`Current${key}Esp`} optimized={optimization ? `Optimized${key}Esp` : null} unit={`Unit${key}Esp`} />
          ))}
        </div>
      </Box>

      <Box className="relative mt-px">
        <span className="ds-label absolute left-1 top-1 z-[1] font-semibold">{t("Common_AmpsCurve")}</span>
        <EnsoHistorianPolarChart
          name="AmpsCurveEsp"
          className="my-[5px] py-[5px]"
          height={200}
          start={range.start}
          end={range.end}
          resolutionMinutes={range.resolution}
          seriesColors="chart-1"
          reloadKey={duration}
        />
        <div className="absolute bottom-2 left-2">
          <Segmented
            size="xs"
            value={duration}
            onChange={(d) => {
              setDuration(d);
              setRange(chartRange(d));
            }}
            options={(["Daily", "Weekly", "Monthly"] as const).map((d) => ({ value: d, label: d }))}
          />
        </div>
      </Box>

      <Box className="mt-px">
        <EnsoArrayPlot name="PumpCurveEsp" title={t("Common_PumpCurve")} isSplineEnabled height={250} />
      </Box>
    </div>
  );
}

function Row4({ label, current, optimized, unit }: { label: string; current: string; optimized: string | null; unit: string }) {
  return (
    <>
      <L>{label}</L>
      <EnsoLabel name={current} showUnit={false} />
      {optimized ? <EnsoLabel name={optimized} showUnit={false} /> : <span />}
      <EnsoLabel name={unit} showValue={false} />
    </>
  );
}

/** OverlayViewModel.UpdateDuration: Daily = 1 day @ 15 min, Weekly = 7 days @ 1 h, Monthly = 30 days @ 6 h. */
function chartRange(d: "Daily" | "Weekly" | "Monthly") {
  const end = new Date();
  const days = d === "Daily" ? 1 : d === "Weekly" ? 7 : 30;
  return { start: new Date(end.getTime() - days * 86400000), end, resolution: d === "Daily" ? 15 : d === "Weekly" ? 60 : 360 };
}

function SrpPanel({ well, optimization }: { well: Asset; optimization: boolean }) {
  const { t } = useTranslation();
  const { nav } = useWellButtons(well);
  return (
    <div data-testid="srp-panel" className="mr-[5px]">
      <Box className="px-[5px]">
        <div className="relative mb-[5px] flex items-center justify-between gap-2 border-b border-border py-2">
          <span className="text-[18px] font-bold tracking-tight text-foreground">{well.displayName ?? well.name}</span>
          <div>
            <PanelButtons
              items={[
                { title: t("Overview_MonitoringDetails"), icon: Activity, onClick: () => nav.loadModuleView(MODULES.SRP_MONITORING, 0) },
                { title: t("Overview_SingleWellView"), icon: PanelTop, onClick: () => nav.openView("overview-srp-single-well"), show: optimization },
              ]}
            />
          </div>
        </div>
        <div className="grid items-center" style={{ gridTemplateColumns: "3fr 1fr 1fr" }}>
          <L>{t("Overview_ProducingMethod")}</L><EnsoLabel name="ProducingMethodSrp" className="col-span-2" />
          <L>{t("Overview_LatestTestDate")}</L><EnsoLabel name="LatestTestDateSrp" className="col-span-2" />
          <L>{t("Overview_LatestOilRate")}</L><EnsoLabel name="LatestOilRateSrp" showUnit={false} /><EnsoLabel name="LatestOilRateUnitSrp" showValue={false} fontWeight="normal" />
          <L>{t("Overview_LatestWaterRate")}</L><EnsoLabel name="LatestWaterRateSrp" showUnit={false} /><EnsoLabel name="LatestWaterRateUnitSrp" showValue={false} fontWeight="normal" />
          <L>{t("Overview_LatestGasRate")}</L><EnsoLabel name="LatestGasRateSrp" showUnit={false} /><EnsoLabel name="LatestGasRateUnitSrp" showValue={false} fontWeight="normal" />
        </div>
      </Box>
      <Box className="mt-px p-[5px]">
        <div className="grid items-center" style={{ gridTemplateColumns: "3fr 1fr 1fr" }}>
          <span className="ds-section-title col-span-3">{t("Overview_Parameters")}</span>
          {(
            [
              ["Surface Unit Type", "SurfaceUnitType", false],
              ["Structure Capacity", "StructureCapacity", true],
              ["Gear Box Reducer Rating", "GearBoxReducerRating", true],
              ["Stroke Speed", "StrokeSpeed", true],
              ["Polished Rod Work", "PolishedRodWork", true],
              ["Polished Rod Power", "PolishedRodPower", true],
              ["Motor Power", "MotorPower", true],
            ] as const
          ).map(([label, name, unit]) => (
            <SrpRow key={name} label={label} name={name} unit={unit} />
          ))}
        </div>
      </Box>
      <Box className="mt-px">
        <div className="border-b border-border px-1 py-0.5">
          <span className="ds-label font-semibold">{t("Common_Dynagraph")}</span>
        </div>
        <EnsoDynagraph name="Dynagraph" height={200} />
      </Box>
      <Box className="mt-px">
        <div className="border-b border-border px-1 py-0.5">
          <span className="ds-label font-semibold">{t("Overview_PolishedRodMotion")}</span>
        </div>
        <EnsoArrayPlot name="PolishedRodMotion" isSplineEnabled={false} seriesColors="chart-2" height={200} />
      </Box>
    </div>
  );
}

function SrpRow({ label, name, unit }: { label: string; name: string; unit: boolean }) {
  return (
    <>
      <L>{label}</L>
      <EnsoLabel name={name} showUnit={unit} />
      <EnsoLabel name={`${name}Unit`} showValue={false} showUnit fontWeight="normal" />
    </>
  );
}

function NaturalFlowPanel({ well }: { well: Asset }) {
  const { t } = useTranslation();
  const shell = useEnsoShellActions();
  return (
    <div data-testid="natural-flow-panel">
      <Box className="px-[5px]">
        <div className="relative mb-[5px] flex items-center justify-between gap-2 border-b border-border py-2">
          <span className="text-[18px] font-bold tracking-tight text-foreground">{well.displayName ?? well.name}</span>
          <button className="ds-icon-button h-8 w-8 border border-border/70 bg-card/60" title={t("Overview_WellAlarms")} onClick={() => shell.openAssetAlarms?.(well.displayName ?? well.name)}>
            <BellRing className="h-4 w-4" />
          </button>
        </div>
        <div className="grid items-center" style={{ gridTemplateColumns: "3fr 1fr 1fr" }}>
          <L>{t("Overview_ProducingMethod")}</L><EnsoLabel name="ProducingMethodNaturalFlow" className="col-span-2" />
          <L>{t("Overview_LatestTestDate")}</L><EnsoLabel name="LatestTestDateNaturalFlow" className="col-span-2" />
          <L>{t("Overview_GatheringCenter")}</L><EnsoLabel name="GatheringCentersNaturalFlow" className="col-span-2" />
          <L>{t("Overview_LatestOilRate")}</L><EnsoLabel name="LatestOilRateNaturalFlow" showUnit={false} /><EnsoLabel name="LatestOilRateUnitNaturalFlow" tagOf="LatestOilRateNaturalFlow" showValue={false} fontWeight="normal" />
          <L>{t("Overview_LatestWaterRate")}</L><EnsoLabel name="LatestWaterRateNaturalFlow" showUnit={false} /><EnsoLabel name="LatestWaterRateUnitNaturalFlow" tagOf="LatestWaterRateNaturalFlow" showValue={false} fontWeight="normal" />
          <L>{t("Overview_LatestGasRate")}</L><EnsoLabel name="LatestGasRateNaturalFlow" showUnit={false} /><EnsoLabel name="LatestGasRateUnitNaturalFlow" tagOf="LatestGasRateNaturalFlow" showValue={false} fontWeight="normal" />
        </div>
      </Box>
    </div>
  );
}
