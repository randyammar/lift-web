import { lk } from "@/lib/languages";
// View-model logic of the shell tools (Enso.UI.ApplicationBase: AlarmIndicator, ActivatedBeaconViewModel2,
// TagHistoryViewModel, UserUnitSelector, AssetPropertiesViewModel, AssetTrendsViewViewModel, PlotCollections).

// ---- Alarm indicator -------------------------------------------------------------------------------------

/** AlarmIndicatorContentTemplateSelector: the icon for the highest severity (0 normal … 4 life safety). */
export function alarmIconFor(severity: number): string {
  switch (severity) {
    case 1:
      return "/lift/icons/Alarms-cyan.png";
    case 2:
      return "/lift/icons/alarms-yellow.png";
    case 3:
      return "/lift/icons/alarms-orange.png";
    default:
      return "/lift/icons/alarms.png"; // 0, 4 (red flashes over it) and anything else
  }
}

// ---- Beacons ---------------------------------------------------------------------------------------------

export type Beacon = {
  id: number;
  transactionId: string;
  directorId: number;
  timestamp: string;
  severity: number;
  message: string | null;
  displayMessage: string | null;
  displayName: string | null;
  detectorName: string | null;
  detectorGuid: string | null;
  tagName: string;
  asset: string;
  unit: string | null;
  value: string | null;
  isAcknowledged: boolean;
  acknowledgedBy: string | null;
  acknowledgedTimestamp: string | null;
  acknowledgementComment: string | null;
  /** ActivatedBeaconWithActions.EventActions: the detector's action buttons. */
  eventActions?: BeaconEventAction[] | null;
  cached: Beacon[] | null;
};

/** Enso.Common.Beacon.BeaconEventAction. */
export type BeaconEventAction = { className: string | null; assemblyName: string | null; iconPath: string | null; tooltip: string | null; eventProperties: string | null };

/**
 * OnBeaconCenterDataChanged while a grid filter is applied: the beacons that changed since the last update and are
 * not in the grid count as "New Alarms Received!" (added to those not yet viewed).
 */
export function newAlarmCount(previous: Map<string, string>, latest: Beacon[], shown: Beacon[]): number {
  const shownKeys = new Set(shown.map((b) => b.tagName));
  return latest.filter((b) => previous.get(b.tagName) !== b.timestamp && !shownKeys.has(b.tagName)).length;
}

export type CurrentBeacons = { beacons: Beacon[]; canAcknowledge: boolean; canEditDetectors: boolean; isReadOnly: boolean };

export type BeaconHistory = {
  beacons: Beacon[];
  totalResultsCount: number;
  pageCount: number;
  pageIndex: number;
  pageSize: number;
  exceedsMax: boolean;
};

export type BeaconDetector = {
  detectorGuid: string;
  name: string;
  description: string | null;
  detectorType: string | null;
  severity: number;
  isEnabled: boolean;
  watchingTags: string[];
};

/** CalculateActivatedBeaconSeverityCount. */
export function severityCounts(beacons: Beacon[]) {
  return { total: beacons.length, byLevel: [4, 3, 2, 1, 0].map((level) => ({ level, count: beacons.filter((b) => b.severity === level).length })) };
}

/** OnNextPageCommandExecuted / OnPreviousPageCommandExecuted: paging wraps around. */
export function nextPage(index: number, count: number) {
  return index < count ? index + 1 : 1;
}
export function previousPage(index: number, count: number) {
  return index > 1 ? index - 1 : count;
}

/** "Showing {n} of {total} Records!" */
export const showingMessage = (shown: number, total: number) => `Showing ${shown} of ${total} Records!`;

/** The dashboard's FPI double-click: ActivatedBeaconView on HISTORY with both tabs, searching that range at every level. */
export function beaconHistoryPayload(range: { from: Date; to: Date }): Record<string, string> {
  return { tab: "history", both: "1", from: range.from.toISOString(), to: range.to.toISOString(), levels: "all" };
}

/** ViewAssetActiveAlarmsCommandHandler: triggered alarms filtered to the asset. ViewHistoricalAlarmsCommandHandler: history of the asset. */
export function beaconAssetPayload(asset: string, history = false): Record<string, string> {
  return history ? { tab: "history", asset } : { tab: "alarms", asset };
}

// ---- Tag History -----------------------------------------------------------------------------------------

export type HistorianInterval = "TwoHours" | "Day" | "Week" | "Month" | "Custom";
export type GapResolution = "All" | "OneMin" | "FifteenMin" | "OneHour" | "TwentyFourHours" | "Custom";

/** TagHistoryViewModel.UpdateInterval: the window ending now (Custom keeps the typed range). */
export function intervalRange(interval: HistorianInterval, now: Date): { from: Date; to: Date } | null {
  const to = new Date(now);
  const from = new Date(now);
  switch (interval) {
    case "TwoHours":
      from.setHours(from.getHours() - 2);
      return { from, to };
    case "Day":
      from.setDate(from.getDate() - 1);
      return { from, to };
    case "Week":
      from.setDate(from.getDate() - 7);
      return { from, to };
    case "Month":
      from.setMonth(from.getMonth() - 1);
      return { from, to };
    default:
      return null;
  }
}

/** TagHistoryViewModel.UpdateGapResolution (null = the minutes box is used). */
export function gapMinutes(gap: GapResolution): number | null {
  return { All: 0, OneMin: 1, FifteenMin: 15, OneHour: 60, TwentyFourHours: 1440, Custom: null }[gap];
}

/** HistorianDataTableHelper.PrepareDataTable: "device\ntag\n(unit)". */
export function historyHeader(tag: string, unit: string | null | undefined): string {
  const i = tag.indexOf(".");
  const device = i < 0 ? tag : tag.slice(0, i);
  const rest = i < 0 ? tag : tag.slice(i + 1);
  return unit ? `${device}\n${rest}\n(${unit})` : `${device}\n${rest}`;
}

export type HistoryRow = { ts: number; values: (unknown | undefined)[] };

/** HistorianDataTableHelper.AddDataToDataTable + "Timestamp DESC": one row per timestamp, one column per tag. */
export function historyRows(data: Record<string, [number, unknown][]>, tags: string[]): HistoryRow[] {
  const byTime = new Map<number, HistoryRow>();
  tags.forEach((tag, col) => {
    for (const [ts, value] of data[tag] ?? []) {
      let row = byTime.get(ts);
      if (!row) {
        row = { ts, values: new Array(tags.length).fill(undefined) };
        byTime.set(ts, row);
      }
      row.values[col] = value;
    }
  });
  return [...byTime.values()].sort((a, b) => b.ts - a.ts);
}

// ---- Units -----------------------------------------------------------------------------------------------

export type UnitTypeRow = { unitType: string; unit: string; units: string[] };

/** UserUnitSearchText: unit types containing the text (case-insensitive). */
export function filterUnitTypes(rows: UnitTypeRow[], text: string): UnitTypeRow[] {
  const q = text.toLowerCase();
  return rows.filter((r) => r.unitType.toLowerCase().includes(q));
}

/** SaveUnitsCommandExecuted: only the types whose unit changed. */
export function changedUnits(rows: UnitTypeRow[], selected: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const r of rows) if (selected[r.unitType] !== undefined && selected[r.unitType] !== r.unit) out[r.unitType] = selected[r.unitType];
  return out;
}

// ---- Asset properties / trends ---------------------------------------------------------------------------

export type AssetPropertyRow = {
  tag: string;
  name: string;
  category: string;
  categoryOrder: number;
  displayOrder: number;
  description: string;
  source: string | null;
  dataType: string | null;
  alarms: number;
  canLoadStatusMessage?: boolean;
};

export type AssetPropertiesResponse = {
  asset: string;
  displayName: string | null;
  assetType: string | null;
  assetTypeId: number;
  properties: AssetPropertyRow[];
};

/** AssetPropertiesViewModel.Title. */
export function assetPropertiesTitle(asset: string | null, displayName: string | null): string {
  return asset ? `${displayName}   |   ${asset}   |   Properties` : "Properties";
}

/** AssetPropertiesViewModel.SelectedAssetDescription. */
export function assetPropertiesDescription(asset: string | null, assetType: string | null): string {
  return asset && assetType ? `Properties for ${asset} (${assetType})` : "Properties";
}

/** AssetTrendsViewViewModel.Title. */
export function assetTrendsTitle(well: string, displayName: string | null): string {
  if (displayName && displayName.trim() && displayName !== well) return `${displayName}   |   ${well}   |   Asset Trends`;
  return well ? `${well}   |   Asset Trends` : "Asset Trends";
}

/** AssetTrendsViewViewModel.Trends and the configuration each one is saved under (AssetTrendsView x:Name). */
export const ASSET_TRENDS = [
  { title: lk("ShellTools_FailurePrediction"), name: "FpiTrend" },
  { title: lk("ShellTools_FieldData"), name: "FieldDataTrend" },
  { title: lk("ShellTools_ProductionData"), name: "ProductionDataTrend" },
  { title: lk("ShellTools_VirtualFlowMeter"), name: "VfmDataTrend" },
] as const;

/** AssetTrendsViewViewModel.mTimeSliceSelectionPeriodDictionary → EnsoTrend time slice hours (0 = default / live). */
export const ASSET_TREND_SLICES: { label: string; hours: number }[] = [
  { label: lk("ShellTools_Default"), hours: 0 },
  { label: lk("ShellTools_N1Hour"), hours: 1 },
  { label: lk("ShellTools_N6Hours"), hours: 6 },
  { label: lk("ShellTools_N12Hours"), hours: 12 },
  { label: lk("ShellTools_N24Hours"), hours: 24 },
  { label: lk("ShellTools_N1Week"), hours: 168 },
  { label: lk("ShellTools_N1Month"), hours: 720 },
  { label: lk("ShellTools_N3Months"), hours: 2160 },
  { label: lk("ShellTools_N6Months"), hours: 4320 },
  { label: lk("ShellTools_N1Year"), hours: 8640 },
];

// ---- Plot collections ------------------------------------------------------------------------------------

export type PlotItem = {
  guid: string;
  title: string | null;
  left: number;
  top: number;
  width: number;
  height: number;
  kind: "trend" | "plot" | "dynagraph" | "historianDynagraph" | "unknown";
  className: string;
  timeSlice: string;
  deviceName: string | null;
  isMaximized: boolean;
  configName: string;
  copyConfigName: string | null;
  customStart: string;
  customEnd: string;
  loadCustomHistorian: boolean;
};

export type PlotCollection = {
  id: number;
  guid: string;
  name: string;
  description: string | null;
  visibility: string | null;
  owner: string | null;
  modified: string;
  /** OnPlotCollectionsLoaded: the owner and administrators may change it. */
  isEditable?: boolean;
  items: PlotItem[];
};

/** PlotCollectionsView search box: name or description contains the text. */
export function filterPlotCollections(list: PlotCollection[], text: string): PlotCollection[] {
  const q = text.trim().toLowerCase();
  if (!q) return list;
  return list.filter((c) => c.name.toLowerCase().includes(q) || (c.description ?? "").toLowerCase().includes(q));
}

/** The layout's canvas size: the furthest right / bottom edge of its charts. */
export function canvasSize(items: PlotItem[]): { width: number; height: number } {
  return {
    width: Math.max(0, ...items.map((i) => i.left + i.width)),
    height: Math.max(0, ...items.map((i) => i.top + i.height)),
  };
}

/** Plot-collection time slice enum name → hours (same table as the saved EnsoTrend configuration). */
export const SLICE_NAME_HOURS: Record<string, number> = {
  Default: 0,
  OneHour: 1,
  SixHours: 6,
  TwelveHours: 12,
  TwentyFourHours: 24,
  OneWeek: 168,
  OneMonth: 720,
  ThreeMonths: 2160,
  SixMonths: 4320,
  OneYear: 8640,
  Custom: -1,
};

// ---------- Detector editing (ActivatedBeaconViewModel2) ----------

export type DetectorForm = {
  types: { id: number; name: string; upperLimit: boolean; lowerLimit: boolean }[];
  severities: { level: number; name: string }[];
  dataPoints: string[];
  readOnly: boolean;
};

export type NewDetector = {
  type: string;
  name: string;
  description: string;
  severity: number;
  message: string;
  isEnabled: boolean;
  upperLimit: number;
  lowerLimit: number;
  isNotificationRequired: boolean;
  dataPoints: string[];
};

/** CreateNewDetectorObject: the first detector type, empty name and description, enabled. */
export function newDetectorDefaults(form: DetectorForm): NewDetector {
  return {
    type: form.types[0]?.name ?? "",
    name: "",
    description: "",
    severity: 0,
    message: "",
    isEnabled: true,
    upperLimit: 0,
    lowerLimit: 0,
    isNotificationRequired: false,
    dataPoints: [],
  };
}

/** SaveNewDetectorCommandExecute's check (existing names lower-cased against the trimmed new name). */
export const detectorNameTaken = (existing: string[], name: string) => existing.map((n) => n.toLowerCase().trim()).includes(name.trim());
