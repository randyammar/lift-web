import { useMemo, useState } from "react";
import { EChart as ReactECharts } from "@ds/charts/EChart";
import { cn } from "@ds/utils/cn";
import { useTagValues } from "../hooks";
import { ConfigureButton } from "../ControlConfigurator";
import { useEnsoControl, type EnsoControlOptions } from "../useEnsoControl";
import { seriesColor, toNumber, useChartInk } from "./chartKit";
import { useHistory } from "./useHistory";
import { useTranslation } from "react-i18next";

/** A dynagraph card as the gateway sends it (TagValues.DynagraphCard). */
export type DynagraphCard = {
  type: string;
  position: (number | null)[] | null;
  load: (number | null)[] | null;
  positionUnit: string | null;
  loadUnit: string | null;
  strokeLengthUnit: string | null;
  generated: string | null;
  isShutdownCard: boolean;
  details: string | null;
};

export const isCard = (v: unknown): v is DynagraphCard =>
  !!v && typeof v === "object" && "position" in (v as object) && "load" in (v as object);

function cardPoints(card: DynagraphCard, flip: boolean): [number, number][] {
  const out: [number, number][] = [];
  const p = card.position ?? [];
  const l = card.load ?? [];
  if (p.length !== l.length) return out;
  for (let i = 0; i < p.length; i++) {
    const x = toNumber(p[i]);
    const y = toNumber(l[i]);
    if (x === null || y === null) continue;
    out.push(flip ? [y, x] : [x, y]);
  }
  return out;
}

function dynagraphOption(
  series: { name: string; color: string; card: DynagraphCard }[],
  { ink, grid, flip, title }: { ink: string; grid: string; flip: boolean; title?: string },
) {
  const sample = series[0]?.card;
  const posTitle = `Position${sample?.positionUnit ? ` (${sample.positionUnit})` : ""}`;
  const loadTitle = `Load${sample?.loadUnit ? ` (${sample.loadUnit})` : ""}`;
  return {
    backgroundColor: "transparent",
    animation: false,
    title: title ? { text: title, left: 6, top: 2, textStyle: { color: ink, fontSize: 12, fontWeight: "normal" } } : undefined,
    legend: series.length > 1 ? { bottom: 0, textStyle: { color: ink, fontSize: 10 }, type: "scroll" } : undefined,
    grid: { left: 56, right: 16, top: title ? 30 : 14, bottom: series.length > 1 ? 52 : 36 },
    tooltip: { trigger: "item", confine: true },
    xAxis: { type: "value", scale: true, name: flip ? loadTitle : posTitle, nameLocation: "middle", nameGap: 22, nameTextStyle: { color: ink, fontSize: 10 }, axisLabel: { color: ink, fontSize: 10 }, axisLine: { lineStyle: { color: ink } }, splitLine: { lineStyle: { color: grid } } },
    yAxis: { type: "value", scale: true, name: flip ? posTitle : loadTitle, nameTextStyle: { color: ink, fontSize: 10 }, axisLabel: { color: ink, fontSize: 10 }, axisLine: { show: true, lineStyle: { color: ink } }, splitLine: { lineStyle: { color: grid } } },
    series: series.map((s) => ({
      type: "line",
      name: s.name,
      showSymbol: false,
      animation: false,
      itemStyle: { color: s.color },
      lineStyle: { width: 1.5, type: s.card.isShutdownCard ? "dashed" : "solid" },
      data: cardPoints(s.card, flip),
    })),
  };
}

/**
 * Enso.BaseControls.Charting.EnsoDynagraph: the latest surface / downhole card of each tag
 * (position × load, or flipped), redrawn whenever a new card arrives.
 */
export function EnsoDynagraph({
  name,
  tag,
  tagOf,
  retarget,
  title,
  flipAxes,
  height = 200,
  className,
}: EnsoControlOptions & { name?: string; title?: string; flipAxes?: boolean; height?: number | string; className?: string }) {
  const { config, tags, fullName } = useEnsoControl(name, { tag, tagOf, retarget });
  const { ink, grid } = useChartInk();
  const values = useTagValues(tags);
  const flip = config?.flipAxes === true || !!flipAxes;
  const tagCfgs = (config?.tags ?? []) as Record<string, unknown>[];

  const option = useMemo(() => {
    const series = tags
      .map((t, i) => ({ name: t, color: seriesColor(tagCfgs[i]?.seriesColor, i), card: values[t]?.v }))
      .filter((s): s is { name: string; color: string; card: DynagraphCard } => isCard(s.card));
    return dynagraphOption(series, { ink, grid, flip, title: (config?.title as string) || title });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values, tags.join("|"), ink, grid, flip, title, config]);

  return (
    <div className={cn("group relative w-full", className)} style={{ height }} data-enso-dynagraph={name}>
      <ConfigureButton name={fullName} kind="EnsoDynagraphConfiguration" />
      <ReactECharts option={option} notMerge style={{ height: "100%", width: "100%" }} />
    </div>
  );
}

/**
 * Enso.BaseControls.Charting.EnsoHistorianDynagraph: the cards stored over a period, listed by time
 * (history panel); ticked cards are drawn together. Period: fixed hours back or a custom range.
 */
export function EnsoHistorianDynagraph({
  name,
  tag,
  tagOf,
  retarget,
  title,
  height = "100%",
  className,
}: EnsoControlOptions & { name?: string; title?: string; height?: number | string; className?: string }) {
  const { t: tr } = useTranslation();
  const { config, tags, fullName } = useEnsoControl(name, { tag, tagOf, retarget });
  const { ink, grid } = useChartInk();
  const configuredHours = typeof config?.fixedDurationInHours === "string" ? HOURS[config.fixedDurationInHours as string] : undefined;
  const [hours, setHours] = useState<number>(configuredHours ?? 24);
  const [custom, setCustom] = useState(() => ({ from: new Date(Date.now() - 24 * 3600000), to: new Date() }));
  const [reload, setReload] = useState(0);
  const range = useMemo(() => {
    if (hours === -1) return custom;
    const to = new Date();
    return { from: new Date(to.getTime() - hours * 3600000), to };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hours, custom, reload]);
  const history = useHistory(tags, range.from, range.to, { reloadKey: reload });

  const cards = useMemo(() => {
    const list: { key: string; tag: string; time: number; card: DynagraphCard }[] = [];
    for (const [t, points] of Object.entries(history.data))
      for (const [time, v] of points) if (isCard(v)) list.push({ key: `${t}@${time}`, tag: t, time, card: v });
    return list.sort((a, b) => b.time - a.time);
  }, [history.data]);
  const [selected, setSelected] = useState<string[]>([]);
  const effectiveSelected = selected.length ? selected : cards.slice(0, 1).map((c) => c.key); // first card selected by default

  const option = useMemo(
    () =>
      dynagraphOption(
        cards
          .filter((c) => effectiveSelected.includes(c.key))
          .map((c, i) => ({ name: `${c.tag} ${new Date(c.time).toLocaleString()}`, color: seriesColor(null, i), card: c.card })),
        { ink, grid, flip: config?.flipAxes === true, title: (config?.title as string) || title },
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cards, effectiveSelected.join("|"), ink, grid, config, title],
  );

  return (
    <div className={cn("group relative flex h-full w-full", className)} style={{ height }} data-enso-historian-dynagraph={name}>
      <ConfigureButton name={fullName} kind="EnsoHistorianDynagraphConfiguration" />
      <div className="flex w-56 shrink-0 flex-col border-r border-border bg-card text-foreground">
        <div className="flex flex-wrap items-center gap-1 border-b border-border p-1.5">
          <select className="ds-input h-7 text-xs flex-1" value={hours} onChange={(e) => setHours(Number(e.target.value))}>
            {[2, 4, 6, 8, 10, 24].map((h) => (
              <option key={h} value={h}>
                {tr("Common_NHours", { n: h })}
              </option>
            ))}
            <option value={-1}>{tr("Common_Custom")}</option>
          </select>
          <button className="rounded border border-border px-2 py-0.5 hover:bg-muted" onClick={() => setReload((r) => r + 1)}>
            {tr("Common_Load")}
          </button>
          {hours === -1 && (
            <div className="flex w-full flex-col gap-1">
              <input type="datetime-local" className="ds-input h-7 text-xs" onChange={(e) => setCustom((c) => ({ ...c, from: new Date(e.target.value) }))} />
              <input type="datetime-local" className="ds-input h-7 text-xs" onChange={(e) => setCustom((c) => ({ ...c, to: new Date(e.target.value) }))} />
            </div>
          )}
        </div>
        <div className="min-h-0 flex-1 overflow-auto p-1 text-[11px]">
          {history.loading && <div className="p-1 text-muted-foreground">{tr("Common_Loading")}</div>}
          {!history.loading && cards.length === 0 && <div className="p-1 text-muted-foreground">{tr("Common_NoCardsInThisPeriod")}</div>}
          {cards.map((c) => (
            <label key={c.key} className="flex cursor-pointer items-center gap-1.5 rounded px-1 py-0.5 hover:bg-muted">
              <input
                type="checkbox"
                checked={effectiveSelected.includes(c.key)}
                onChange={(e) => setSelected(() => (e.target.checked ? [...new Set([...effectiveSelected, c.key])] : effectiveSelected.filter((k) => k !== c.key)))}
              />
              <span className="truncate">{new Date(c.time).toLocaleString()}</span>
              {c.card.isShutdownCard && <span className="text-danger">{tr("Common_Shutdown")}</span>}
            </label>
          ))}
        </div>
      </div>
      <div className="relative min-h-0 flex-1" style={{ color: ink }}>
        <ReactECharts option={option} notMerge style={{ height: "100%", width: "100%" }} />
        {history.error && <div className="absolute left-2 top-1 text-[11px] text-danger">{history.error}</div>}
      </div>
    </div>
  );
}

const HOURS: Record<string, number> = { Twohours: 2, Fourhours: 4, Sixhours: 6, Eighthours: 8, Tenhours: 10, TwentyfourHours: 24, Custom: -1 };
