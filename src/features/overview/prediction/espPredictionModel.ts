import { formatDate, formatNumber } from "@/enso/dotnetFormat";

/** EspPredictionViewModel.Title. */
export function espPredictionTitle(wellName: string, displayName: string): string {
  if (displayName.trim() && displayName !== wellName) return `${displayName}   |   ${wellName}   |   Electrical Submersible Pump Well View`;
  if (wellName.trim()) return `${wellName}   |   Electrical Submersible Pump Well View`;
  return "Electrical Submersible Pump Well View";
}

/** FpsDataTemplateSelector: 0 → OK, (0, 0.85) → Warning, anything else → Failure. */
export function fpiState(value: number): "ok" | "warning" | "failure" {
  if (value === 0) return "ok";
  if (value > 0 && value < 0.85) return "warning";
  return "failure";
}

/** ChangeDataIntegrityColor: > 85 Green, > 65 Yellow, else Red. */
export const dataIntegrityColor = (v: number) => (v > 85 ? "Green" : v > 65 ? "Yellow" : "Red");
/** UpdateDataIntegrityString / UpdatePredictedRunlifeConfidenceString: a leading 0 below 10. */
export const twoDigits = (v: number) => (v < 10 ? `0${v}` : String(v));
/** UpdatePredictedRunlifeConfidenceColor (on the runlife days): ≥ 180 Green, 91–179 Yellow, else Red. */
export const runlifeColor = (days: number) => (days >= 180 ? "Green" : days > 90 && days < 180 ? "Yellow" : "Red");

/** PumpStartDateDataPropertyChanged: "{0:N1} years" since the pump start date (none for DateTime.MinValue). */
export function pumpAge(start: Date | null, now = new Date()): string | null {
  if (!start || isNaN(start.getTime()) || start.getUTCFullYear() <= 1) return null;
  const days = (now.getTime() - start.getTime()) / 86400000;
  return `${formatNumber(days / 365, "N1")} years`;
}

/** FpsDatetime is a DateTime shown with its default ToString(). */
export const fpsDateText = (d: Date) => formatDate(d, "M/d/yyyy h:mm:ss tt");

/** Convert.ToInt32 (round half to even) for the ring values. */
export function toInt(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "boolean" ? (v ? 1 : 0) : Number(v);
  if (!Number.isFinite(n)) return null;
  const f = Math.floor(n);
  const d = n - f;
  return d > 0.5 ? f + 1 : d < 0.5 ? f : f % 2 === 0 ? f : f + 1;
}

export type ProductionBars = {
  categories: string[];
  oil: number[];
  opportunity: number[];
  water: number[];
  additionalWater: number[];
};

type Inputs = {
  chokeEnabled: number;
  oil: number | null;
  water: number | null;
  vfdOilOpp: number | null;
  chokeOilOpp: number | null;
  vfdWaterOpp: number | null;
  chokeWaterOpp: number | null;
};

/**
 * PRODUCTION RATES: OilDataPropertyChanged / WaterDataPropertyChanged / *OpportunityDataPropertyChanged and
 * RebuildSeries. Each stack needs all its points (else it stays 0). With choke optimization enabled (1) the
 * categories are Well Test, Choke Optimization, VFD Optimization; otherwise Well Test and VFD Optimization.
 * Note the WPF arithmetic: when choke is enabled the VFD bar starts from oil + the CHOKE opportunity.
 */
export function productionBars(i: Inputs): ProductionBars {
  const hideChoke = i.chokeEnabled === 0;
  const pick = (y0: number, y1: number, y2: number) => (hideChoke ? [y0, y2] : [y0, y1, y2]);
  let oil = [0, 0, 0];
  if (i.oil !== null && i.vfdOilOpp !== null && i.chokeOilOpp !== null) {
    let vfdRate = i.oil;
    let chokeRate = i.oil;
    if (i.chokeEnabled === 1) vfdRate = i.oil + i.chokeOilOpp;
    if (i.vfdOilOpp < 0) vfdRate -= Math.abs(i.vfdOilOpp);
    if (i.chokeOilOpp < 0) chokeRate -= Math.abs(i.chokeOilOpp);
    oil = [i.oil, chokeRate, vfdRate];
  }
  let water = [0, 0, 0];
  if (i.water !== null && i.vfdWaterOpp !== null && i.chokeWaterOpp !== null) {
    let vfdRate = i.water;
    let chokeRate = i.water;
    if (i.chokeEnabled === 1) vfdRate = i.water + i.chokeWaterOpp;
    if (i.vfdWaterOpp < 0) vfdRate -= Math.abs(i.vfdWaterOpp);
    if (i.chokeWaterOpp < 0) chokeRate -= Math.abs(i.chokeWaterOpp);
    water = [i.water, chokeRate, vfdRate];
  }
  let opportunity = [0, 0, 0];
  if (i.vfdOilOpp !== null && i.chokeOilOpp !== null) opportunity = [0, Math.max(0, i.chokeOilOpp), Math.max(0, i.vfdOilOpp)];
  let additionalWater = [0, 0, 0];
  if (i.water !== null && i.vfdWaterOpp !== null && i.chokeWaterOpp !== null) additionalWater = [0, Math.abs(i.chokeWaterOpp), Math.abs(i.vfdWaterOpp)];
  return {
    categories: hideChoke ? ["Well Test", "VFD Optimization"] : ["Well Test", "Choke Optimization", "VFD Optimization"],
    oil: pick(oil[0], oil[1], oil[2]),
    opportunity: pick(opportunity[0], opportunity[1], opportunity[2]),
    water: pick(water[0], water[1], water[2]),
    additionalWater: pick(additionalWater[0], additionalWater[1], additionalWater[2]),
  };
}

/** PumpStateChanged: 1 / true highlights MAX ALLOWABLE PRODUCTION, anything else INCREASE EFFICIENCY. */
export function pumpStateHighlight(value: unknown): "max" | "efficiency" | null {
  if (value === null || value === undefined) return null;
  const s = String(value).trim();
  const n = Number(s);
  if (s !== "" && Number.isFinite(n)) return n === 1 ? "max" : "efficiency";
  if (/^true$/i.test(s)) return "max";
  if (/^false$/i.test(s)) return "efficiency";
  return null;
}
