import { describe, expect, it } from "vitest";
import type { Asset } from "@/enso/types";
import { AssetTypes, type AssetRelationship } from "../common/assets";
import { buildShifts, buildTree, nodeWells, oilRateDisplay, selectedTime, statusColor, statusDisplay, toInt32 } from "./wellstatus/wellStatusModel";
import { correspondingAsset, parseRealTimeTags } from "./realtime/RealTimeWellView";
import { parseTagList, wellsSummaryColumns } from "./valiant/columns";
import { valiantAlarmValue } from "./valiant/WellsSummaryView";
import { espPredictionTitle, fpiState, productionBars, pumpAge, pumpStateHighlight, runlifeColor, dataIntegrityColor, twoDigits } from "./prediction/espPredictionModel";
import { srpBars, srpIntegrityColor, srpTitle } from "./prediction/SrpSingleWellView";
import { statusText } from "./prediction/StatusMessageView";
import { progressColor, ringColor, RING_STOPS } from "@/components/enso/CircularBar";

const asset = (id: number, name: string, assetTypeId: number): Asset => ({ id, guid: null, name, displayName: name, assetTypeId, assetType: null, locationId: 0, description: null });
const rel = (id: number, parentAssetId: number, childAssetId: number, parentRelationshipId = 1): AssetRelationship => ({ id, parentAssetId, childAssetId, parentRelationshipId });

describe("Well Status tree (WellStatusViewModel.LoadAssetTreeHierarchy)", () => {
  const assets = [asset(1, "ROOT", AssetTypes.REGION), asset(2, "F1", AssetTypes.FIELD), asset(3, "W1", AssetTypes.ESP_WELL), asset(4, "W2", AssetTypes.SRP_WELL), asset(5, "W3", AssetTypes.ESP_WELL)];
  it("nests regions, counts wells, and drops a node's direct wells once it has child nodes", () => {
    const rels = [rel(1, 1, 5, 0), rel(2, 1, 2), rel(3, 2, 3), rel(4, 2, 4)];
    const tree = buildTree(assets, rels, (a) => a.name);
    expect(tree).toHaveLength(1);
    expect(tree[0].children.map((c) => c.asset.name)).toEqual(["F1"]);
    // W3 was added to ROOT before F1 existed, but ROOT has child nodes, so its wells are F1's.
    expect(nodeWells(tree[0])).toEqual(["W1", "W2"]);
  });
  it("Convert.ToInt32 rounds half to even", () => {
    expect(toInt32(0.5)).toBe(0);
    expect(toInt32(1.5)).toBe(2);
    expect(toInt32(-2.6)).toBe(-3);
    expect(toInt32(true)).toBe(1);
  });
  it("StatusDataScheme display and colours; -1 is UNKNOWN orange", () => {
    expect(statusDisplay(1)).toBe("UP");
    expect(statusDisplay(-1)).toBe("UNKNOWN");
    expect(statusColor(-1)).toBe("hsl(var(--status-comm))");
    expect(statusColor(7)).toBe("hsl(var(--foreground))");
    expect(oilRateDisplay(-1)).toBe("UNKNOWN");
    expect(oilRateDisplay(12.345)).toBe("12.35");
  });
  it("time options", () => {
    const now = new Date(2026, 9, 9, 12, 0);
    expect(selectedTime(1, now, now).getHours()).toBe(0);
    expect(selectedTime(3, now, now).getDate()).toBe(7);
  });
  it("BuildShiftsLift: current shift then previous ones", () => {
    const now = new Date(2026, 9, 9, 13, 30);
    const s = buildShifts("0600", 8, 3, now);
    expect(s.map((x) => x.displayName)).toEqual(["Current Shift", "Previous Shift 1", "Previous Shift 2"]);
    expect(s[0].start.getHours()).toBe(6);
    expect(s[1].start.getHours()).toBe(22);
    expect(buildShifts(null, 8, 3, now)).toEqual([]);
  });
});

describe("Real Time summary", () => {
  it("splits RealTimeViewColumnTags on ';'", () => {
    expect(parseRealTimeTags(" A.X ; A.Y")).toEqual(["A.X", "A.Y"]);
    expect(parseRealTimeTags("")).toEqual([]);
  });
  it("GetCorrespondingAsset: same type → the well, else its child of the device's type", () => {
    const assets = [asset(1, "TPL", AssetTypes.ESP_WELL), asset(2, "TPLMOTOR", AssetTypes.ESP_MOTOR), asset(3, "W", AssetTypes.ESP_WELL), asset(4, "WMOTOR", AssetTypes.ESP_MOTOR)];
    const rels = [rel(1, 3, 4)];
    expect(correspondingAsset(assets, rels, assets[2], "TPL")?.name).toBe("W");
    expect(correspondingAsset(assets, rels, assets[2], "TPLMOTOR")?.name).toBe("WMOTOR");
    expect(correspondingAsset(assets, rels, assets[2], "UNKNOWN")).toBeNull();
  });
});

describe("Valiant", () => {
  it("parses the tag lists and keeps the first of duplicate points", () => {
    expect(parseTagList("OP.Count;Wells,OP.Oil;Oil,OP2.Oil;x").map((c) => c.key)).toEqual(["Count", "Oil"]);
  });
  it("Wells Summary: Alarm mapping then Additional Columns, in mapping order", () => {
    const cols = wellsSummaryColumns(
      [
        { variableName: "Additional Columns", defaultValue: "W.A;a", tagName: null } as never,
        { variableName: "Alarm", defaultValue: "", tagName: "W.ProductionAlarm" } as never,
      ],
      "Alarm",
      "Additional Columns",
    );
    expect(cols.map((c) => c.key)).toEqual(["A", "W.ProductionAlarm"]);
  });
  it("GetAlarmValue", () => {
    expect([1, -3, -2, 0, 5].map(valiantAlarmValue)).toEqual(["Up", "Failed", "Down", "Down", "Down"]);
  });
});

describe("ESP Prediction", () => {
  it("title", () => {
    expect(espPredictionTitle("W1", "Well 1")).toBe("Well 1   |   W1   |   Electrical Submersible Pump Well View");
    expect(espPredictionTitle("", "")).toBe("Electrical Submersible Pump Well View");
  });
  it("FPI states and ring colours", () => {
    expect([0, 0.5, 0.85, -1].map(fpiState)).toEqual(["ok", "warning", "failure", "failure"]);
    expect([90, 70, 65].map(dataIntegrityColor)).toEqual(["Green", "Yellow", "Red"]);
    expect([180, 91, 90].map(runlifeColor)).toEqual(["Green", "Yellow", "Red"]);
    expect(twoDigits(5)).toBe("05");
  });
  it("production bars follow the WPF arithmetic", () => {
    const b = productionBars({ chokeEnabled: 1, oil: 100, water: 50, vfdOilOpp: -10, chokeOilOpp: 20, vfdWaterOpp: 5, chokeWaterOpp: -4 });
    expect(b.categories).toEqual(["Well Test", "Choke Optimization", "VFD Optimization"]);
    expect(b.oil).toEqual([100, 100, 110]); // VFD = oil + choke opportunity − |vfd opportunity|
    expect(b.opportunity).toEqual([0, 20, 0]);
    expect(b.water).toEqual([50, 46, 46]);
    expect(b.additionalWater).toEqual([0, 4, 5]);
    const hidden = productionBars({ chokeEnabled: 0, oil: 100, water: null, vfdOilOpp: 10, chokeOilOpp: 20, vfdWaterOpp: null, chokeWaterOpp: null });
    expect(hidden.categories).toEqual(["Well Test", "VFD Optimization"]);
    expect(hidden.oil).toEqual([100, 100]);
    expect(hidden.water).toEqual([0, 0]);
  });
  it("pump state highlight and age", () => {
    expect(pumpStateHighlight(1)).toBe("max");
    expect(pumpStateHighlight("False")).toBe("efficiency");
    expect(pumpStateHighlight(null)).toBeNull();
    expect(pumpAge(new Date(2025, 9, 9), new Date(2026, 9, 9))).toBe("1.0 years");
    expect(pumpAge(new Date("0001-01-01T00:00:00Z"))).toBeNull();
  });
  it("status message export text", () => {
    const t = statusText({ found: true, title: "T", inputValues: [{ name: "a", value: "1", isValid: true }], outputValues: [], otherMessages: ["m"] });
    expect(t.split("\r\n")[0]).toBe("T");
    expect(t).toContain("Input Values");
    expect(t).toContain("a: 1");
    expect(t.trim().endsWith("m")).toBe(true);
  });
});

describe("SRP single well", () => {
  it("title, integrity colour and bars", () => {
    expect(srpTitle("S1")).toBe("Sucker Rod Pump Well View (S1)");
    expect([85, 70, 69].map(srpIntegrityColor)).toEqual(["Green", "Yellow", "Red"]);
    const b = srpBars({ oil: 100, calcOil: 90, oilOpp: -10, water: 40, calcWater: 35, waterOpp: 5 });
    expect(b.oil).toEqual([100, 90, 90]);
    expect(b.opportunity).toEqual([0, 0, 10]);
    expect(b.water).toEqual([40, 35, 40]);
    expect(b.additionalWater).toEqual([0, 0, 5]);
  });
});

describe("radial chart colours", () => {
  it("GradientLabel picks the last stop at or below the progress", () => {
    expect(progressColor(0, RING_STOPS)).toBe("hsl(var(--warning))");
    expect(progressColor(65, RING_STOPS)).toBe("hsl(var(--info))");
    expect(progressColor(95, RING_STOPS)).toBe("hsl(var(--primary))");
  });
  it("maps the view models' colour names to theme tokens", () => {
    expect(ringColor("Green")).toBe("hsl(var(--success))");
    expect(ringColor("Red")).toBe("hsl(var(--danger))");
    expect(ringColor("#123456")).toBe("#123456");
  });
});
