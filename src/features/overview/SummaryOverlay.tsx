import { useEffect, useMemo, useState } from "react";
import { EChart as ReactECharts } from "@ds/charts/EChart";
import { ArrowDownCircle, ArrowLeft, ArrowUpCircle, Layers3, List, MapPinned } from "lucide-react";
import { tokenColor, useTokens, type TokenName } from "@ds/theme/tokens";
import { LegendItem } from "@ds/components/display";
import { useMappings, useModuleAvailable, useTagDescriptions, useTagValues } from "@/enso/hooks";
import { formatDate, formatNumber } from "@/enso/dotnetFormat";
import { replaceDeviceNameInTag } from "@/enso/tagHelper";
import type { Asset } from "@/enso/types";
import { selection, useSelectedAssets } from "@/shell/selection";
import { useShellNavigation } from "@/shell/navigation";
import { MODULES } from "@/shell/modules";
import { AssetTypes, isSupportedWell, useAssetRelationships, useAssets } from "../common/assets";
import { OVERVIEW_VARS, OVERVIEW_VARS_GUID } from "./overviewVariables";
import { overviewState } from "./overviewState";
import { useTranslation } from "react-i18next";

type AreaTile = {
  name: string;
  assetName: string;
  assetTypeId: number;
  token: TokenName;
  parent: AreaTile | null;
  siblings: AreaTile[];
  children: AreaTile[];
};

const displayName = (t: AreaTile) => {
  let name = t.name;
  for (let p = t.parent; p; p = p.parent) name = `${name}, ${p.name}`;
  return name;
};

/** SummaryOverlay.LoadTiles: region → field tiles from the asset relationships (roots: top-level REGION assets). */
function buildTiles(assets: Asset[], relationships: { parentAssetId: number; childAssetId: number; parentRelationshipId: number }[]): AreaTile[] {
  const byId = new Map(assets.map((a) => [a.id, a]));
  const roots: AreaTile[] = [];
  const seen = new Set<string>();
  const add = (asset: Asset | undefined, parent: AreaTile | null, list: AreaTile[]) => {
    if (!asset) return;
    if (list.some((t) => t.assetName === asset.name)) return;
    let tile: AreaTile | null = null;
    if (asset.assetTypeId === AssetTypes.REGION || asset.assetTypeId === AssetTypes.FIELD) {
      if (seen.has(asset.name)) return;
      seen.add(asset.name);
      const isRegion = asset.assetTypeId === AssetTypes.REGION;
      tile = {
        name: asset.displayName ?? asset.name,
        assetName: asset.name,
        assetTypeId: asset.assetTypeId,
        token: isRegion ? "region" : "field", // WPF: MediumPurple / LightSeaGreen
        parent,
        siblings: list,
        children: [],
      };
      list.push(tile);
    }
    for (const r of relationships.filter((r) => r.parentAssetId === asset.id))
      add(byId.get(r.childAssetId), tile ?? parent, tile ? tile.children : list);
  };
  for (const r of relationships) {
    if (r.parentRelationshipId) continue;
    const asset = byId.get(r.parentAssetId);
    if (asset?.assetTypeId === AssetTypes.REGION) add(asset, null, roots);
  }
  return roots;
}

/**
 * Enso.Sole.Lift.Overview.UI.SummaryKPI.SummaryOverlay — the overlay's left panel: region / field
 * drill-down ("Areas"), and for the selected area the Production Status (wells up / down), Production
 * Summary (oil / water / total + total gas) and Opportunities Summary (oil / opportunity / optimum) tiles.
 */
export function SummaryOverlay() {
  const { t: tr } = useTranslation();
  const { data: assets } = useAssets();
  const { data: relationships } = useAssetRelationships();
  const { data: mappings } = useMappings(OVERVIEW_VARS_GUID);
  const monitoring = useModuleAvailable(MODULES.ESP_MONITORING);
  const optimization = useModuleAvailable(MODULES.ESP_OPTIMIZATION);
  const nav = useShellNavigation();

  const roots = useMemo(() => (assets && relationships ? buildTiles(assets, relationships) : []), [assets, relationships]);
  const [selected, setSelected] = useState<AreaTile | null>(null);
  // SelectedTile setter: InternalStateVariables.SELECTED_FIELD_NAME = field name, "" for a region.
  useEffect(() => {
    if (selected) overviewState.setSelectedField(selected.assetTypeId === AssetTypes.FIELD ? selected.assetName : "");
  }, [selected]);
  const [display, setDisplay] = useState<AreaTile[]>([]);
  useEffect(() => {
    if (roots.length === 1) {
      setSelected(roots[0]);
      setDisplay(roots[0].children);
    } else {
      setSelected(null);
      setDisplay(roots);
    }
  }, [roots]);

  // Follow the map / search selection: a field, or a well's parent field (LoadSelectedAssetFromDataCenter).
  const selectedAssets = useSelectedAssets();
  useEffect(() => {
    const last = selectedAssets[selectedAssets.length - 1];
    if (!last || !assets || !relationships || selected?.assetName === last) return;
    const asset = assets.find((a) => a.name === last);
    if (!asset) return;
    let fieldName: string | null = null;
    if (asset.assetTypeId === AssetTypes.FIELD) fieldName = asset.name;
    else if (isSupportedWell(asset.assetTypeId)) {
      const rel = relationships.find((r) => r.childAssetId === asset.id);
      const field = rel ? assets.find((a) => a.id === rel.parentAssetId) : undefined;
      if (field) {
        fieldName = field.name;
        if (!selection.get().includes(field.name)) selection.set([...selection.get(), field.name]);
      }
    }
    if (!fieldName) return;
    const find = (tiles: AreaTile[]): AreaTile | null => {
      for (const t of tiles) {
        if (t.assetName === fieldName) return t;
        const hit = find(t.children);
        if (hit) return hit;
      }
      return null;
    };
    const tile = find(roots);
    if (tile) {
      setSelected(tile);
      setDisplay(tile.children);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedAssets, assets, relationships, roots]);

  const tag = (variable: string) => mappings?.find((m) => m.variableName === variable)?.tagName ?? null;
  const tilesTags = useMemo(() => {
    if (!selected || !mappings) return null;
    const isField = selected.assetTypeId === AssetTypes.FIELD;
    const v = OVERVIEW_VARS;
    const at = (variable: string) => {
      const t = tag(variable);
      return t ? replaceDeviceNameInTag(t, selected.assetName) : null;
    };
    return {
      status: [at(isField ? v.TotalFieldWellsUpCount : v.TotalRegionWellsUpCount), at(isField ? v.TotalFieldWellsDownCount : v.TotalRegionWellsDownCount)],
      production: [
        at(isField ? v.TotalFieldOilRate : v.TotalRegionOilRate),
        at(isField ? v.TotalFieldWaterRate : v.TotalRegionWaterRate),
        at(v.TotalLiquidRate),
        at(isField ? v.TotalFieldGasRate : v.TotalRegionGasRate),
      ],
      opportunities: [
        at(isField ? v.TotalFieldOilRate : v.TotalRegionOilRate),
        at(isField ? v.TotalFieldOilProductionOpportunity : v.TotalRegionOilProductionOpportunity),
        at(isField ? v.OptimumFieldOilProductionRate : v.OptimumRegionOilProductionRate),
      ],
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, mappings]);

  const allTags = tilesTags ? [...tilesTags.status, ...(monitoring ? tilesTags.production : []), ...(optimization ? tilesTags.opportunities : [])] : [];
  const values = useTagValues(allTags);
  const { data: desc } = useTagDescriptions(allTags);
  const lastUpdated = allTags.reduce<number>((max, t) => (t && values[t]?.ts ? Math.max(max, Date.parse(values[t]!.ts!)) : max), 0);
  const hasChildren = !selected || selected.children.length > 0;
  const chartHeight = selected && selected.children.length > 0 ? 150 : 202;

  return (
    <div className="ds-panel flex h-[685px] w-full flex-col gap-2 p-2" data-testid="summary-overlay">
      <div className="flex h-8 items-center gap-1">
        {selected && (
          <button
            title={tr("Overview_Back")}
            className="ds-icon-button h-7 w-7"
            onClick={() => {
              setDisplay(selected.siblings);
              setSelected(selected.parent);
            }}
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
        )}
        <span className="flex-1 truncate px-1 text-center text-[14px] font-semibold tracking-tight text-foreground">{selected ? displayName(selected) : "Regions"}</span>
      </div>

      {hasChildren && (
        <div className="flex h-[100px] flex-col rounded-lg border border-border/70 bg-card/50">
          <span className="ds-label text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{tr("Overview_Areas")}</span>
          <div className="flex min-h-0 flex-1 flex-wrap content-start gap-1.5 overflow-y-auto px-1.5 pb-1.5">
            {display.map((t) => (
              <button
                key={t.assetName}
                title={t.name}
                className="flex items-center gap-1.5 rounded-md border px-2 py-1 text-[12px] font-semibold transition-colors hover:brightness-110"
                style={{ background: tokenColor(t.token, 0.18), borderColor: tokenColor(t.token, 0.5), color: tokenColor(t.token) }}
                onClick={() => {
                  setSelected(t);
                  setDisplay(t.children);
                }}
              >
                {t.assetTypeId === AssetTypes.REGION ? <Layers3 className="h-3.5 w-3.5" /> : <MapPinned className="h-3.5 w-3.5" />}
                <span className="text-center">{t.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {selected && tilesTags && (
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
          {/* Production Status */}
          <div className="h-[95px] shrink-0 rounded-lg border border-border/70 bg-card/50">
            <TileHeader title={tr("Overview_ProductionStatus")} onList={() => nav.loadModuleView(MODULES.OVERVIEW, 1)} />
            <div className="mt-[5px] grid grid-cols-2">
              <WellCount up token="status-up" value={tilesTags.status[0] ? values[tilesTags.status[0]]?.v : undefined} />
              <WellCount token="status-down" value={tilesTags.status[1] ? values[tilesTags.status[1]]?.v : undefined} />
            </div>
          </div>
          {monitoring && (
            <BarTile
              title={tr("Overview_ProductionSummary")}
              onList={() => nav.loadModuleView(MODULES.OVERVIEW, 3)}
              tags={tilesTags.production.slice(0, 3)}
              values={values}
              unit={tilesTags.production[0] ? desc[tilesTags.production[0]]?.unit ?? "" : ""}
              colors={["oil", "water", "total"]}
              legend={["Oil", "Water", "Total"]}
              height={chartHeight}
              footer={
                tilesTags.production[3]
                  ? `Total Gas:       ${formatNumber(Number(values[tilesTags.production[3]]?.v ?? 0), "N0")} ${desc[tilesTags.production[3]]?.unit ?? ""}`
                  : undefined
              }
            />
          )}
          {optimization && (
            <BarTile
              title={tr("Overview_OpportunitiesSummary")}
              onList={() => nav.loadModuleView(MODULES.OVERVIEW, 2)}
              tags={tilesTags.opportunities}
              values={values}
              unit={tilesTags.opportunities[0] ? desc[tilesTags.opportunities[0]]?.unit ?? "" : ""}
              colors={["warning", "opportunity", "optimum"]}
              legend={["Oil", "Opportunity", "Optimum"]}
              height={chartHeight}
            />
          )}
        </div>
      )}
      <div className="mt-auto text-right text-[10px] italic text-muted-foreground">
        {lastUpdated ? `Last Updated: ${formatDate(new Date(lastUpdated), "dd MMM yyyy hh:mm:ss tt")}` : ""}
      </div>
    </div>
  );
}

function TileHeader({ title, onList }: { title: string; onList: () => void }) {
  const { t: tr } = useTranslation();
  return (
    <div className="flex items-center justify-between pr-1">
      <span className="ds-label text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{title}</span>
      <button title={tr("Overview_Details")} className="ds-icon-button h-6 w-6" onClick={onList}>
        <List className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

function WellCount({ up, token, value }: { up?: boolean; token: TokenName; value: unknown }) {
  const Icon = up ? ArrowUpCircle : ArrowDownCircle;
  return (
    <div className="flex items-center justify-center gap-2" style={{ color: tokenColor(token) }}>
      <Icon className="h-9 w-9" strokeWidth={1.75} />
      <span className="text-[18px] font-semibold tabular-nums">{`${value ?? 0} wells`}</span>
    </div>
  );
}

/** ProductionBarChartTileA: three columns at x = -1, 0, 1 with value labels ("N0") and a legend. */
function BarTile({
  title,
  onList,
  tags,
  values,
  unit,
  colors,
  legend,
  height,
  footer,
}: {
  title: string;
  onList: () => void;
  tags: (string | null)[];
  values: Record<string, { v: unknown } | undefined>;
  unit: string;
  colors: TokenName[];
  legend: string[];
  height: number;
  footer?: string;
}) {
  const { t: tr } = useTranslation();
  const [legendOpen, setLegendOpen] = useState(true);
  // AreTagsValid: every tag present with a double value; otherwise the chart stays empty.
  const nums = tags.map((t) => (t && typeof values[t]?.v === "number" ? (values[t]!.v as number) : null));
  const numsKey = nums.join("|");
  const { resolve } = useTokens();
  // A new option every render (fresh formatters) made ECharts reset the chart on each live update, dropping the hover.
  const option = useMemo(() => {
    const valid = nums.every((n) => n !== null);
    return {
      backgroundColor: "transparent",
      animation: false,
      grid: { left: 52, right: 10, top: 22, bottom: 8 },
      xAxis: { type: "category", data: legend, axisLabel: { show: false }, axisTick: { show: false } },
      yAxis: {
        type: "value",
        name: `Q (${unit})`,
        nameLocation: "middle",
        nameGap: 40,
        nameTextStyle: { fontSize: 10 },
        minInterval: 1,
        axisLabel: { fontSize: 10, formatter: (v: number) => formatNumber(v, "#,###") ?? "" },
      },
      series: [
        {
          type: "bar",
          barWidth: "70%",
          data: valid ? nums.map((n, i) => ({ value: n, itemStyle: { color: resolve(colors[i], 0.85), borderRadius: [4, 4, 0, 0] } })) : [],
          label: { show: valid, position: "top", fontSize: 11, fontWeight: 600, formatter: (p: { value: number }) => `${formatNumber(p.value, "N0")} ` },
        },
      ],
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [numsKey, unit, resolve, colors.join(), legend.join()]);
  return (
    <div className="shrink-0 rounded-lg border border-border/70 bg-card/50">
      <TileHeader title={title} onList={onList} />
      <div className="relative m-[5px]" style={{ height }}>
        <ReactECharts option={option} notMerge style={{ height: "100%", width: "100%" }} />
        <div className="absolute right-1 top-0 flex items-start gap-1">
          {legendOpen && (
            <div className="flex items-center gap-2 rounded-md border border-border/70 bg-popover/80 px-1.5 py-0.5">
              {legend.map((l, i) => (
                <LegendItem key={l} token={colors[i]} label={l} />
              ))}
            </div>
          )}
          <button title={tr("Overview_Legend2")} className="ds-icon-button h-6 w-6 border border-border/70 bg-popover/80" onClick={() => setLegendOpen((o) => !o)}>
            <List className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      {footer && <div className="mb-0.5 text-center text-[12px] font-semibold whitespace-pre">{footer}</div>}
    </div>
  );
}
