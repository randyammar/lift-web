import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { FileSpreadsheet, FileText, History } from "lucide-react";
import { apiGet, apiPost, downloadAuthedPost } from "@/lib/api";
import { DataGrid, type DataGridColumn } from "@ds/components/data-grid";
import { FlashOnChange } from "@ds/components/display";
import type { TokenName } from "@ds/theme/tokens";
import { LiveSparkline } from "@/enso/charts/LiveSparkline";
import { TagDetails } from "@/components/enso/TagDetailsDialog";
import { AlertDialog } from "@ds/components/dialogs";
import { useTagDescriptions, useTagValues } from "@/enso/hooks";
import { displayQuality } from "@/enso/quality";
import { useEnsoShellActions } from "@/enso/context";
import { useViewTitle } from "@/shell/frameContext";
import { useSelectedAssets } from "@/shell/selection";
import type { ViewProps } from "@/shell/viewRegistry";
import { SUPPORTED_WELL_TYPES, useAssets } from "../common/assets";
import { alarmTimeDefault } from "../alarms/alarmsApi";
import { assetPropertiesDescription, assetPropertiesTitle, type AssetPropertiesResponse, type AssetPropertyRow } from "./model";

/** AssetDataPointCellTemplateSelector: a sparkline for these data types, "N/A" for the rest. */
const SPARKLINE_TYPES = new Set(["Numeric", "Decimal", "Boolean"]);
/** AssetProperty.SeriesColor is a random dark colour per row; here the theme's chart palette, by row. */
const SERIES_TOKENS: TokenName[] = ["chart-1", "chart-2", "chart-3", "chart-4", "chart-5", "chart-6", "chart-7", "chart-8"];

const BTN = "flex items-center gap-1 border border-border bg-card px-2.5 py-1 text-foreground disabled:opacity-40";

/**
 * Enso.UI.ApplicationBase.Assets.AssetPropertiesView: every displayable tag of the selected well, grouped by data
 * group, with live value / unit / timestamp / quality, the tag's triggered alarms (opens the alarms of that tag),
 * Export PDF / Excel and "Fetch History" for the ticked tags (opens Tag History). Double-click a property for its trend.
 */
export default function AssetPropertiesView({ payload }: ViewProps) {
  const { t: tr } = useTranslation();
  const { data: assets } = useAssets();
  const selected = useSelectedAssets();
  const asset = useMemo(() => {
    if (payload.asset) return payload.asset;
    // GetSelectedAssetNameFromDataCenter: the last selected asset that is a supported well.
    let found = "";
    for (const name of selected) {
      const a = assets?.find((x) => x.name === name);
      if (a && SUPPORTED_WELL_TYPES.includes(a.assetTypeId)) found = a.name;
    }
    return found;
  }, [payload.asset, selected, assets]);

  const { data, isFetching, error, refetch } = useQuery<AssetPropertiesResponse>({
    queryKey: ["asset-properties", asset],
    queryFn: () => apiGet(`/api/shell/asset-properties?asset=${encodeURIComponent(asset)}`),
    enabled: !!asset,
    retry: false,
  });
  const notFound = !asset || !!error;
  useViewTitle(assetPropertiesTitle(data?.asset ?? null, data?.displayName ?? null));

  const rows = useMemo(() => data?.properties ?? [], [data]);
  const tags = useMemo(() => rows.map((r) => r.tag), [rows]);
  const live = useTagValues(tags);
  const { data: descriptions } = useTagDescriptions(tags);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  useEffect(() => setChecked(new Set()), [data]);
  const [view, setView] = useState<AssetPropertyRow[]>([]);
  const [alert, setAlert] = useState<string | null>(null);
  const shell = useEnsoShellActions();
  // AssetProperitesContextMenuBehavior: View Tag Details / Load Calculation Status Message (its answer replaces the value shown).
  const [menuFor, setMenuFor] = useState<{ row: AssetPropertyRow; x: number; y: number } | null>(null);
  const [details, setDetails] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<Record<string, { value: unknown; timeStamp: string }>>({});
  const loadStatusMessage = async (row: AssetPropertyRow) => {
    setMenuFor(null);
    setLoaded((o) => ({ ...o, [row.tag]: { value: "Loading..", timeStamp: new Date().toISOString() } }));
    try {
      const res = (await apiPost("/api/diagnostics/status-message", { tag: row.tag })) as { value: unknown; timeStamp: string };
      setLoaded((o) => ({ ...o, [row.tag]: res }));
    } catch {
      setLoaded((o) => ({ ...o, [row.tag]: { value: "Unable to load value", timeStamp: new Date().toISOString() } }));
    }
  };

  const columns: DataGridColumn<AssetPropertyRow>[] = [
    {
      key: "check",
      header: "",
      sortable: false,
      filterable: false,
      groupable: false,
      value: (r) => checked.has(r.tag),
      render: (r) => (
        <input
          type="checkbox"
          aria-label={`Select ${r.name}`}
          checked={checked.has(r.tag)}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => setChecked((s) => (e.target.checked ? new Set(s).add(r.tag) : new Set([...s].filter((t) => t !== r.tag))))}
        />
      ),
    },
    {
      key: "alarms",
      header: tr("Common_Alarms"),
      value: (r) => r.alarms,
      render: (r) =>
        r.alarms > 0 ? (
          <button className="font-semibold text-danger" title={`${r.alarms} triggered alarm(s)`} onClick={() => shell.openTagAlarms?.(r.tag)}>
            {r.alarms}
          </button>
        ) : (
          <span />
        ),
    },
    { key: "Property", header: tr("ShellTools_Property"), minWidth: 220, align: "left", value: (r) => r.name, onCellDoubleClick: (r) => shell.openTrend?.([r.tag], "Nybl Trend") },
    {
      key: "Value",
      header: tr("EspOptimization_Value"),
      width: 200,
      align: "right",
      value: (r) => (loaded[r.tag] ? String(loaded[r.tag].value ?? "") : String(live[r.tag]?.d ?? live[r.tag]?.v ?? "")),
      // The value cell flashes on every update (Binding.TargetUpdated storyboard).
      render: (r) => {
        const text = loaded[r.tag] ? String(loaded[r.tag].value ?? "") : String(live[r.tag]?.d ?? live[r.tag]?.v ?? "");
        return <FlashOnChange value={text}>{text}</FlashOnChange>;
      },
    },
    { key: "Unit", header: tr("Diagnostics_Unit"), width: 100, value: (r) => descriptions[r.tag]?.unit ?? "" },
    { key: "Timestamp", header: tr("Common_Timestamp"), width: 200, value: (r) => live[r.tag]?.ts ?? "", format: (v) => alarmTimeDefault(v as string) },
    { key: "Quality", header: tr("ShellTools_Quality"), width: 200, value: (r) => displayQuality(live[r.tag]?.q) },
    { key: "Description", header: tr("Common_Description"), width: 200, value: (r) => r.description },
    { key: "Source", header: tr("Diagnostics_Source"), width: 200, value: (r) => r.source ?? "" },
    {
      key: "Trend",
      header: tr("ShellTools_Trend"),
      minWidth: 180,
      sortable: false,
      filterable: false,
      groupable: false,
      value: () => "",
      render: (r) =>
        r.dataType && SPARKLINE_TYPES.has(r.dataType) ? (
          <LiveSparkline tag={r.tag} token={SERIES_TOKENS[rows.indexOf(r) % SERIES_TOKENS.length]} />
        ) : (
          <span className="text-muted-foreground">{tr("ShellTools_NotApplicable")}</span>
        ),
    },
    { key: "category", header: tr("ShellTools_Category"), hidden: true, value: (r) => r.category },
    { key: "DisplayOrder", header: tr("ShellTools_DisplayOrder"), hidden: true, value: (r) => r.displayOrder },
  ];

  // AssetPropertiesViewModel.ExportAs*: the check box, alarms and group columns are left out; the timestamp column keeps its date format.
  const exportGrid = (format: "pdf" | "xlsx") => {
    const shown = columns.filter((c) => !["check", "alarms", "category", "Trend", "DisplayOrder"].includes(c.key));
    downloadAuthedPost(
      `/api/export/grid/${format}`,
      {
        fileName: `${data?.asset}-Properties`,
        exportDefaultStyles: format === "pdf",
        columns: shown.map((c) => ({ header: String(c.header), type: c.key === "Timestamp" ? "date" : "string", format: c.key === "Timestamp" ? "{0:MM/dd/yyyy HH:mm:ss}" : undefined })),
        rows: view.map((r) => shown.map((c) => (c.key === "Timestamp" ? (live[r.tag]?.ts ?? null) : String(c.value(r) ?? "")))),
      },
      `${data?.asset}-Properties.${format}`,
    ).catch(() => setAlert(format === "pdf" ? "Failed to generate PDF document" : "Failed to generate xlsx document"));
  };

  return (
    <div className="relative flex h-full min-h-0 flex-col bg-card text-[12px] text-foreground" data-testid="asset-properties">
      {notFound && !isFetching ? (
        <div className="flex h-full items-center justify-center bg-muted text-[16px] font-semibold text-foreground">{tr("ShellTools_NoAssetSelected")}</div>
      ) : (
        <>
          <div
            className="flex min-h-0 flex-1 flex-col"
            onClick={() => setMenuFor(null)}
            onContextMenu={(e) => {
              const tr = (e.target as HTMLElement).closest("[data-row]") as HTMLElement | null;
              const row = tr ? rows.find((r) => r.tag === tr.dataset.row) : undefined;
              if (!row) return;
              e.preventDefault();
              setMenuFor({ row, x: e.clientX, y: e.clientY });
            }}
          >
            <DataGrid search
              rows={rows}
              columns={columns}
              rowKey={(r) => r.tag}
              selectable
              groupPanel
              sort={{ key: "DisplayOrder", direction: "asc" }}
              initialGroups={rows.some((r) => r.category !== "Other") ? ["category"] : []}
              onViewChange={setView}
              className="min-h-0 flex-1"
              emptyText={tr("ShellTools_NoProperties")}
              testId="asset-properties-grid"
            />
          </div>
          {menuFor && (
            <div role="menu" className="fixed z-50 min-w-[220px] border border-border bg-card py-1 shadow" style={{ left: menuFor.x, top: menuFor.y }}>
              <button
                role="menuitem"
                className="block w-full px-3 py-1 text-left hover:bg-primary/10"
                onClick={() => {
                  setDetails(menuFor.row.tag);
                  setMenuFor(null);
                }}
              >
                {tr("Diagnostics_ViewTagDetails")}
              </button>
              {menuFor.row.canLoadStatusMessage && (
                <button role="menuitem" className="block w-full px-3 py-1 text-left hover:bg-primary/10" onClick={() => void loadStatusMessage(menuFor.row)}>
                  {tr("Diagnostics_LoadCalculationStatusMessage")}
                </button>
              )}
            </div>
          )}
          {details && <TagDetails tag={details} onClose={() => setDetails(null)} />}
          <div className="flex items-center gap-2.5 border-t border-border p-2.5">
            <span>{assetPropertiesDescription(data?.asset ?? null, data?.assetType ?? null)}</span>
            <button className={`${BTN} ml-auto`} title={tr("ShellTools_FetchValuesHistoryForTheSelected")} disabled={checked.size === 0} onClick={() => shell.openTagHistory?.([...checked])}>
              <History className="h-[18px] w-[18px]" /> {tr("ShellTools_FetchHistory")}
            </button>
            <button className={BTN} title={tr("ShellTools_ExportAssetSPropertiesAsPDF")} onClick={() => exportGrid("pdf")}>
              <FileText className="h-[18px] w-[18px] text-danger" /> {tr("Common_Export")}
            </button>
            <button className={BTN} title={tr("ShellTools_ExportAssetSPropertiesAsExcel")} onClick={() => exportGrid("xlsx")}>
              <FileSpreadsheet className="h-[18px] w-[18px] text-success" /> {tr("Common_Export")}
            </button>
            <button className={BTN} title={tr("Common_Refresh")} onClick={() => refetch()}>
              {tr("Common_Refresh")}
            </button>
          </div>
        </>
      )}
      {isFetching && <div className="absolute inset-0 flex items-center justify-center bg-card/60 text-[16px] font-semibold">{tr("Loading")}</div>}
      <AlertDialog message={alert} onClose={() => setAlert(null)} />
    </div>
  );
}
