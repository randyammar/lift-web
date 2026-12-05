import { describe, expect, it } from "vitest";
import {
  alarmIconFor,
  assetPropertiesDescription,
  assetPropertiesTitle,
  assetTrendsTitle,
  beaconAssetPayload,
  beaconHistoryPayload,
  canvasSize,
  changedUnits,
  filterPlotCollections,
  filterUnitTypes,
  gapMinutes,
  historyHeader,
  historyRows,
  intervalRange,
  nextPage,
  previousPage,
  severityCounts,
  showingMessage,
  type Beacon,
  type PlotCollection,
} from "./model";

describe("Alarm indicator (AlarmIndicatorContentTemplateSelector)", () => {
  it("picks the icon of the highest severity", () => {
    expect(alarmIconFor(0)).toBe("/lift/icons/alarms.png");
    expect(alarmIconFor(1)).toBe("/lift/icons/Alarms-cyan.png");
    expect(alarmIconFor(2)).toBe("/lift/icons/alarms-yellow.png");
    expect(alarmIconFor(3)).toBe("/lift/icons/alarms-orange.png");
    expect(alarmIconFor(4)).toBe("/lift/icons/alarms.png"); // the red icon flashes over it
    expect(alarmIconFor(9)).toBe("/lift/icons/alarms.png");
  });
});

describe("Beacons (ActivatedBeaconViewModel2)", () => {
  const b = (severity: number) => ({ severity }) as Beacon;
  it("counts the total and each level, highest first", () => {
    const c = severityCounts([b(4), b(2), b(2), b(0)]);
    expect(c.total).toBe(4);
    expect(c.byLevel).toEqual([
      { level: 4, count: 1 },
      { level: 3, count: 0 },
      { level: 2, count: 2 },
      { level: 1, count: 0 },
      { level: 0, count: 1 },
    ]);
  });
  it("pages wrap around", () => {
    expect(nextPage(1, 3)).toBe(2);
    expect(nextPage(3, 3)).toBe(1);
    expect(previousPage(2, 3)).toBe(1);
    expect(previousPage(1, 3)).toBe(3);
  });
  it("words the result message", () => {
    expect(showingMessage(50, 120)).toBe("Showing 50 of 120 Records!");
  });
  it("builds the payloads the dashboard and the asset actions open the view with", () => {
    const p = beaconHistoryPayload({ from: new Date("2026-10-01T00:00:00Z"), to: new Date("2026-10-31T23:59:59Z") });
    expect(p).toMatchObject({ tab: "history", both: "1", levels: "all" });
    expect(beaconAssetPayload("WELL-A")).toEqual({ tab: "alarms", asset: "WELL-A" });
    expect(beaconAssetPayload("WELL-A", true)).toEqual({ tab: "history", asset: "WELL-A" });
  });
});

describe("Tag History (TagHistoryViewModel)", () => {
  const now = new Date(2026, 9, 10, 12, 0, 0);
  it("ends every fixed interval now", () => {
    expect(intervalRange("TwoHours", now)).toEqual({ from: new Date(2026, 9, 10, 10, 0, 0), to: now });
    expect(intervalRange("Day", now)?.from).toEqual(new Date(2026, 9, 9, 12, 0, 0));
    expect(intervalRange("Week", now)?.from).toEqual(new Date(2026, 9, 3, 12, 0, 0));
    expect(intervalRange("Month", now)?.from).toEqual(new Date(2026, 8, 10, 12, 0, 0));
    expect(intervalRange("Custom", now)).toBeNull();
  });
  it("maps the gap resolution to minutes (Custom uses the box)", () => {
    expect([gapMinutes("All"), gapMinutes("OneMin"), gapMinutes("FifteenMin"), gapMinutes("OneHour"), gapMinutes("TwentyFourHours"), gapMinutes("Custom")]).toEqual([0, 1, 15, 60, 1440, null]);
  });
  it("heads each column device / tag / (unit)", () => {
    expect(historyHeader("WELL-A.MotorFrequency", "Hz")).toBe("WELL-A\nMotorFrequency\n(Hz)");
    expect(historyHeader("WELL-A.Status.State", "")).toBe("WELL-A\nStatus.State");
  });
  it("merges tags by timestamp, newest first", () => {
    const rows = historyRows({ "A.x": [[1000, 1], [2000, 2]], "A.y": [[2000, 20], [3000, 30]] }, ["A.x", "A.y"]);
    expect(rows.map((r) => r.ts)).toEqual([3000, 2000, 1000]);
    expect(rows[1].values).toEqual([2, 20]);
    expect(rows[0].values).toEqual([undefined, 30]);
  });
});

describe("Units selector (UserUnitSelector)", () => {
  const rows = [
    { unitType: "Pressure", unit: "psi", units: ["psi", "kPa"] },
    { unitType: "Temperature", unit: "F", units: ["F", "C"] },
  ];
  it("filters unit types by text", () => {
    expect(filterUnitTypes(rows, "press").map((r) => r.unitType)).toEqual(["Pressure"]);
    expect(filterUnitTypes(rows, "")).toHaveLength(2);
  });
  it("saves only the changed types", () => {
    expect(changedUnits(rows, { Pressure: "kPa", Temperature: "F" })).toEqual({ Pressure: "kPa" });
    expect(changedUnits(rows, { Pressure: "psi", Temperature: "F" })).toEqual({});
  });
});

describe("Asset properties / trends titles", () => {
  it("builds the Title and the description", () => {
    expect(assetPropertiesTitle("WELL-A", "Well A")).toBe("Well A   |   WELL-A   |   Properties");
    expect(assetPropertiesTitle(null, null)).toBe("Properties");
    expect(assetPropertiesDescription("WELL-A", "ESP Well")).toBe("Properties for WELL-A (ESP Well)");
    expect(assetPropertiesDescription("WELL-A", null)).toBe("Properties");
    expect(assetTrendsTitle("WELL-A", "Well A")).toBe("Well A   |   WELL-A   |   Asset Trends");
    expect(assetTrendsTitle("WELL-A", "WELL-A")).toBe("WELL-A   |   Asset Trends");
    expect(assetTrendsTitle("", null)).toBe("Asset Trends");
  });
});

describe("Plot collections", () => {
  const c = (name: string, description: string | null) => ({ name, description, items: [] }) as unknown as PlotCollection;
  it("searches name and description", () => {
    const list = [c("Daily", "morning round"), c("Pumps", null)];
    expect(filterPlotCollections(list, "round")).toHaveLength(1);
    expect(filterPlotCollections(list, "PUMP")).toHaveLength(1);
    expect(filterPlotCollections(list, " ")).toHaveLength(2);
  });
  it("sizes the canvas to its furthest chart", () => {
    expect(canvasSize([{ left: 0, top: 0, width: 400, height: 300 }, { left: 410, top: 20, width: 500, height: 200 }] as never)).toEqual({ width: 910, height: 300 });
    expect(canvasSize([])).toEqual({ width: 0, height: 0 });
  });
});

describe("detector editing", () => {
  it("duplicate names: WPF lower-cases the existing names only", async () => {
    const { detectorNameTaken } = await import("./model");
    expect(detectorNameTaken(["High Motor Temp"], "high motor temp")).toBe(true);
    expect(detectorNameTaken(["High Motor Temp"], " high motor temp ")).toBe(true);
    expect(detectorNameTaken(["High Motor Temp"], "High Motor Temp")).toBe(false);
  });
  it("a new detector starts with the first type, enabled, no data points", async () => {
    const { newDetectorDefaults } = await import("./model");
    const d = newDetectorDefaults({ types: [{ id: 1, name: "High", upperLimit: true, lowerLimit: false }], severities: [], dataPoints: [], readOnly: false });
    expect(d).toMatchObject({ type: "High", name: "", isEnabled: true, dataPoints: [] });
  });
});
