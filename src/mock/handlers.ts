// The LIFT-Demo "gateway": answers every /api call in the browser from demo-data.json.
// Route-for-route port of e2e/support/mockGateway.ts (same paths, same response shapes), driven by a
// 24-well demo field instead of the 3-well test fixtures. Tag values drift over time and are pushed on
// the /api/live SSE stream, so screens update like a real field. Writes live in memory until reload.
import { http, HttpResponse, delay } from "msw";
import raw from "./demo-data.json";
import { makePdf, makeXlsx, makeZip, XLSX_MIME } from "./files";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;
const data = structuredClone(raw) as Any;

// ---------------------------------------------------------------------------------------------
// Assets
type Well = { id: number; guid: string; name: string; displayName: string; assetTypeId: number; assetType: string; kind: "esp" | "srp" | "nf"; field: string; station: string; operator: string; lat: number; lng: number };
const A = data.assets;
const wells: Well[] = A.wells;
const stripAsset = ({ id, guid, name, displayName, assetTypeId, assetType, locationId, description }: Any) => ({ id, guid, name, displayName, assetTypeId, assetType, locationId: locationId ?? 0, description: description ?? "" });
const allAssets: Any[] = [A.region, ...A.fields, ...A.operators, ...A.gatheringCenters, ...wells].map(stripAsset);
const assetById = new Map(allAssets.map((a) => [a.id, a]));
const assetByName = new Map(allAssets.map((a) => [a.name, a]));
const wellByName = new Map(wells.map((w) => [w.name, w]));
const aliases: Record<string, string> = data.meta.templateAliases;
const resolveAsset = (name: string) => aliases[name] ?? name;

const childrenOf = (id: number) => A.relationships.filter((r: Any) => r.parentAssetId === id).map((r: Any) => assetById.get(r.childAssetId)).filter(Boolean);
function wellsUnder(name: string): Well[] {
  const a = assetByName.get(resolveAsset(name));
  if (!a) return [];
  if (wellByName.has(a.name)) return [wellByName.get(a.name)!];
  if (a.assetTypeId === 18) return wells;
  if (a.assetTypeId === 105) return wells.filter((w) => w.operator === a.name);
  if (a.assetTypeId === 19) return wells.filter((w) => w.station === a.name);
  return wells.filter((w) => w.field === a.name);
}

// ---------------------------------------------------------------------------------------------
// Tag values: per-well profile + a slow, deterministic drift (so live values and history agree).
type Cat = { category: string; name: string; unit: string; unitType: string; range: number[]; decimals: number; appliesTo: string; description: string };
const catalog: Cat[] = data.tagCatalog;
const catByName = new Map(catalog.map((c) => [c.name, c]));
const profiles: Record<string, Record<string, Any>> = data.profiles;

function hash(s: string) {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}
// Relative amplitude of the drift per property kind.
const amp = (prop: string) => (/Rate|Opportunity|Water$/.test(prop) ? 0.035 : /Pressure/.test(prop) ? 0.02 : /Temperature/.test(prop) ? 0.012 : /Current|Load|Fillage|Torque|Vibration/.test(prop) ? 0.04 : /Frequency|Strokes/.test(prop) ? 0.006 : 0);
// Smooth value noise in [-1, 1]: random knots at whole x, cosine-interpolated between them.
function noise(seed: number, x: number) {
  const knot = (i: number) => {
    // integer avalanche mix (the string hash alone barely changes between neighbouring knots)
    let k = (Math.imul(i | 0, 0x9e3779b1) ^ Math.imul(seed | 0, 0x85ebca6b)) >>> 0;
    k = Math.imul(k ^ (k >>> 16), 0x7feb352d) >>> 0;
    k = Math.imul(k ^ (k >>> 15), 0x846ca68b) >>> 0;
    return ((k ^ (k >>> 16)) >>> 0) / 0x7fffffff - 1;
  };
  const i = Math.floor(x), f = x - i, w = (1 - Math.cos(f * Math.PI)) / 2;
  return knot(i) * (1 - w) + knot(i + 1) * w;
}
let fine = true; // false while building coarse historian series
function drift(tag: string, base: number, at: number) {
  const a = amp(tag.split(".").slice(1).join("."));
  if (!a || !base) return base;
  const h = hash(tag);
  const t = at / 60000; // minutes
  // A slow swing over hours, a medium one over tens of minutes and live jitter (left out of coarse history, where it would alias).
  const slow = 0.6 * Math.sin(t / (95 + (h % 60)) + h) + 0.25 * Math.sin(t / (14 + (h % 9)) + h / 7);
  const rough = noise(h, t / 4) * 0.45 + noise(h + 7, t / 30) * 0.5; // irregular wander, as field signals have
  return base * (1 + a * (slow + rough + (fine ? 0.1 * noise(h + 3, t / 0.5) : 0)));
}
const decimalsOf = (prop: string, v: number) => catByName.get(prop)?.decimals ?? (Number.isInteger(v) ? 0 : 2);

// Shape of a dynagraph card (SRP surface card): position 0..stroke, load following a classic card.
function cardArray(prop: string, h: number) {
  const n = 60;
  return Array.from({ length: n }, (_, i) => {
    const phase = (i / (n - 1)) * Math.PI * 2;
    if (/Position/i.test(prop)) return Number(((1 - Math.cos(phase)) * 72).toFixed(2));
    if (/Load/i.test(prop)) return Number((11000 + (i < n / 2 ? 7000 : 0) + 900 * Math.sin(phase * 3 + h)).toFixed(0));
    return Number(((Math.sin(phase + h) + 1.5) * 10).toFixed(2));
  });
}

const NOW = () => Date.now();
type TagValue = { t: string; v: unknown; d: string; q: number; ts: string; k: string | null };
const tv = (t: string, v: unknown, k: string | null = null, q = 192, d?: string): TagValue => ({ t, v, d: d ?? String(v ?? ""), q, ts: new Date().toISOString(), k });

function rawWellValue(well: Well, prop: string, at: number): { v: unknown; k: string | null } | null {
  const p = profiles[well.name];
  if (prop === "WellName" || prop === "Name") return { v: well.name, k: null };
  if (prop === "DisplayName") return { v: well.displayName, k: null };
  if (prop in p) {
    const v = p[prop];
    if (typeof v === "number") {
      if (["Status", "HasVfd", "Fpi", "OptimizePumpForMaxProduction", "EnableChokeOptimization"].includes(prop) || Number.isInteger(v) && /Days|Count|Integrity|Confidence$/.test(prop)) return { v, k: "i" };
      return { v: drift(`${well.name}.${prop}`, v, at), k: null };
    }
    if (/Date/.test(prop)) return { v, k: "d" };
    return { v, k: null };
  }
  return derived(well, prop, at);
}

// Overlay label controls are named after what they show (WatercutEsp, LatestOilRateSrp, UnitGasRateEsp...).
// Map each to a well property; "...Esp2" is the VFM column of the rates table.
const CONTROL_PROPS: Record<string, [string, string]> = {
  Watercut: ["WaterCut", "0.0"], LatestTestDate: ["LatestTestDate", "dd/MM/yyyy"], TestDateLabel: ["TestDateLabel", ""],
  LatestOilRate: ["TestOilRate", "0"], LatestWaterRate: ["TestWaterRate", "0"], LatestGasRate: ["TestGasRate", "0"],
  LatestTotalLiquidRate: ["TestLiquidRate", "0"], LatestGasLiquidRatio: ["TestGasLiquidRatio", "0.00"],
  CalculatedOilRate: ["CalculatedOilRate", "0.0"], CalculatedWaterRate: ["CalculatedWaterRate", "0.0"], CalculatedGasRate: ["CalculatedGasRate", "0"],
  CalculatedTotalLiquidRate: ["CalculatedLiquidRate", "0.0"], CalculatedGasLiquidRatio1: ["CalculatedGasLiquidRatio", "0.00"], CalculatedGasLiquidRatio2: ["VfmCalculatedGasLiquidRatio", "0.00"],
  CurrentMotorFrequency: ["MotorFrequency", "0.0"], CurrentWellheadTubingPressure: ["TubingPressure", "0.0"], GatheringCenters: ["Station", ""],
  ProducingMethod: ["ProducingMethod", ""], WellName: ["WellName", ""], Opportunity: ["OilOpportunity", "0.0"],
  ChokeOpportunityProduction: ["ChokeOilOpportunity", "0.0"], ChokeOpportunityRunlife: ["ChokeRunlifeOpportunity", "0.0"],
  ProducedLiquid: ["LiquidRate", "0.0"], ProducedLiquidForMaxProduction: ["LiquidForMaxProduction", "0.0"], ProducedLiquidForMaxRunlife: ["LiquidForMaxRunlife", "0.0"],
  WellheadTubingPressureForMaxProduction: ["WhtpForMaxProduction", "0.0"], WellheadTubingPressureForMaxRunlife: ["WhtpForMaxRunlife", "0.0"],
  // ESP Well Monitoring
  Frequency: ["MotorFrequency", "0.0"], Flowrate: ["LiquidRate", "0.0"], Lift: ["EspLift", "0"], Power: ["EspPower", "0.0"], Efficiency: ["PumpEfficiency", "0.0"],
  IntakePressure: ["IntakePressure", "0.0"], DischargePressure: ["DischargePressure", "0.0"], IntakeTemperature: ["IntakeTemperature", "0.0"], DischargeTemperature: ["DischargeTemperature", "0.0"],
  IntakeTotalRate: ["IntakeTotalRate", "0.0"], DischargeTotalRate: ["LiquidRate", "0.0"], IntakeFreeGasRate: ["IntakeFreeGasRate", "0"], DischargeFreeGasRate: ["DischargeFreeGasRate", "0"],
  IntakeGasVoidFraction: ["IntakeGasVoidFraction", "0.0"], ThrustLoadRatio: ["ThrustLoadRatio", "0.0"], ShaftLoadRatio: ["ShaftLoadRatio", "0.0"],
  OperatingCurrent: ["MotorCurrent", "0.0"], CurrentRatio: ["MotorLoad", "0.0"], OperatingTemperature: ["MotorTemperature", "0.0"],
  Pump: ["PumpModel", ""], Protector: ["ProtectorModel", ""], Motor: ["MotorModel", ""],
  CasingSize1: ["CasingOd", ""], CasingSize2: ["CasingWeight", ""], TubingSize1: ["TubingOd", ""], TubingSize2: ["TubingWeight", ""],
  LoadingRatio: ["MotorLoad", "0.0"], VoltageUnbalance: ["VoltageUnbalance", "0.0"], Speed: ["MotorSpeed", "0"], MotorEfficiency: ["MotorEfficiency", "0.0"],
  PowerFactor: ["PowerFactor", "0.0"], MotorTemperature: ["MotorTemperature", "0.0"],
};
function controlProp(control: string): { prop: string; format: string } {
  const vfm = /Esp2$/.test(control);
  const c = control.replace(/(Esp2?|Srp|NaturalFlow)$/, "");
  if (/Unit/.test(c)) return { prop: `Unit${c.replace("Unit", "").replace(/^Latest|^Current/, "")}`, format: "" };
  const [prop, format] = CONTROL_PROPS[c] ?? [c, "0.00"];
  return { prop: vfm ? `Vfm${prop}` : prop, format };
}
const UNITS: [RegExp, string][] = [[/GasLiquidRatio/, "scf/bbl"], [/VoidFraction/, "%"], [/Gas/, "scf/d"], [/Rate|Liquid/, "bbl/d"], [/Frequency/, "Hz"], [/Pressure/, "psi"], [/Temperature/, "degF"]];

// ESP catalogue curves at the well's current frequency (affinity laws: rate ~ f, head ~ f^2, power ~ f^3),
// and the motor's loading curves. Each property is one array; ...Rate / ...Load are the x axes.
function curve(well: Well, prop: string, at: number): number[] {
  const p = profiles[well.name];
  const f = Math.max(30, drift(`${well.name}.MotorFrequency`, p.MotorFrequency || 55, at)) / 60;
  const n = 25, design = (p.LiquidRate || 1500) * 1.1 / f, qMax = design * 1.9, h0 = 5200 + (hash(well.name) % 1600);
  const xs = Array.from({ length: n }, (_, i) => i / (n - 1));
  const r = (v: number, d = 1) => Number(v.toFixed(d));
  switch (prop) {
    case "PumpCurveRate": return xs.map((x) => r(x * qMax * f, 0));
    case "PumpCurveHead": return xs.map((x) => r(h0 * f * f * (1 - 0.15 * x - 0.85 * x * x), 0));
    case "PumpCurveEfficiency": return xs.map((x) => r(Math.max(0, 72 * 4 * x * (1 - x) * (1 - 0.12 * x)), 1));
    case "PumpCurveBhp": return xs.map((x) => r((60 + 90 * x - 25 * x * x) * f * f * f, 1));
    case "MotorCurveLoad": return xs.map((x) => r(x * 125, 0));
    case "MotorCurveEfficiency": return xs.map((x) => r(Math.max(0, 91 * (1 - Math.exp(-x * 125 / 16)) - 0.03 * x * 125), 1));
    case "MotorCurvePowerFactor": return xs.map((x) => r(Math.max(5, 88 * (1 - Math.exp(-x * 125 / 30))), 1));
    case "MotorCurveAmps": return xs.map((x) => r(18 + 0.55 * x * 125 + 0.0012 * (x * 125) ** 2, 1));
    default: return xs.map(() => 0);
  }
}

// SRP polished-rod motion over one stroke (time, position, velocity) and the net gearbox torque against the rating.
function rodMotion(well: Well, prop: string, at: number): number[] {
  const p = profiles[well.name];
  const spm = drift(`${well.name}.StrokesPerMinute`, p.StrokesPerMinute || 8, at), T = 60 / spm, S = 144, n = 60;
  const card = dynaCard(well, "Surface", at);
  const cbe = ((p.PeakPolishedRodLoad ?? 20000) + (p.MinPolishedRodLoad ?? 7000)) / 2;
  return Array.from({ length: n + 1 }, (_, i) => {
    const u = i / n, w = 2 * Math.PI * u;
    switch (prop) {
      case "StrokeTime": return Number((u * T).toFixed(2));
      case "RodPosition": return Number(((S * (1 - Math.cos(w))) / 2).toFixed(1));
      case "RodVelocity": return Number(((S * Math.PI * Math.sin(w)) / T).toFixed(1));
      case "GearboxRating": return 320;
      default: { // torque factor x (rod load - counterbalance), in kin-lb
        const load = card.load[Math.round(u * (card.load.length - 1))];
        return Number(((S / 2) * Math.sin(w) * (load - cbe) / 1000 * 0.55).toFixed(1));
      }
    }
  });
}

// SRP dynagraph card: polished-rod (surface) or pump (downhole) load against position over one stroke.
// Incomplete pump fillage shows as the load staying high on the downstroke until the plunger meets fluid.
function dynaCard(well: Well, type: "Surface" | "Downhole", at: number) {
  const p = profiles[well.name];
  // A pump-off controller idles the unit once fillage drops low: the stored card then is a shutdown card.
  const down = !p.Status || p.Status === 0 || (at < NOW() - 1800000 && (p.PumpFillage ?? 80) / 100 + 0.14 * Math.sin(at / 3600000 / 2.7 + hash(well.name)) < 0.6);
  const hr = at / 3600000, hw = hash(well.name);
  const swing = 0.14 * Math.sin(hr / 2.7 + hw) + 0.06 * Math.sin(hr / 0.9 + hw / 3); // fillage falls as the well pumps off, recovers after idle
  const fill = Math.min(0.98, Math.max(0.35, (p.PumpFillage ?? 80) / 100 + swing));
  const surface = type === "Surface";
  const stroke = surface ? 144 : 128;
  const hi = surface ? drift(`${well.name}.PeakPolishedRodLoad`, p.PeakPolishedRodLoad ?? 20000, at) : (p.PeakPolishedRodLoad - p.MinPolishedRodLoad) * 0.72;
  const lo = surface ? p.MinPolishedRodLoad ?? 7000 : 0;
  const n = 120, h = hash(well.name + type);
  const position: number[] = [], load: number[] = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const x = (stroke * (1 - Math.cos(2 * Math.PI * u))) / 2;
    let y: number;
    if (u <= 0.5) y = lo + (hi - lo) * Math.min(1, u / 0.09) ** 0.8; // upstroke: load picked up, then carried
    else y = x > fill * stroke ? hi - (hi - lo) * 0.06 * ((1 - x / stroke) / (1 - fill + 1e-6)) : lo + (hi - lo) * Math.max(0, (x - (fill - 0.07) * stroke) / (0.07 * stroke)) ** 1.5;
    const ripple = surface ? (hi - lo) * 0.035 * Math.sin(u * 2 * Math.PI * 6 + h) : (hi - lo) * 0.015 * Math.sin(u * 2 * Math.PI * 4 + h);
    position.push(Number(x.toFixed(2)));
    load.push(Math.round(down ? lo : y + ripple));
  }
  return {
    type, position, load, positionUnit: "in", loadUnit: "lbf", strokeLengthUnit: "in",
    generated: new Date(at).toISOString(), isShutdownCard: down, details: `Pump fillage ${(fill * 100).toFixed(0)} %, ${p.StrokesPerMinute ?? 8} SPM`,
  };
}

// Values that are not stored per well but follow from the ones that are.
function derived(well: Well, prop: string, at: number): { v: unknown; k: string | null } | null {
  const num = (p: string) => Number(rawWellValue(well, p, at)?.v) || 0;
  const test = (wellTests[well.name] ?? []).find((t: Any) => t.isLatest) ?? (wellTests[well.name] ?? [])[0];
  if (prop.startsWith("Unit")) return { v: UNITS.find(([re]) => re.test(prop))?.[1] ?? "", k: null };
  if (/^(Pump|Motor)Curve/.test(prop)) return { v: curve(well, prop, at), k: null };
  if (/^(StrokeTime|RodPosition|RodVelocity|NetGearboxTorque|GearboxRating)$/.test(prop)) return { v: rodMotion(well, prop, at), k: null };
  if (/^(Surface|Downhole)Card$/.test(prop) && well.kind === "srp") return { v: dynaCard(well, prop.startsWith("Surface") ? "Surface" : "Downhole", at), k: null };
  if (prop.startsWith("Vfm")) {
    const base = num(prop.slice(3));
    return { v: base * (1 + 0.04 * Math.sin(hash(well.name + prop))), k: null };
  }
  const out: Record<string, () => { v: unknown; k: string | null }> = {
    TestDateLabel: () => ({ v: "Test Date", k: null }),
    LatestTestDate: () => ({ v: test?.testEndDate ?? "0001-01-01T00:00:00", k: "d" }),
    TestOilRate: () => ({ v: test?.oilRate ?? 0, k: null }),
    TestWaterRate: () => ({ v: test?.waterRate ?? 0, k: null }),
    TestGasRate: () => ({ v: test?.gasRate ?? 0, k: null }),
    TestLiquidRate: () => ({ v: test?.totalLiquidRate ?? 0, k: null }),
    TestGasLiquidRatio: () => ({ v: Number(test?.gasLiquidRatioText ?? 0), k: null }),
    CalculatedLiquidRate: () => ({ v: num("CalculatedOilRate") + num("CalculatedWaterRate"), k: null }),
    CalculatedGasRate: () => ({ v: num("GasRate") * 0.97, k: null }),
    CalculatedGasLiquidRatio: () => ({ v: (num("GasRate") * 0.97) / Math.max(1, num("CalculatedOilRate") + num("CalculatedWaterRate")), k: null }),
    ChokeRunlifeOpportunity: () => ({ v: num("ChokeOilOpportunity") * 0.55, k: null }),
    LiquidForMaxProduction: () => ({ v: num("LiquidRate") + num("OilOpportunity") + num("VfdAdditionalWater"), k: null }),
    LiquidForMaxRunlife: () => ({ v: num("LiquidRate") * 0.92, k: null }),
    WhtpForMaxProduction: () => ({ v: num("TubingPressure") * 0.82, k: null }),
    WhtpForMaxRunlife: () => ({ v: num("TubingPressure") * 1.08, k: null }),
    EspLift: () => ({ v: (num("DischargePressure") - num("IntakePressure")) * 2.31, k: null }),
    EspPower: () => ({ v: (1.732 * num("MotorVoltage") * num("MotorCurrent") * 0.84) / 746, k: null }),
    DischargeTemperature: () => ({ v: num("IntakeTemperature") + 14, k: null }),
    IntakeTotalRate: () => ({ v: num("LiquidRate") * 1.07, k: null }),
    IntakeFreeGasRate: () => ({ v: num("GasRate") * 0.11, k: null }),
    DischargeFreeGasRate: () => ({ v: num("GasRate") * 0.025, k: null }),
    IntakeGasVoidFraction: () => ({ v: 4 + (hash(well.name) % 60) / 10, k: null }),
    ThrustLoadRatio: () => ({ v: 28 + (hash(well.name + "t") % 250) / 10, k: null }),
    ShaftLoadRatio: () => ({ v: 35 + (hash(well.name + "s") % 300) / 10, k: null }),
    PumpModel: () => ({ v: ["D1750N · 312 stages", "DN2150 · 268 stages", "GN4000 · 196 stages"][hash(well.name) % 3], k: null }),
    ProtectorModel: () => ({ v: ["LSBPB 540", "BPBSL 400"][hash(well.name) % 2], k: null }),
    MotorModel: () => ({ v: ["562 · 228 hp", "456 · 180 hp", "562 · 300 hp"][hash(well.name + "m") % 3], k: null }),
    CasingOd: () => ({ v: "7 in", k: null }), CasingWeight: () => ({ v: "26 lb/ft", k: null }),
    TubingOd: () => ({ v: "3-1/2 in", k: null }), TubingWeight: () => ({ v: "9.3 lb/ft", k: null }),
    VoltageUnbalance: () => ({ v: 0.8 + (hash(well.name + "v") % 25) / 10, k: null }),
    MotorSpeed: () => ({ v: num("MotorFrequency") * 58.3, k: null }),
    MotorEfficiency: () => ({ v: 84 + (hash(well.name + "e") % 60) / 10, k: null }),
    PowerFactor: () => ({ v: 80 + (hash(well.name + "p") % 90) / 10, k: null }),
  };
  return out[prop]?.() ?? null;
}

// Field / region / operator roll-ups, computed from the wells' current values.
function sum(ws: Well[], prop: string, at: number) {
  return ws.reduce((s, w) => s + (Number(rawWellValue(w, prop, at)?.v) || 0), 0);
}
const up = (w: Well) => [1, 2].includes(profiles[w.name].Status);
const names = (ws: Well[]) => ws.map((w) => w.name).join(", ");
function fpiByMonth(ws: Well[]) {
  const months: string[] = [];
  const now = new Date(NOW());
  for (let i = 5; i >= 0; i--) months.push(String(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)).getUTCMonth() + 1));
  const set = new Set(ws.map((w) => w.name));
  const cells: string[] = [];
  for (let level = 0; level < 4; level++) {
    for (let m = 0; m < 6; m++) {
      const hits = beaconHistory.filter((b: Any) => set.has(b.asset) && b.severity - 1 === level && String(Number(b.timestamp.slice(5, 7))) === months[m]);
      cells.push([String(hits.length), ...hits.map((b: Any) => b.asset), ...hits.map((b: Any) => b.timestamp.replace("T", " "))].join(";"));
    }
  }
  return [...months, ...cells];
}
function areaValue(area: string, prop: string, at: number): { v: unknown; k: string | null } | null {
  const ws = wellsUnder(area);
  if (!ws.length) return null;
  const di = (w: Well) => profiles[w.name].DataIntegrity as number;
  const rl = (w: Well) => profiles[w.name].PredictedRunlifeDays as number;
  const r = (v: number) => Number(v.toFixed(1));
  const list: Record<string, () => { v: unknown; k: string | null }> = {
    WellsUp: () => ({ v: ws.filter(up).length, k: "i" }),
    WellsDown: () => ({ v: ws.filter((w) => !up(w)).length, k: "i" }),
    OilRate: () => ({ v: r(sum(ws, "OilRate", at)), k: null }),
    WaterRate: () => ({ v: r(sum(ws, "WaterRate", at)), k: null }),
    LiquidRate: () => ({ v: r(sum(ws, "LiquidRate", at)), k: null }),
    GasRate: () => ({ v: Math.round(sum(ws, "GasRate", at)), k: null }),
    Opportunity: () => ({ v: r(sum(ws, "OilOpportunity", at)), k: null }),
    OptimumOil: () => ({ v: r(sum(ws, "OilRate", at) + sum(ws, "OilOpportunity", at)), k: null }),
    OptimumOilRate: () => ({ v: r(sum(ws, "OilRate", at) + sum(ws, "OilOpportunity", at)), k: null }),
    ChokeOpportunity: () => ({ v: r(sum(ws, "ChokeOilOpportunity", at)), k: null }),
    ChokeOptimumRate: () => ({ v: r(sum(ws, "OilRate", at) + sum(ws, "ChokeOilOpportunity", at)), k: null }),
    DiLowCount: () => ({ v: ws.filter((w) => di(w) <= 65).length, k: "i" }),
    DiMediumCount: () => ({ v: ws.filter((w) => di(w) > 65 && di(w) <= 85).length, k: "i" }),
    DiHighCount: () => ({ v: ws.filter((w) => di(w) > 85).length, k: "i" }),
    DiLowWells: () => ({ v: names(ws.filter((w) => di(w) <= 65)), k: null }),
    DiMediumWells: () => ({ v: names(ws.filter((w) => di(w) > 65 && di(w) <= 85)), k: null }),
    DiHighWells: () => ({ v: names(ws.filter((w) => di(w) > 85)), k: null }),
    RlpZeroCount: () => ({ v: ws.filter((w) => rl(w) === 0).length, k: "i" }),
    RlpLowCount: () => ({ v: ws.filter((w) => rl(w) > 0 && rl(w) < 180).length, k: "i" }),
    RlpHighCount: () => ({ v: ws.filter((w) => rl(w) >= 180).length, k: "i" }),
    RlpZeroWells: () => ({ v: names(ws.filter((w) => rl(w) === 0)), k: null }),
    RlpLowWells: () => ({ v: names(ws.filter((w) => rl(w) > 0 && rl(w) < 180)), k: null }),
    RlpHighWells: () => ({ v: names(ws.filter((w) => rl(w) >= 180)), k: null }),
    FpiAlarmsByMonth: () => ({ v: fpiByMonth(ws), k: "sa" }),
    FpiTotalCount: () => ({ v: beaconHistory.filter((b: Any) => ws.some((w) => w.name === b.asset)).length, k: "i" }),
    WellDownCount: () => ({ v: beaconHistory.filter((b: Any) => b.detectorName === "Well Down" && ws.some((w) => w.name === b.asset)).length, k: "i" }),
    NoCommCount: () => ({ v: beaconHistory.filter((b: Any) => b.detectorName === "Communication Loss" && ws.some((w) => w.name === b.asset)).length, k: "i" }),
    TotalOperatorWellsCount: () => ({ v: ws.length, k: "i" }),
    TotalOperatorOilRate: () => ({ v: r(sum(ws, "OilRate", at)), k: null }),
    Station: () => ({ v: ws[0].station, k: null }),
  };
  return list[prop]?.() ?? null;
}

// Anything the profile does not know: a stable value from the property name (as the e2e mock does).
function fallback(tag: string, prop: string): { v: unknown; k: string | null } {
  const h = hash(tag);
  if (/Name$/i.test(prop)) return { v: tag.split(".")[0], k: null };
  if (/Count$/.test(prop)) return { v: h % 12, k: "i" };
  if (/Wells$/.test(prop)) return { v: names(wells.slice(h % 10, (h % 10) + 3)), k: null };
  if (/Remarks$/.test(prop)) return { v: "", k: null };
  if (/Method/i.test(prop)) return { v: "ESP", k: null };
  if (/Date/i.test(prop)) return { v: new Date(NOW() - (h % 400) * 86400000).toISOString(), k: "d" };
  if (/Curve|Array|Motion|Position|Load|Card/i.test(prop)) return { v: cardArray(prop, h % 7), k: null };
  const ranges: [RegExp, number, number][] = [
    [/Frequency/i, 46, 60], [/Pressure|Pip/i, 300, 1500], [/Temp/i, 150, 260], [/Current|Amp/i, 30, 80], [/Volt/i, 1900, 2500],
    [/Rate|Production|Oil|Liquid/i, 200, 2500], [/Water/i, 100, 1500], [/Gas/i, 100000, 900000], [/Cut|Percent|Efficiency|Confidence|Integrity|Fillage|Load/i, 20, 95],
    [/Spm|Stroke/i, 5, 11], [/Speed|Rpm/i, 150, 450], [/Torque/i, 300, 900], [/Vibration/i, 0.1, 0.9], [/Days|Runlife/i, 30, 600],
  ];
  const [, lo, hi] = ranges.find(([re]) => re.test(prop)) ?? [null, 0, 100];
  return { v: Number((lo + ((h % 1000) / 1000) * (hi - lo)).toFixed(2)), k: null };
}

const overrides = new Map<string, unknown>(); // values written from the UI (setpoints, remarks)

function tagValue(tag: string, at = NOW(), precise = false): TagValue {
  const dot = tag.indexOf(".");
  const assetName = resolveAsset(dot < 0 ? tag : tag.slice(0, dot));
  const prop = dot < 0 ? "" : tag.slice(dot + 1);
  if (overrides.has(`${assetName}.${prop}`)) return tv(tag, overrides.get(`${assetName}.${prop}`));
  const well = wellByName.get(assetName);
  const r = (well && rawWellValue(well, prop, at)) || (!well && areaValue(assetName, prop, at)) || fallback(tag, prop);
  const noComm = well && profiles[well.name].Status === -3 && typeof r.v === "number" && prop !== "Status";
  if (typeof r.v === "number" && r.k === null) {
    const v = Number(r.v.toFixed(decimalsOf(prop, r.v) + (precise ? 3 : 0)));
    return tv(tag, v, null, noComm ? 0 : 192, v.toFixed(decimalsOf(prop, v)));
  }
  return tv(tag, r.v, r.k, noComm ? 0 : 192, Array.isArray(r.v) ? r.v.join(";") : undefined);
}

function describe(tag: string) {
  const prop = tag.split(".").slice(1).join(".");
  const c = catByName.get(prop);
  const unit = c?.unit ?? (/Head$/.test(prop) ? "ft" : /Efficiency$|PowerFactor$|CurveLoad$/.test(prop) ? "%" : /Bhp$/.test(prop) ? "hp" : /Amps$/.test(prop) ? "A" : /Rate|Liquid|Oil|Water/.test(prop) ? "bbl/d" : /Gas/.test(prop) ? "scf/d" : /Pressure|BHP/.test(prop) ? "psi" : /Frequency/.test(prop) ? "Hz" : /Temp/.test(prop) ? "degF" : "");
  return {
    key: tag, displayKey: prop || tag, description: c?.description ?? "", writable: true, unit, unitType: c?.unitType ?? "",
    dataType: "Double", dimension: 0, ioType: "Input", format: "", min: c?.range[0] ?? 0, max: c?.range[1] ?? 0, requiresWriteAuthentication: false, historianKey: "",
  };
}

const retargetTo = (obj: unknown, well: Well) =>
  JSON.parse(JSON.stringify(obj).replaceAll("WELL-A", well.name).replaceAll("Well A", well.displayName).replaceAll("Well-A", well.displayName));
const firstWell = () => wellByName.get(aliases["WELL-A"])!;
const wellOr = (name: string | null | undefined) => wellByName.get(resolveAsset(name ?? "")) ?? firstWell();

// ---------------------------------------------------------------------------------------------
// In-memory state
let triggered: Any[] = data.alarms.triggered;
let beacons: Any[] = data.beacons.current;
const beaconHistory: Any[] = data.beacons.history;
let annotations: Any[] = [];
let plotCollections: Any[] = data.shell.plotCollections;
let units = data.shell.units;
const recorded: Any[] = data.recordedEvents.saved;
const eventTypes: Any[] = data.recordedEvents.types;
const documents: Any[] = data.documents.documents;
const wellTests: Record<string, Any[]> = data.wellTests;
const loginPolls = new Map<string, number>();
const reportJobs = new Map<string, { files: { index: number; name: string; contentType: string }[]; message: string; summary: unknown; polls: number; wells: string[] }>();
const moduleReports = new Map<string, Any>();
let nextId = 9000;

const user = () => localStorage.getItem("username") || data.auth.profile.username;
const json = (body: unknown, status = 200) => HttpResponse.json(body as Any, { status });
const bytes = (b: Uint8Array<ArrayBuffer>, type: string) => new HttpResponse(b, { headers: { "Content-Type": type, "Content-Length": String(b.length) } });
const pdf = (title: string, lines: string[]) => bytes(makePdf(title, lines), "application/pdf");
const PNG_1PX = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0));

function wellSummaryRows() {
  return wells.map((w) => {
    const v = (p: string) => tagValue(`${w.name}.${p}`).d;
    return [w.name, w.displayName, w.kind.toUpperCase(), w.field, v("Status"), v("OilRate"), v("WaterRate"), v("WaterCut"), v("MotorFrequency"), v("IntakePressure")];
  });
}
const SUMMARY_HEADERS = ["Well", "Name", "Type", "Field", "Status", "Oil Rate (bbl/d)", "Water Rate (bbl/d)", "Water Cut (%)", "Frequency (Hz)", "PIP (psi)"];
function gridExport(format: string, body: Any, fallbackTitle: string) {
  const headers: string[] = (body?.columns ?? []).map((c: Any) => (typeof c === "string" ? c : c.header ?? ""));
  const rows: Any[][] = body?.rows ?? [];
  if (format === "pdf") return pdf(body?.fileName ?? fallbackTitle, [headers.join(" | "), ...rows.map((r) => r.map((x) => x ?? "").join(" | "))]);
  if (format === "csv") return new HttpResponse([headers, ...rows].map((r) => r.map((x: Any) => `"${String(x ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n"), { headers: { "Content-Type": "text/csv" } });
  return bytes(makeXlsx(body?.fileName ?? fallbackTitle, headers.length ? headers : SUMMARY_HEADERS, headers.length ? rows : wellSummaryRows()), XLSX_MIME);
}

// ---------------------------------------------------------------------------------------------
// Live channel (SSE): hello, then every 3 s the current values of each connection's subscribed tags.
const connections = new Map<string, Set<string>>();
function liveStream() {
  const id = `demo-${Math.random().toString(36).slice(2, 10)}`;
  const tags = new Set<string>();
  connections.set(id, tags);
  const enc = new TextEncoder();
  let timer: ReturnType<typeof setInterval> | undefined;
  const stream = new ReadableStream({
    start(controller) {
      const send = (event: string, payload: unknown) => controller.enqueue(enc.encode(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`));
      controller.enqueue(enc.encode("retry: 5000\n\n"));
      send("hello", { connectionId: id });
      timer = setInterval(() => {
        try {
          if (tags.size) send("tags", Array.from(tags, (t) => tagValue(t)));
        } catch {
          clearInterval(timer);
        }
      }, 3000);
    },
    cancel() {
      clearInterval(timer);
      connections.delete(id);
    },
  });
  return new HttpResponse(stream, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" } });
}

// ---------------------------------------------------------------------------------------------
async function route(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;
  const q = url.searchParams;
  const body = async (): Promise<Any> => {
    const text = await request.clone().text().catch(() => "");
    if (!text) return null;
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  };
  let m: RegExpExecArray | null;

  // --- auth & session ---
  if (path === "/api/servers") return json(data.auth.servers);
  if (path === "/api/auth/login") {
    const b = await body();
    await delay(400);
    const username = (b?.username || "").trim() || data.auth.profile.username;
    return json({ success: true, sessionId: `demo-${Date.now()}`, username, userId: username });
  }
  if ((m = /^\/api\/auth\/login-progress\/(.+)$/.exec(path))) {
    const n = loginPolls.get(m[1]) ?? 0;
    loginPolls.set(m[1], n + 1);
    return json(data.auth.loginSteps[Math.min(n, data.auth.loginSteps.length - 1)]);
  }
  if (path === "/api/auth/logout") return json({ success: true });
  if (path === "/api/auth/session-status") return json({ active: true });
  if (path === "/api/auth/profile") return json({ ...data.auth.profile, username: user() });
  if (path === "/api/auth/change-password") return json({ success: true, message: "Password was changed successfully." });
  if (path === "/api/probe") return json({ ok: true });

  // --- modules, mappings, controls ---
  if (path === "/api/modules") return json(data.modules);
  if (path === "/api/modules/permissions") {
    const b = await body();
    return json(Object.fromEntries((b?.names ?? []).map((n: string) => [n, true])));
  }
  if (path.startsWith("/api/mappings/")) return json(data.mappings[path.split("/").pop()!.toLowerCase()] ?? []);
  if (path.startsWith("/api/controls/schema/")) {
    const kind = decodeURIComponent(path.split("/").pop()!);
    return json(data.diagnostics.schema[kind] ?? { kind, properties: [] });
  }
  if (path === "/api/controls/save") {
    const b = await body();
    for (const [k, v] of Object.entries(b?.save ?? {})) data.controls[k] = v;
    for (const k of b?.delete ?? []) delete data.controls[k];
    return json({ saved: b?.save ?? {}, deleted: b?.delete ?? [] });
  }
  if (path === "/api/controls") {
    const b = await body();
    return json(Object.fromEntries((b?.names ?? []).map((n: string) => {
      const control = n.split(".").pop()!;
      const known = data.controls[n];
      if (!known && control.endsWith("Trend"))
        return [n, { kind: "EnsoTrendConfiguration", title: control.replace(/Trend$/, " Trend"), showLegend: true, timeSlice: "TwentyFourHours", tags: [{ tagName: "WELL-A.MotorFrequency", seriesColor: "#FF239251" }, { tagName: "WELL-A.IntakePressure", seriesColor: "#FF2F80ED" }] }];
      if (known) return [n, known];
      if (/^(MotionPlot|PolishedRodMotion)$/.test(control))
        return [n, { kind: "EnsoArrayPlotConfiguration", title: "Polished Rod Motion", showLegend: true, baseAxisTags: [{ tagName: "SRP-1.StrokeTime" }], tags: [{ tagName: "SRP-1.RodPosition", axisTitle: "Position (in)" }, { tagName: "SRP-1.RodVelocity", axisTitle: "Velocity (in/s)" }] }];
      if (control === "GearBoxTorquePlot")
        return [n, { kind: "EnsoArrayPlotConfiguration", title: "Gearbox Torque", showLegend: true, axisScaleMode: "MultipleByUnitType", baseAxisTags: [{ tagName: "SRP-1.StrokeTime" }], tags: [{ tagName: "SRP-1.NetGearboxTorque", axisTitle: "Torque (kin-lb)" }, { tagName: "SRP-1.GearboxRating", axisTitle: "Torque (kin-lb)" }] }];
      if (/^PumpCurve(Esp)?$/.test(control))
        return [n, { kind: "EnsoArrayPlotConfiguration", title: "Pump Curve", showLegend: true, baseAxisTags: [{ tagName: "WELL-A.PumpCurveRate" }], tags: [{ tagName: "WELL-A.PumpCurveHead", axisTitle: "Head (ft)" }, { tagName: "WELL-A.PumpCurveEfficiency", axisTitle: "Efficiency (%)" }, { tagName: "WELL-A.PumpCurveBhp", axisTitle: "BHP (hp)" }] }];
      if (control === "MotorCurve")
        return [n, { kind: "EnsoArrayPlotConfiguration", title: "Motor Loading Curve", showLegend: true, axisScaleMode: "MultipleByUnitType", baseAxisTags: [{ tagName: "WELL-A.MotorCurveLoad" }], tags: [{ tagName: "WELL-A.MotorCurveEfficiency", axisTitle: "%" }, { tagName: "WELL-A.MotorCurvePowerFactor", axisTitle: "%" }, { tagName: "WELL-A.MotorCurveAmps", axisTitle: "Amps (A)" }] }];
      if (/^(CurrentChart|IntakePressureChart)$/.test(control))
        return [n, { kind: "EnsoHistorianPolarChartConfiguration", title: control === "CurrentChart" ? "Current" : "Intake Pressure", tags: [{ tagName: control === "CurrentChart" ? "WELL-A.MotorCurrent" : "WELL-A.IntakePressure" }] }];
      if (/Dynagraph/i.test(control))
        return [n, { kind: "EnsoDynagraphConfiguration", title: "Dynagraph", showLegend: true, tags: [{ tagName: "SRP-1.SurfaceCard", seriesColor: "#FF2F80ED" }, { tagName: "SRP-1.DownholeCard", seriesColor: "#FFF2994A" }] }];
      if (n.includes("PlotCollectionsView._")) {
        const item = plotCollections.flatMap((c) => c.items ?? []).find((i: Any) => i.configName === n);
        const w = item?.deviceName ? resolveAsset(item.deviceName) : "WELL-A";
        if (item?.kind === "plot")
          return [n, { kind: "EnsoPlotConfiguration", title: item.title, timeSlice: "TwentyFourHours", showLegend: true, tags: [{ tagName: `${w}.IntakePressure`, seriesColor: "#FF2F80ED" }], baseAxisTags: [{ tagName: `${w}.MotorFrequency` }] }];
        return [n, { kind: "EnsoTrendConfiguration", title: item?.title ?? "", showLegend: true, timeSlice: "TwentyFourHours", tags: [{ tagName: `${w}.MotorFrequency`, seriesColor: "#FFF2994A" }, { tagName: `${w}.MotorCurrent`, seriesColor: "#FF27AE60" }] }];
      }
      const { prop, format } = controlProp(control);
      return [n, { kind: "EnsoLabelConfiguration", tags: [{ tagName: `WELL-A.${prop}` }], showValue: true, showUnit: false, valueFormat: format, showQuality: true }];
    })));
  }

  // --- tags ---
  if (path === "/api/tags/values") return json(((await body())?.tags ?? []).map((t: string) => tagValue(t)));
  if (path === "/api/tags/describe") return json(((await body())?.tags ?? []).map(describe));
  if (path === "/api/tags/units") return json({});
  if (path === "/api/tags/search") {
    const term = (q.get("q") ?? "").toLowerCase();
    const out: Any[] = [];
    for (const w of wells.filter((x) => x.kind === "srp")) for (const c of ["SurfaceCard", "DownholeCard"]) {
      const key = `${w.name}.${c}`;
      if (!term || key.toLowerCase().includes(term)) out.push({ key, displayKey: c, unit: "lbf", unitType: "", dataType: "DynagraphCard", dimension: 0 });
    }
    for (const w of wells) for (const c of catalog) {
      if (c.appliesTo !== "all" && c.appliesTo !== w.kind) continue;
      const key = `${w.name}.${c.name}`;
      if (!term || key.toLowerCase().includes(term)) out.push({ key, displayKey: c.name, unit: c.unit, unitType: c.unitType, dataType: "Decimal", dimension: 0 });
      if (out.length >= 300) return json(out);
    }
    return json(out);
  }

  // --- assets & wells ---
  if (path === "/api/assets") return json(allAssets);
  if (path === "/api/assets/relationships") return json(A.relationships);
  if ((m = /^\/api\/assets\/by-type\/(\d+)$/.exec(path))) return json(allAssets.filter((a) => a.assetTypeId === Number(m![1])));
  if (path === "/api/assets/children") {
    const b = await body();
    return json(Object.fromEntries((b?.parentIds ?? []).map((id: number) => [String(id), childrenOf(id)])));
  }
  if (path === "/api/assets/type-properties") return json(data.assetTypeProperties);
  if (path === "/api/wells/retarget") {
    const b = await body();
    return json((b?.tags ?? []).map((t: string) => (t ? `${b.well}.${t.split(".").slice(1).join(".")}` : t)));
  }
  if ((m = /^\/api\/wells\/([^/]+)\/children$/.exec(path))) return json(A.components[resolveAsset(decodeURIComponent(m[1]))] ?? []);
  if (path === "/api/status-messages") {
    const b = await body();
    const w = wellOr(b?.well);
    const t = retargetTo(data.statusMessagesTemplate, w);
    const v = (p: string) => tagValue(`${w.name}.${p}`);
    t.title = `${w.name} ${b?.kind ?? "Monitoring"} calculation (${new Date().toISOString().slice(0, 16).replace("T", " ")})`;
    t.inputValues = [
      { name: "Intake Pressure", value: `${v("IntakePressure").d} psi`, isValid: true },
      { name: "Motor Current", value: `${v("MotorCurrent").d} A`, isValid: true },
      { name: "Motor Frequency", value: `${v("MotorFrequency").d} Hz`, isValid: true },
    ];
    t.outputValues = [{ name: "Pump Efficiency", value: `${v("PumpEfficiency").d} %`, isValid: true }, { name: "Liquid Rate", value: `${v("LiquidRate").d} bbl/d`, isValid: true }];
    t.otherMessages = ["Calculation completed with all inputs available."];
    return json(t);
  }
  if (path.startsWith("/api/export/grid/")) return gridExport(path.split("/").pop()!, await body(), "Export");
  if (path === "/api/status-messages/export-all") return gridExport("xlsx", null, "Status Messages");
  if (path === "/api/overview/oil-price") return json({ price: 74.2 });
  if (path === "/api/koc/remarks") {
    const b = await body();
    if (b?.well) overrides.set(`${resolveAsset(b.well)}.WellUserRemarks`, b.value ?? "");
    return json({ success: true });
  }

  // --- GIS ---
  if (path === "/api/gis/map") return json(data.gis);
  if ((m = /^\/api\/gis\/tile\/(\d+)\/(\d+)\/(\d+)$/.exec(path))) return Response.redirect(`https://tile.openstreetmap.org/${m[1]}/${m[2]}/${m[3]}.png`, 302);

  // --- alarms ---
  if (path === "/api/alarms/severities") return json(data.alarmSeverities);
  if (path === "/api/alarms/current") return json({ alarms: triggered, canAcknowledge: true, canEditDetectors: true, isReadOnly: false });
  if (path === "/api/alarms/acknowledge") {
    const b = await body();
    triggered = triggered.map((a) => (b?.alarmGuids?.includes(a.alarmGuid) ? { ...a, isAcknowledged: true } : a));
    return json({ success: true, acknowledged: b?.alarmGuids ?? [] });
  }
  if (path === "/api/alarms/history") {
    const b = await body();
    const from = b?.from ? Date.parse(b.from) : 0, to = b?.to ? Date.parse(b.to) : Infinity;
    const tags: string[] = (b?.tags ?? []).map((t: string) => { const [a, ...r] = t.split("."); return [resolveAsset(a), ...r].join("."); });
    return json(data.alarms.history.filter((e: Any) => {
      const t = Date.parse(e.eventTimeStamp);
      return t >= from && t <= to && (!tags.length || tags.includes(e.tagName));
    }));
  }
  if (path === "/api/alarms/export/pdf") {
    const b = await body();
    return pdf("Alarms Report", [(b?.columns ?? []).join(" | "), ...(b?.rows ?? []).map((r: Any[]) => r.join(" | "))]);
  }
  if (path === "/api/alarms/detector-settings") return method === "GET" ? json({ ...data.diagnostics.inlineDetector, canEdit: true }) : json({ success: true });

  // --- historian ---
  if (path === "/api/historian/status") return json({ available: true });
  if (path === "/api/historian/annotations") {
    const b = await body();
    return json(annotations.filter((a) => (b?.tags ?? []).includes(a.tagName)));
  }
  if (path === "/api/historian/annotations/save") {
    const b: Any[] = (await body()) ?? [];
    const saved = b.map((a, i) => ({ ...a, user: user(), createdTicks: Date.now() * 10000 + i, createdKind: 2, timeStampTicks: a.timeStampTicks ?? Number(a.timeStampMs) * 10000, timeStampKind: 2 }));
    annotations = [...annotations, ...saved];
    return json({ success: true, annotations: saved });
  }
  if (path === "/api/historian/annotations/delete") {
    const b: Any[] = (await body()) ?? [];
    annotations = annotations.filter((a) => !b.some((d) => d.createdTicks === a.createdTicks));
    return json({ success: true });
  }
  if (path === "/api/recorded-events/trend") {
    const devices = (q.get("devices") ?? "").split(",").map(resolveAsset);
    const start = Date.parse(q.get("start") ?? "") || 0, end = Date.parse(q.get("end") ?? "") || Infinity;
    return json(recorded.filter((e) => devices.includes(e.asset) && Date.parse(e.startTimestamp) >= start && Date.parse(e.startTimestamp) <= end));
  }
  if (path === "/api/historian/queue") return json({});
  if (path === "/api/historian") {
    const b = await body();
    const from = Date.parse(b?.from), to = Date.parse(b?.to);
    const n = 400;
    fine = (to - from) / n < 60000;
    const chunk = Object.fromEntries((b?.tags ?? []).map((t: string) => /Card$/.test(t) ? [t, Array.from({ length: Math.max(1, Math.min(72, Math.floor((to - from) / 3600000))) }, (_, i) => {
      const at = to - i * 3600000 - (hash(t + i) % 900000);
      return [at, tagValue(t, at).v];
    }).reverse()] : [t, Array.from({ length: n }, (_, i) => {
      const at = from + ((to - from) * i) / (n - 1);
      const v = tagValue(t, at, true).v;
      return [at, typeof v === "number" ? v : Number(v) || 0];
    })]));
    fine = true;
    return new HttpResponse(JSON.stringify({ chunk }) + "\n" + JSON.stringify({ done: true }) + "\n", { headers: { "Content-Type": "application/x-ndjson" } });
  }

  // --- live ---
  if (path === "/api/live") return liveStream();
  if ((m = /^\/api\/live\/([^/]+)\/(subscribe|unsubscribe)$/.exec(path))) {
    const tags: string[] = (await body())?.tags ?? [];
    const set = connections.get(m[1]);
    if (m[2] === "subscribe") {
      tags.forEach((t) => set?.add(t));
      return json({ values: tags.map((t) => tagValue(t)), denied: [] });
    }
    tags.forEach((t) => set?.delete(t));
    return json({ success: true });
  }

  // --- module reports, ESP optimization ---
  if ((m = /^\/api\/reports\/module\/(esp-monitoring|esp-optimization|srp-monitoring|pcp)$/.exec(path))) {
    const id = `rep${nextId++}`;
    moduleReports.set(id, { kind: m[1], body: await body() });
    return json({ id, empty: false });
  }
  if ((m = /^\/api\/reports\/module\/([^/]+)\/(pdf|comment)$/.exec(path))) {
    const r = moduleReports.get(m[1]);
    const w = wellOr(r?.body?.well ?? r?.body?.wells?.[0]);
    const v = (p: string) => tagValue(`${w.name}.${p}`).d;
    return pdf(`${(r?.kind ?? "module").replace(/-/g, " ").toUpperCase()} report - ${w.displayName}`, [
      `Well: ${w.name} (${w.field}, ${w.station})`, `Generated: ${new Date().toLocaleString()}`, " ",
      `Oil rate: ${v("OilRate")} bbl/d   Water rate: ${v("WaterRate")} bbl/d   Water cut: ${v("WaterCut")} %`,
      `Motor frequency: ${v("MotorFrequency")} Hz   Intake pressure: ${v("IntakePressure")} psi`,
      `Motor temperature: ${v("MotorTemperature")} degF   Motor current: ${v("MotorCurrent")} A`, " ", "SAMPLE REPORT - LIFT demo with mock data.",
    ]);
  }
  if ((m = /^\/api\/esp-optimization\/([^/]+)\/info$/.exec(path))) return json({ chokeEnabled: true, vfdEnabled: profiles[wellOr(decodeURIComponent(m[1])).name].HasVfd === 1, maximumFrequencyUnit: "Hz" });
  if (path === "/api/esp-optimization/constraint" || path === "/api/esp-optimization/max-frequency") return json({ success: true });

  // --- recorded events ---
  if (path === "/api/recorded-events/info") return json({ ...data.recordedEvents.info, username: user() });
  if (path === "/api/recorded-events/types") {
    if (method === "GET") return json(eventTypes);
    const b = await body();
    const t = { id: Math.max(0, ...eventTypes.map((x) => x.id)) + 1, typeName: b?.typeName ?? "New" };
    eventTypes.push(t);
    return json(t);
  }
  if (path === "/api/recorded-events" && method === "GET") {
    const well = q.get("well"), all = q.get("allAssets") === "true";
    const start = Date.parse(q.get("start") ?? "") || 0, end = Date.parse(q.get("end") ?? "") || Infinity;
    const byAdd = q.get("byAddDate") === "true", cat = (q.get("category") ?? "").toUpperCase();
    return json(recorded.filter((e) => {
      const t = Date.parse(byAdd ? e.cycleAddTimestamp : e.startTimestamp);
      const catOk = !cat || cat === "ALL" || e.internalEventType.includes(cat.includes("FAIL") ? "FAILURE" : cat.includes("MAINT") || cat.includes("CYCLE") ? "MAINTENANCE" : cat);
      return (all || !well || e.asset === resolveAsset(well)) && t >= start && t <= end && catOk;
    }));
  }
  if (path === "/api/recorded-events/cycle" || path === "/api/recorded-events/failure") {
    const b = await body();
    const w = wellOr(b?.well);
    const isCycle = path.endsWith("cycle");
    const ev = {
      id: nextId++, asset: w.name, assetDisplayName: w.displayName, cycleAddTimestamp: new Date().toISOString().slice(0, 19), username: user(),
      startTimestamp: b?.start ?? b?.date, endTimestamp: b?.end ?? null, externalEventType: b?.eventType ?? null,
      internalEventType: isCycle ? "SCHEDULED MAINTENANCE" : "REPORTED FAILURE", comments: b?.comments ?? "",
    };
    recorded.unshift(ev);
    return json(ev);
  }
  if ((m = /^\/api\/recorded-events\/(\d+)(\/comments)?$/.exec(path))) {
    const i = recorded.findIndex((e) => e.id === Number(m![1]));
    if (method === "DELETE" && i >= 0) recorded.splice(i, 1);
    else if (i >= 0) {
      const b = await body();
      recorded[i] = { ...recorded[i], ...(m[2] ? { comments: b?.comments ?? b } : b ?? {}) };
    }
    return json({ success: true });
  }

  // --- documents ---
  if (path === "/api/documents/assets") return json(allAssets);
  if (path === "/api/documents" && method === "GET") return json({ ...data.documents, documents });
  if ((m = /^\/api\/documents\/(\d+)\/report$/.exec(path))) {
    const d = documents.find((x) => x.id === Number(m![1]));
    return pdf(d?.reportGenerator?.reportName ?? "Document report", [`Document: ${d?.name ?? ""}`, `Wells: ${(d?.assets ?? []).map((a: Any) => a.name).join(", ")}`, " ", "SAMPLE REPORT - LIFT demo with mock data."]);
  }
  if ((m = /^\/api\/documents\/(\d+)\/versions\/([0-9a-f-]+)\/file$/.exec(path))) {
    const d = documents.find((x) => x.id === Number(m![1]));
    const v = d?.versions.find((x: Any) => x.guid === m![2]);
    if (q.get("inline") || v?.fileExtension === ".pdf") return pdf(`${d?.name ?? "Document"} - ${v?.displayFileName ?? ""}`, [d?.description ?? "", " ", "SAMPLE DOCUMENT - LIFT demo with mock data."]);
    return bytes(makeZip([{ name: "readme.txt", data: `Sample file for ${v?.displayFileName ?? "document"} (LIFT demo).` }]), "application/octet-stream");
  }
  if (path === "/api/documents" || /^\/api\/documents\/\d+(\/versions)?$/.test(path)) {
    const id = Number(path.split("/")[3]) || 0;
    if (method === "DELETE") {
      const i = documents.findIndex((x) => x.id === id);
      if (i >= 0) documents.splice(i, 1);
      return json({ success: true });
    }
    if (path.endsWith("/versions")) {
      const form = await request.clone().formData().catch(() => null);
      const file = form?.get("file") as File | null;
      const d = documents.find((x) => x.id === id);
      if (d && file) {
        d.versions.forEach((v: Any) => (v.versionMode = "Previous Versions"));
        const ext = file.name.includes(".") ? file.name.slice(file.name.lastIndexOf(".")) : "";
        d.versions.unshift({ id: nextId++, guid: crypto.randomUUID(), description: String(form?.get("description") ?? ""), fileExtension: ext, originalFileName: file.name.replace(ext, ""), displayFileName: file.name, fileSizeMb: (file.size / 1048576).toFixed(2), uploadedDate: new Date().toISOString().slice(0, 19), username: user(), versionMode: "Latest Version" });
        d.modifiedDate = d.versions[0].uploadedDate;
      }
      return json(d ?? documents[0]);
    }
    const b = (await body()) ?? {};
    if (id) {
      const d = documents.find((x) => x.id === id);
      if (d) Object.assign(d, b, { modifiedDate: new Date().toISOString().slice(0, 19) });
      return json(d ?? documents[0]);
    }
    const doc = { id: nextId++, reportGenerator: null, visibility: "Public", canEdit: true, assets: [], versions: [], ...b, username: user(), createdDate: new Date().toISOString().slice(0, 19), modifiedDate: new Date().toISOString().slice(0, 19) };
    documents.unshift(doc);
    return json(doc);
  }

  // --- well tests ---
  if ((m = /^\/api\/well-tests\/([^/]+)$/.exec(path)) && method === "GET") return json({ readOnly: false, tests: wellTests[resolveAsset(decodeURIComponent(m[1]))] ?? [] });
  if (path === "/api/well-tests" || /^\/api\/well-tests\/[^/]+\/\d+$/.test(path)) {
    const b = (await body()) ?? {};
    const [, , , wellPart, idPart] = path.split("/");
    const wn = resolveAsset(decodeURIComponent(wellPart ?? b.wellName ?? ""));
    const list = (wellTests[wn] ??= []);
    if (method === "DELETE") wellTests[wn] = list.filter((t) => t.id !== Number(idPart));
    else if (idPart) Object.assign(list.find((t) => t.id === Number(idPart)) ?? {}, b);
    else {
      list.forEach((t) => (t.isLatest = false));
      list.unshift({ id: nextId++, wellName: wn, validatedBy: user(), isLatest: true, ...b });
    }
    return json({ success: true });
  }

  // --- beacons / shell tools ---
  if (path === "/api/beacons/highest") return json({ severity: Math.max(0, ...beacons.filter((b) => !b.isAcknowledged).map((b) => b.severity)) });
  if (path === "/api/beacons/current") return json({ beacons, canAcknowledge: true, canEditDetectors: true, isReadOnly: false });
  if (path === "/api/beacons/acknowledge") {
    const b = await body();
    beacons = beacons.map((x) => (b?.ids?.includes(x.id) ? { ...x, isAcknowledged: true, acknowledgedBy: user(), acknowledgedTimestamp: new Date().toISOString().slice(0, 19), acknowledgementComment: b.comment ?? "" } : x));
    return json({ success: true, acknowledged: b?.ids ?? [] });
  }
  if (path === "/api/beacons/history") {
    const b = (await body()) ?? {};
    const size = b.pageSize || 25, idx = b.pageIndex || 0;
    return json({ beacons: beaconHistory.slice(idx * size, (idx + 1) * size), totalResultsCount: beaconHistory.length, pageCount: Math.ceil(beaconHistory.length / size), pageIndex: idx, pageSize: size, exceedsMax: false });
  }
  if (path === "/api/beacons/detectors" && method === "GET") return json(data.alarms.detectors);
  if (path === "/api/beacons/detectors" && method === "POST") return json({ success: true, id: nextId++, guid: crypto.randomUUID() });
  if (/^\/api\/beacons\/detectors\/[^/]+\/settings$/.test(path)) return json({ ...data.diagnostics.detectorSettings, canEdit: true });
  if (/^\/api\/beacons\/detectors\/[^/]+$/.test(path)) return json(method === "DELETE" ? { success: true, message: "Detector deleted successfully!" } : { success: true });
  if (path === "/api/beacons/detector-form") return json(data.diagnostics.detectorForm);
  if (path === "/api/beacons/action-icon") return new HttpResponse(PNG_1PX, { headers: { "Content-Type": "image/png" } });
  if (path === "/api/beacons/feedback") return json({ id: nextId++ });
  if (path === "/api/well-diagnostics/config") return json({ ...retargetTo(data.diagnostics.wellDiagnostics, wellOr(q.get("well"))), isAdministrator: true, available: true });
  if (path === "/api/well-diagnostics/summarise") {
    const b = await body();
    const w = wellOr(b?.well ?? b?.wellName);
    const v = (p: string) => tagValue(`${w.name}.${p}`).d;
    return json({ reply: `${w.displayName}: motor at ${v("MotorFrequency")} Hz and ${v("MotorTemperature")} degF, intake pressure ${v("IntakePressure")} psi. Gas interference confidence ${v("GasInterferenceConfidence")} %, tubing leak ${v("TubingLeakConfidence")} %. No condition above its alert level; keep monitoring motor temperature. (Demo summary from mock data.)` });
  }
  if (path === "/api/shell/units") {
    if (method === "GET") return json(units);
    const b = await body();
    if (b?.types) units = { ...units, ...b };
    return json({ success: true });
  }
  if (path === "/api/shell/asset-properties") {
    const w = wellByName.get(resolveAsset(q.get("asset") ?? ""));
    if (!w) return json({ message: "not found" }, 404);
    const cats = [...new Set(catalog.map((c) => c.category))];
    const props = catalog.filter((c) => c.appliesTo === "all" || c.appliesTo === w.kind).map((c, i) => ({
      tag: `${w.name}.${c.name}`, name: c.name, category: c.category, categoryOrder: cats.indexOf(c.category) + 1, displayOrder: i + 1,
      description: c.description, source: /Rate|Cut/.test(c.name) ? "VFM" : c.category === "Analytics" ? "Analytics" : "SCADA", dataType: "Decimal",
      alarms: data.alarms.detectors.filter((d: Any) => d.watchingTags.includes(`${w.name}.${c.name}`)).length,
    }));
    return json({ asset: w.name, displayName: w.displayName, assetType: w.assetType, assetTypeId: w.assetTypeId, properties: props });
  }
  if (path === "/api/shell/plot-collections/groups") return json(["Engineers", "Operators", "Production"]);
  if (path === "/api/shell/plot-collections" && method === "GET") return json(plotCollections);
  if (path === "/api/shell/plot-collections" && method === "POST") {
    const b = await body();
    const id = b.id || Math.max(0, ...plotCollections.map((c) => c.id)) + 1;
    const saved = { ...b, id, owner: user(), modified: new Date().toISOString().slice(0, 19), isEditable: true, items: (b.items ?? []).map((i: Any) => ({ ...i, slideFrom: undefined, slideTo: undefined, resetKey: undefined, copyFrom: undefined })) };
    plotCollections = plotCollections.some((c) => c.id === id) ? plotCollections.map((c) => (c.id === id ? saved : c)) : [...plotCollections, saved];
    return json({ id, guid: b.guid });
  }
  if (path.startsWith("/api/shell/plot-collections/") && method === "DELETE") {
    const id = Number(path.split("/").pop());
    plotCollections = plotCollections.filter((c) => c.id !== id);
    return json({ success: true });
  }

  // --- diagnostics ---
  if (path === "/api/diagnostics/status") {
    const s = data.diagnostics.status;
    const jitter = (x: Any, k: number) => (x && typeof x.value === "number" ? { ...x, value: Number((x.value * (1 + 0.1 * Math.sin(Date.now() / 7000 + k))).toFixed(2)), displayValue: (x.value * (1 + 0.1 * Math.sin(Date.now() / 7000 + k))).toFixed(2), timeStamp: new Date().toISOString() } : x);
    return json({ ...s, user: user(), cpu: jitter(s.cpu, 1), memory: jitter(s.memory, 2) });
  }
  if (path === "/api/diagnostics/logs") return json(data.diagnostics.logs.filter((l: Any) => l.seq > Number(q.get("after") ?? 0)));
  if (path === "/api/diagnostics/datacenter") {
    const term = (q.get("q") ?? "").toLowerCase();
    const points = data.diagnostics.datacenter.filter((p: Any) => p.key.toLowerCase().includes(term));
    return json({ total: points.length, points });
  }
  if (path === "/api/diagnostics/status-message") return json({ value: `Rates calculation completed at ${new Date().toTimeString().slice(0, 5)}`, timeStamp: new Date().toISOString() });

  // --- setpoints / pump control ---
  if (path === "/api/setpoints/pump-control") {
    const w = wellOr(q.get("well"));
    const slot = (tag: string, label: string) => ({ tag: `${w.name}.${tag}`, label, writable: true });
    return json({
      well: w.name, title: `Pump controls for ${w.displayName} | ${w.name}`,
      slots: {
        pumpOn: slot("WellStart", "PumpOn/WellStart"), pumpOff: slot("WellStop", "PumpOff/WellStop"), frequency: slot("SetpointFrequency", "Frequency/SetpointFrequency"),
        remoteClear: slot("RemoteClear", "Remote Clear"), remoteLockout: slot("RemoteLockout", "Remote Lock Out"),
        pushFrequency: slot("PushFrequency", "Push update (Frequency)"), pushStartStop: slot("PushStartStop", "Push update (Start/Stop)"),
      },
      pumpOnWriteValue: 32, pumpOffWriteValue: 16, frequencyMultiplier: 0.1,
    });
  }
  if (path === "/api/setpoints") {
    const b = (await body()) ?? {};
    const w = wellOr(b.well);
    const p = profiles[w.name];
    let tag = `${w.name}.${b.slot ?? b.control ?? "Setpoint"}`, written: unknown = b.text ?? (b.on === undefined ? 1 : b.on ? 1 : 0);
    if (b.slot === "pumpOn" || b.slot === "pumpOff") {
      const on = b.slot === "pumpOn";
      p.Status = on ? 1 : 0;
      if (!on) Object.assign(p, { MotorFrequency: 0, MotorCurrent: 0, OilRate: 0, WaterRate: 0, LiquidRate: 0 });
      tag = `${w.name}.${on ? "WellStart" : "WellStop"}`;
      written = on ? 32 : 16;
    } else if (b.slot === "frequency" && b.text) {
      const f = Number(b.text);
      if (Number.isFinite(f) && f > 0) {
        const ratio = p.MotorFrequency ? f / p.MotorFrequency : 1;
        p.MotorFrequency = f;
        for (const k of ["OilRate", "WaterRate", "LiquidRate", "MotorCurrent"]) if (p[k]) p[k] = Number((p[k] * ratio).toFixed(1));
        p.Status = 1;
      }
      tag = `${w.name}.SetpointFrequency`;
    }
    return json({ success: true, confirmed: true, tag, written, readBack: written, message: null });
  }

  // --- lift reports ---
  if (path === "/api/lift-reports") return json(data.liftReports.reports);
  if (path === "/api/lift-reports/wells") {
    const pickW = (ws: Well[]) => ws.filter((w) => w.kind !== "nf").map((w) => ({ name: w.name, displayName: w.displayName }));
    return json({ areas: [{ name: A.region.name, displayName: A.region.displayName, wells: [] }, ...A.fields.map((f: Any) => ({ name: f.name, displayName: f.displayName, wells: pickW(wellsUnder(f.name)) }))], wells: pickW(wells) });
  }
  if (path === "/api/lift-reports/optimization/detail") {
    const b = await body();
    return json(data.liftReports.optimization[resolveAsset(b?.well ?? "")] ?? { latestWellTestDate: "1/1/0001 12:00:00 AM" });
  }
  const startJob = (files: string[], message: string, wellsIn: string[], summary: unknown = null) => {
    const id = `job${nextId++}`;
    const list = files.map((name, index) => ({ index, name, contentType: name.endsWith(".pdf") ? "application/pdf" : XLSX_MIME }));
    reportJobs.set(id, { files: list, message, summary, polls: 0, wells: wellsIn });
    return { id, status: "running", message: null, summary: null, files: [], zip: false };
  };
  if (path === "/api/lift-reports/analytics/pdf") {
    const id = `job${nextId++}`;
    reportJobs.set(id, { files: [{ index: 0, name: "Lift Analytics Report.pdf", contentType: "application/pdf" }], message: "", summary: null, polls: 1, wells: wells.map((w) => w.name) });
    return json({ id, status: "done", message: null, summary: null, files: reportJobs.get(id)!.files, zip: false });
  }
  if (path === "/api/lift-reports/optimization/export" || path.startsWith("/api/lift-reports/vfm/")) {
    const b = (await body()) ?? {};
    const ws: string[] = b.wells ?? [];
    if (path.endsWith("/export")) return json(startJob(ws.map((w) => `${w}.pdf`), "PDF files have been saved.", ws));
    if (path.endsWith("/consolidated")) return json(startJob(["VFM_Consolidated_Accuracy.xlsx"], `Excel export finished.\n\nConsolidated report created with ${ws.length} wells\n\nSaved wells:\n${ws.join(", ")}`, ws));
    const name = path.endsWith("/settings") ? (w: string) => `${w} VFM Review File.xlsx` : (w: string) => `${w}_Analysis.xlsx`;
    return json(startJob(ws.map(name), `Excel export finished.\n\nSaved for wells:\n${ws.join(", ")}`, ws, { saved: ws, noData: [], failed: [] }));
  }
  if ((m = /^\/api\/lift-reports\/jobs\/([^/]+)(?:\/files\/([^/]+))?$/.exec(path))) {
    const job = reportJobs.get(m[1]);
    if (!job) return json({ message: "Report not found." }, 404);
    const fileBytes = (f: { name: string }) => {
      const wn = job.wells.find((w) => f.name.startsWith(w)) ?? job.wells[0];
      const w = wellOr(wn);
      if (f.name.endsWith(".pdf")) {
        const o = data.liftReports.optimization[w.name] ?? {};
        return makePdf(f.name.replace(/\.pdf$/, ""), [
          `Well: ${w.name} (${w.displayName}), ${w.field}`, `Generated: ${new Date().toLocaleString()}`, " ",
          `Motor frequency: ${o.motorFrequency ?? "-"} Hz -> optimized ${o.optimizedFrequency ?? "-"} Hz`,
          `Intake pressure: ${o.intakePressure ?? "-"} psi`, `VFD opportunity: ${o.vfdOptimizedProductionOpportunity ?? "-"} bbl/d`,
          `Choke opportunity: ${o.chokeOptimizedProductionOpportunity ?? "-"} bbl/d`, " ", "SAMPLE REPORT - LIFT demo with mock data.",
        ]);
      }
      const rows = job.wells.map((wn2) => {
        const v = (p: string) => tagValue(`${resolveAsset(wn2)}.${p}`).d;
        return [wn2, v("OilRate"), v("CalculatedOilRate"), v("WaterRate"), v("CalculatedWaterRate"), v("WaterCut")];
      });
      return makeXlsx("VFM", ["Well", "Measured Oil", "VFM Oil", "Measured Water", "VFM Water", "Water Cut %"], rows);
    };
    if (m[2] !== undefined) {
      if (m[2] === "zip") return bytes(makeZip(job.files.map((f) => ({ name: f.name, data: fileBytes(f) }))), "application/zip");
      const f = job.files[Number(m[2])];
      return f ? bytes(fileBytes(f), f.contentType) : json({ message: "File not found." }, 404);
    }
    if (job.polls++ === 0) return json({ id: m[1], status: "running", message: null, summary: null, files: [], zip: false });
    return json({ id: m[1], status: "done", message: job.message, summary: job.summary, files: job.files, zip: job.files.length > 1 });
  }

  console.warn(`[LIFT demo] unmocked ${method} ${path}`);
  return json({ message: `unmocked ${method} ${path}` }, 404);
}

export const handlers = [http.all("*/api/*", ({ request }) => route(request))];
