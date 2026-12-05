import { describe, expect, it } from "vitest";
import {
  addWells,
  analyticsTags,
  applyToCharts,
  consolidatedSearchEnabled,
  fmt,
  initialSelection,
  isWellFilterSet,
  lastWeek,
  proposalDateText,
  proposalWells,
  sliceHours,
  updateInterval,
  type AreaRef,
  type ProposalValues,
} from "./model";

const lists = {
  lift: [
    { key: "AnalyticsReport", name: "Analytics Report" },
    { key: "OptimizationReport", name: "Optimization Report" },
  ],
  vfm: [{ key: "SettingsAccuracyReport", name: "VFM - Settings Accuracy Report" }],
};
const A = { name: "WELL-A", displayName: "Well A" };
const B = { name: "WELL-B", displayName: "Well B" };
const field: AreaRef = { name: "FIELD-1", displayName: "Field 1", wells: [A, B] };

describe("reports list", () => {
  it("opens the payload's report on its tab", () => {
    expect(initialSelection(lists, "Optimization Report")).toEqual({ tab: "Lift Reports", report: lists.lift[1] });
    expect(initialSelection(lists, "VFM - Settings Accuracy Report")).toEqual({ tab: "VFM Reports", report: lists.vfm[0] });
  });
  it("defaults to Lift Reports, or VFM Reports when there are no lift reports", () => {
    expect(initialSelection(lists, null).tab).toBe("Lift Reports");
    expect(initialSelection({ lift: [], vfm: lists.vfm }, "Unknown").tab).toBe("VFM Reports");
    expect(initialSelection({ lift: [], vfm: [] }).tab).toBe("Lift Reports");
  });
});

describe("analytics report", () => {
  const now = new Date(2026, 9, 10, 12, 0, 0);
  const prev = { from: new Date(2026, 0, 1), to: new Date(2026, 0, 2) };
  it("UpdateInterval handles 1 h / 6 h / 24 h / 1 week / 1 month / 1 year", () => {
    expect(updateInterval("1 month", now, prev)).toEqual({ from: new Date(2026, 8, 10, 12, 0, 0), to: now, customEnabled: false });
    expect(updateInterval("6 hours", now, prev).from).toEqual(new Date(2026, 9, 10, 6, 0, 0));
    expect(updateInterval("1 week", now, prev).from).toEqual(new Date(2026, 9, 3, 12, 0, 0));
    expect(updateInterval("1 year", now, prev).from).toEqual(new Date(2025, 9, 10, 12, 0, 0));
  });
  it("every other option enables the pickers and keeps their dates (WPF switch default)", () => {
    for (const o of ["12 hours", "3 months", "6 months", "Custom"] as const) expect(updateInterval(o, now, prev)).toEqual({ ...prev, customEnabled: true });
  });
  it("each well charts its seven ESP tags", () => {
    expect(analyticsTags("W1")).toBe("W1.FPIndicator, W1.CurrentPhaseA, W1.IntakePressure, W1.MotorTemperature, W1.DownstreamPressure, W1.WellHeadPressure, W1.MotorFrequency");
  });
  it("Add appends once per well; area wells start live-only; not appending replaces", () => {
    const from = new Date(1);
    const to = new Date(2);
    let charts = addWells([], { area: null, picked: [A], append: true, slice: "1 week", from, to });
    charts = addWells(charts, { area: field, picked: [A], append: true, slice: "1 week", from, to });
    expect(charts.map((c) => [c.well.name, c.slice])).toEqual([
      ["WELL-A", "1 week"],
      ["WELL-B", "Default"],
    ]);
    expect(sliceHours("Default")).toBe(0);
    expect(addWells(charts, { area: null, picked: [B], append: false, slice: "1 hour", from, to }).map((c) => c.well.name)).toEqual(["WELL-B"]);
  });
  it("Apply gives every chart the slice and range and reloads it", () => {
    const charts = addWells([], { area: field, picked: [], append: true, slice: "1 hour", from: new Date(0), to: new Date(0) });
    const applied = applyToCharts(charts, "Custom", new Date(5), new Date(6));
    expect(applied.every((c) => c.slice === "Custom" && c.from.getTime() === 5 && c.to.getTime() === 6 && c.key === 1)).toBe(true);
  });
});

describe("optimization proposal", () => {
  it("Generate needs an area or wells; picked wells win over the area", () => {
    expect(isWellFilterSet(null, [])).toBe(false);
    expect(isWellFilterSet(field, [])).toBe(true);
    expect(proposalWells(field, [B])).toEqual([B]);
    expect(proposalWells(field, [])).toEqual([A, B]);
    expect(proposalWells(null, [])).toEqual([]);
  });
  it("values use the XAML StringFormats; missing ones show 0 like the unset double", () => {
    const v = { staticPressure: 2450.4, motorFrequency: 52.345, gvfAtIntake: 0.12345, velocity: 1234.56, latestWellTestDate: "" } as ProposalValues;
    expect(fmt(v, "staticPressure", "#,##0")).toBe("2,450");
    expect(fmt(v, "motorFrequency", "0.00")).toBe("52.35");
    expect(fmt(v, "gvfAtIntake", "0.###")).toBe("0.123");
    expect(fmt(v, "velocity", "#,##0.0")).toBe("1,234.6");
    expect(fmt(v, "absent", "#,##0")).toBe("0");
  });
  it("proposal date is MM-dd-yyyy", () => {
    expect(proposalDateText(new Date(2026, 0, 5))).toBe("01-05-2026");
  });
});

describe("VFM reports", () => {
  it("default range is the last 7 days", () => {
    const r = lastWeek(new Date(2026, 9, 10, 9));
    expect(r.from).toEqual(new Date(2026, 9, 3, 9));
    expect(r.to).toEqual(new Date(2026, 9, 10, 9));
  });
  it("Consolidated is enabled for a valid range only", () => {
    expect(consolidatedSearchEnabled(new Date(1), new Date(1))).toBe(true);
    expect(consolidatedSearchEnabled(new Date(2), new Date(1))).toBe(false);
    expect(consolidatedSearchEnabled(null, new Date(1))).toBe(false);
  });
});
