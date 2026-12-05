import { useEffect, useMemo, useRef } from "react";
import { useMappings, useTagDescriptions, useTagValues } from "@/enso/hooks";
import { replaceDeviceNameInTag } from "@/enso/tagHelper";
import { formatDate, formatNumber } from "@/enso/dotnetFormat";
import type { Asset, TagValue } from "@/enso/types";
import { DataGrid, type DataGridColumn } from "@ds/components/data-grid";
import { StatusDot } from "@ds/components/display";
import { useColumnChooser } from "@ds/components/column-chooser";
import { LaunchButton } from "@/components/enso/LaunchButton";
import { selection } from "@/shell/selection";
import { useShellNavigation } from "@/shell/navigation";
import { MODULES } from "@/shell/modules";
import type { ViewProps } from "@/shell/viewRegistry";
import { AssetTypes, useAssetsByType } from "../../common/assets";
import { useAreaWells } from "../areaWells";
import { operatorWellsState } from "../overviewState";
import { OVERVIEW_VARS, OVERVIEW_VARS_GUID } from "../overviewVariables";
import { statusCellBrush } from "../wellStatus";
import { wellsSummaryColumns, type MappedColumn } from "./columns";
import { useTranslation } from "react-i18next";

type Row = {
  asset: Asset;
  tags: Record<string, string>;
  pumpStartDate: string;
};

/** WellsSummaryViewModel.GetAlarmValue: 1 Up, -3 Failed, anything else Down. */
export function valiantAlarmValue(value: number): string {
  if (value === 1) return "Up";
  if (value === -3) return "Failed";
  return "Down";
}

/** DataPoint.Value is double (an Int32 point is not). */
const isDouble = (p: TagValue | undefined) => typeof p?.v === "number" && p.k !== "i";

/**
 * Enso.Sole.Lift.Overview.UI.ValiantDashboard.WellsSummaryView ("Wells Summary"): the operator's ESP / SRP
 * wells with the per-well launch buttons, the Alarm mapping as a Status dot and the Additional Columns.
 * Loading it filters the map to the operator's wells (MessageTypes.OperatorSelected).
 */
export default function WellsSummaryView({ payload }: ViewProps) {
  const { t } = useTranslation();
  const operatorName = payload.Operator ?? "";
  const { data: mappings } = useMappings(OVERVIEW_VARS_GUID);
  const { data: operators } = useAssetsByType(AssetTypes.OPERATOR);
  // LoadSelectedFieldFromDataCenter: only an OPERATOR asset of that name.
  const operator = operators?.find((o) => o.name === operatorName) ?? null;
  const { data: wells } = useAreaWells(operator);
  const nav = useShellNavigation();

  useEffect(() => {
    if (wells) operatorWellsState.set(wells.map((w) => w.name));
  }, [wells]);

  const columns: MappedColumn[] = useMemo(() => wellsSummaryColumns(mappings, OVERVIEW_VARS.Alarm, OVERVIEW_VARS.AdditionalColumns), [mappings]);
  const rows: Row[] = useMemo(
    () =>
      (wells ?? []).map((w) => ({
        asset: w,
        tags: Object.fromEntries(columns.map((c) => [c.key, replaceDeviceNameInTag(c.tag, w.name)])),
        pumpStartDate: `${w.name}.PumpStartDate`,
      })),
    [wells, columns],
  );
  const values = useTagValues(
    rows.flatMap((r) => [...Object.values(r.tags), ...(columns.some((c) => c.tag.includes("RunningDays")) ? [r.pumpStartDate] : [])]),
  );
  const last = rows[rows.length - 1];
  const { data: descriptions } = useTagDescriptions(last ? Object.values(last.tags) : []);

  // A "ProductionAlarm" double column shows the point's TimeStamp once the value changes (the WPF handler's quirk).
  const firstStamp = useRef<Record<string, string | null | undefined>>({});

  const cellValue = (r: Row, c: MappedColumn): unknown => {
    const tag = r.tags[c.key];
    const p = values[tag];
    if (c.variable === OVERVIEW_VARS.Alarm) return isDouble(p) ? valiantAlarmValue(p!.v as number) : "";
    if (p && typeof p.v === "string" && p.k !== "d") return p.v;
    if (p && p.k === "d") return p.v;
    if (isDouble(p)) {
      if (tag.includes("ProductionAlarm")) {
        if (!(tag in firstStamp.current)) firstStamp.current[tag] = p!.ts;
        if (firstStamp.current[tag] !== p!.ts) return p!.ts;
      }
      return p!.v;
    }
    if (tag.includes("RunningDays")) {
      const start = values[r.pumpStartDate]?.v;
      const d = typeof start === "string" ? new Date(start) : null;
      if (d && !isNaN(d.getTime()) && d.getUTCFullYear() > 1) return (Date.now() - d.getTime()) / 86400000;
      return "";
    }
    return 0;
  };

  const display = (c: MappedColumn, v: unknown): string => {
    if (v === "" || v === null || v === undefined) return "";
    if (typeof v === "number") return formatNumber(v, "N0") ?? "";
    if (typeof v === "string" && /^\d{4}-\d\d-\d\dT/.test(v)) {
      const d = new Date(v);
      if (d.getUTCFullYear() <= 1) return "";
      // StartDate: DataType DateTime, no format (DateTime.ToString()); other dates keep "{0:N0}", which .NET prints literally.
      return c.tag.includes("StartDate") ? formatDate(d, "M/d/yyyy h:mm:ss tt") : formatDate(d, "N0");
    }
    return String(v);
  };

  // SelectWell + the launch commands (ESP / SRP monitoring, ESP optimization, ESP failure prediction, ESP charts).
  const selectWell = (name: string) => {
    if (!selection.get().includes(name)) selection.set([...selection.get(), name]);
  };
  const isEsp = (r: Row) => r.asset.assetTypeId === AssetTypes.ESP_WELL;
  const launch = {
    monitoring(r: Row) {
      selectWell(r.asset.name);
      if (isEsp(r)) nav.loadModuleView(MODULES.ESP_MONITORING, 0);
      else if (r.asset.assetTypeId === AssetTypes.SRP_WELL) nav.loadModuleView(MODULES.SRP_MONITORING, 0);
    },
    optimization(r: Row) {
      selectWell(r.asset.name);
      if (isEsp(r)) nav.loadModuleView(MODULES.ESP_OPTIMIZATION, 0);
    },
    prediction(r: Row) {
      selectWell(r.asset.name);
      if (isEsp(r)) nav.openView("overview-esp-prediction");
    },
    charts(r: Row) {
      selectWell(r.asset.name);
      if (isEsp(r)) nav.loadModuleView(MODULES.VALIANT_DASHBOARD, 0);
    },
  };

  const gridColumns: DataGridColumn<Row>[] = [
    {
      key: "details",
      header: t("Overview_WellDetails"),
      sortable: false,
      filterable: false,
      value: () => "",
      render: (r) => (
        <div className="flex items-center">
          <LaunchButton title={t("Overview_LaunchMonitoringView")} icon="monitoring.png" className="ml-2.5" onClick={() => launch.monitoring(r)} />
          {/* Its Visibility binds IsOptimizationModuleAvailable, which WellsSummaryViewModel lacks, so it always shows. */}
          <LaunchButton title={t("Overview_LaunchOptimizationView")} icon="optimization.png" className="ml-0.5" onClick={() => launch.optimization(r)} />
          <LaunchButton title={t("Overview_LaunchFailurePredictionView")} icon="summary.png" className="ml-0.5 mr-2.5" onClick={() => launch.prediction(r)} />
          <LaunchButton title={t("Overview_LaunchChartsView")} icon="dashboard.png" className="ml-0.5 mr-2.5" onClick={() => launch.charts(r)} />
        </div>
      ),
    },
    {
      key: "WellDisplayName",
      header: t("Common_WellName"),
      value: (r) => r.asset.displayName ?? r.asset.name,
    },
    ...columns.map<DataGridColumn<Row>>((c) => {
      const d = last ? descriptions[last.tags[c.key]] : null;
      const isAlarm = c.variable === OVERVIEW_VARS.Alarm;
      let header: string = d?.description ?? c.variable ?? "";
      if (isAlarm) header = "Status";
      else if (c.tag.includes("StartDate")) header = "ESP Installed Date";
      else if (c.tag.includes("RunningDays")) header = "Running Days";
      return {
        key: c.key,
        header,
        subHeader: d?.unit?.trim() ? `(${d.unit})` : undefined,
        width: isAlarm ? 130 : undefined,
        value: (r) => cellValue(r, c),
        format: isAlarm ? undefined : (v) => display(c, v),
        render: isAlarm ? (r) => <StatusDot size={14} glow color={statusCellBrush(String(cellValue(r, c)))} /> : undefined,
      };
    }),
  ];
  const chooser = useColumnChooser(gridColumns, { inline: true });

  return (
    <div className="relative h-full pt-2.5" data-testid="valiant-wells">
      <DataGrid search toolbarEnd={chooser.chooser} rows={rows} columns={chooser.columns} rowKey={(r) => r.asset.name} selectable className="h-full border-0" testId="valiant-wells-grid" />
    </div>
  );
}
