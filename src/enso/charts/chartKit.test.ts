import { describe, expect, it } from "vitest";
import { tagLimitRange, xAxisTitle, yAxisTitle } from "./chartKit";
import type { TagDescription } from "../types";

describe("tagLimitRange (EnsoNumericAxis from tag limits)", () => {
  it("spans the tag's Min / Max while values stay inside", () => {
    expect(tagLimitRange(0, 100, 42)).toEqual([0, 100]);
    expect(tagLimitRange("0", "2048", undefined)).toEqual([0, 2048]);
  });
  it("pushes an end a quarter past a value outside it, and keeps it", () => {
    const wider = tagLimitRange(0, 100, 120);
    expect(wider).toEqual([0, 150]);
    expect(tagLimitRange(0, 100, 50, wider)).toBe(wider);
    expect(tagLimitRange(10, 100, 8)).toEqual([6, 100]);
  });
  it("leaves the axis auto-ranged without numeric limits", () => {
    expect(tagLimitRange(null, 100, 5)).toBeUndefined();
    expect(tagLimitRange(0, "n/a", 5)).toBeUndefined();
  });
});

const point = (unitType: string | null, unit: string | null) => ({ key: "W.T", unitType, unit }) as TagDescription;

describe("yAxisTitle (EnsoNumericAxis.GetYAxisTitle)", () => {
  it("uses the configured AxisTitle with the user's unit for the unit type", () => {
    expect(yAxisTitle("Head", point("Length", "m"), { Length: "ft" })).toBe("Head (ft)");
    expect(yAxisTitle("Power", point("Power", "hp"), {})).toBe("Power (hp)");
  });
  it("falls back to the unit type, and to the configured title alone for an unknown tag", () => {
    expect(yAxisTitle("", point("Pressure", "psi"), {})).toBe("Pressure (psi)");
    expect(yAxisTitle("Efficiency", null, {})).toBe("Efficiency");
    expect(yAxisTitle(undefined, point("None", null), {})).toBe("None");
  });
});

describe("xAxisTitle (EnsoPlot.GetXAxisTitle)", () => {
  it("uses the chart AxisTitle with the user's unit when the point has a unit", () => {
    expect(xAxisTitle("W.Rate", "Rate", point("LiquidVolumeRate", "bpd"), { LiquidVolumeRate: "bpd" })).toBe("Rate (bpd)");
    expect(xAxisTitle("W.Rate", "Rate", point("LiquidVolumeRate", null), { LiquidVolumeRate: "bpd" })).toBe("Rate");
  });
  it("falls back to the unit type; an unknown tag shows its name unless a title is configured", () => {
    expect(xAxisTitle("W.Rate", "", point("LiquidVolumeRate", "bpd"), {})).toBe("LiquidVolumeRate (bpd)");
    expect(xAxisTitle("W.Rate", "", null, {})).toBe("W.Rate");
    expect(xAxisTitle("W.Rate", "Rate", null, {})).toBe("");
    expect(xAxisTitle("W.Rate", "Rate", undefined, {})).toBe("");
  });
});
