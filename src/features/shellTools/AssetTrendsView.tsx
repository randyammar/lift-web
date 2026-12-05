import { useMemo, useState } from "react";
import { LayoutGrid, Square } from "lucide-react";
import { EnsoTrend } from "@/enso/charts/EnsoTrend";
import { EnsoView, WellScope } from "@/enso/context";
import { useViewTitle } from "@/shell/frameContext";
import { useSelectedAssets } from "@/shell/selection";
import type { ViewProps } from "@/shell/viewRegistry";
import { AssetTypes, useAssets } from "../common/assets";
import { ASSET_TRENDS, ASSET_TREND_SLICES, assetTrendsTitle } from "./model";
import { useTranslation } from "react-i18next";
import { tx } from "@/lib/i18n";

const toLocalInput = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
const INPUT = "h-[25px] border border-border bg-card px-1 text-foreground";

/**
 * Enso.UI.ApplicationBase.Assets.AssetTrendsView: four saved EnsoTrends (Failure Prediction, Field Data, Production
 * Data, Virtual Flow Meter — configurations "AssetTrendsView.<name>" from the server) retargeted to the selected ESP
 * well. One category at a time, or all four in a grid; a time slice or a custom range with "Go".
 */
export default function AssetTrendsView({ payload }: ViewProps) {
  const { t: tr } = useTranslation();
  const { data: assets } = useAssets();
  const selected = useSelectedAssets();
  // GetSelectedWellNameFromDataCenter: the first selected asset that is an ESP well.
  const well = useMemo(() => {
    if (payload.asset) return assets?.find((a) => a.name === payload.asset) ?? null;
    for (const name of selected) {
      const a = assets?.find((x) => x.name === name);
      if (a && a.assetTypeId === AssetTypes.ESP_WELL) return a;
    }
    return null;
  }, [payload.asset, selected, assets]);
  useViewTitle(assetTrendsTitle(well?.name ?? "", well?.displayName ?? null));

  const [category, setCategory] = useState<string>(ASSET_TRENDS[0].title);
  const [grid, setGrid] = useState(false);
  const [sliceLabel, setSliceLabel] = useState("Default");
  const [from, setFrom] = useState(() => toLocalInput(new Date(Date.now() - 14 * 24 * 3600 * 1000))); // CustomHistorianStartTime = now − 14 days
  const [to, setTo] = useState(() => toLocalInput(new Date()));
  const [custom, setCustom] = useState<{ from: Date; to: Date } | null>(null);
  const [sync, setSync] = useState(false);

  const hours = ASSET_TREND_SLICES.find((s) => s.label === sliceLabel)?.hours ?? 0;
  const shown = grid ? ASSET_TRENDS : ASSET_TRENDS.filter((t) => t.title === category);

  if (!well) {
    return <div className="flex h-full items-center justify-center bg-muted text-[16px] font-semibold text-foreground" data-testid="asset-trends">{tr("ShellTools_NoAssetSelected")}</div>;
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-card text-[12px] text-foreground" data-testid="asset-trends">
      <div className="flex items-center gap-3 border-b border-border p-3.5 text-muted-foreground">
        {!grid && (
          <label className="flex items-center gap-2">
            {tr("ShellTools_Category2")}
            <select aria-label={tr("ShellTools_Category")} className={`${INPUT} w-[150px]`} value={category} onChange={(e) => setCategory(e.target.value)}>
              {ASSET_TRENDS.map((t) => (
                <option key={t.title} value={t.title}>{tx(t.title)}</option>
              ))}
            </select>
          </label>
        )}
        <label className="flex items-center gap-2 border-l-2 border-border pl-3">
          {tr("Common_SelectTimeSlice2")}
          <select
            aria-label={tr("Common_SelectTimeSlice")}
            className={`${INPUT} w-[110px]`}
            value={sliceLabel}
            onChange={(e) => {
              setSliceLabel(e.target.value);
              setCustom(null);
            }}
          >
            {ASSET_TREND_SLICES.map((s) => (
              <option key={s.label} value={s.label}>{tx(s.label)}</option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-1 border-l-2 border-border pl-3">
          {tr("Common_From2")}
          <input type="datetime-local" aria-label={tr("Common_From")} className={INPUT} value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="flex items-center gap-1">
          {tr("Common_To3")}
          <input type="datetime-local" aria-label={tr("Common_To")} className={INPUT} value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <button className="h-[25px] border border-border bg-card px-3 text-[11px]" onClick={() => setCustom({ from: new Date(from), to: new Date(to) })}>
          {tr("ShellTools_Go")}
        </button>
        {grid && (
          <label className="flex items-center gap-1 border-l-2 border-border pl-3">
            <input type="checkbox" className="accent-primary" checked={sync} onChange={(e) => setSync(e.target.checked)} /> {tr("ShellTools_SyncCharts")}
          </label>
        )}
        <button
          title={tr("ShellTools_ToggleView")}
          aria-pressed={grid}
          className="ml-auto border border-border bg-card p-1"
          onClick={() => setGrid((g) => !g)}
        >
          {grid ? <LayoutGrid className="h-[18px] w-[18px]" /> : <Square className="h-[18px] w-[18px]" />}
        </button>
      </div>
      <div className={grid ? "grid min-h-0 flex-1 grid-cols-2 grid-rows-2 gap-0.5 p-0.5" : "min-h-0 flex-1"}>
        <EnsoView type="Enso.UI.ApplicationBase.Assets.AssetTrendsView">
          <WellScope well={well.name}>
            {shown.map((t) => (
              <div key={t.name} className="flex min-h-0 flex-col" data-testid={`asset-trend-${t.name}`}>
                <div className="p-1.5 text-center font-semibold">{tx(t.title)}</div>
                <div className="min-h-0 flex-1">
                  <EnsoTrend
                    name={t.name}
                    title={tx(t.title)}
                    timeSlice={custom ? -1 : hours}
                    customRange={custom ?? undefined}
                    group={grid && sync ? "asset-trends" : undefined}
                  />
                </div>
              </div>
            ))}
          </WellScope>
        </EnsoView>
      </div>
    </div>
  );
}
