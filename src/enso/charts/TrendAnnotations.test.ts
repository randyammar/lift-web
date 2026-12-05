import { describe, expect, it } from "vitest";
import { devicesOf, groupAnnotations, isDeviceUp } from "./TrendAnnotations";

describe("EnsoTrend.IsUp (device status indicator)", () => {
  it("compares a decimal point with the configured operator and value", () => {
    expect(isDeviceUp({ conditionalOperator: "GreaterThan", conditionalValue: "10" }, 12.5, "Decimal")).toBe(true);
    expect(isDeviceUp({ conditionalOperator: "GreaterThan", conditionalValue: "10" }, 9, "Decimal")).toBe(false);
    expect(isDeviceUp({ conditionalOperator: "Equals", conditionalValue: "1" }, 1, "Decimal")).toBe(true);
  });
  it("needs an integer for a numeric point and the same boolean for a boolean point", () => {
    expect(isDeviceUp({ conditionalOperator: "LessThanOrEqualTo", conditionalValue: "3" }, 3, "Numeric")).toBe(true);
    expect(isDeviceUp({ conditionalOperator: "Equals", conditionalValue: "3" }, 3.5, "Numeric")).toBe(false);
    expect(isDeviceUp({ conditionalOperator: "Equals", conditionalValue: "True" }, true, "Boolean")).toBe(true);
    expect(isDeviceUp({ conditionalOperator: "Equals", conditionalValue: "True" }, false, "Boolean")).toBe(false);
  });
  it("is down for strings, unparsable conditions or no configuration", () => {
    expect(isDeviceUp({ conditionalOperator: "Equals", conditionalValue: "On" }, "On", "String")).toBe(false);
    expect(isDeviceUp({ conditionalOperator: "Equals", conditionalValue: "x" }, 1, "Decimal")).toBe(false);
    expect(isDeviceUp(undefined, 1, "Decimal")).toBe(false);
  });
});

describe("trend annotations", () => {
  it("groups the comments of one point of one tag into one marker", () => {
    const markers = groupAnnotations([
      { tagName: "W.A", value: 1.5, timeStampMs: 1000, user: "a", message: "one" },
      { tagName: "W.A", value: 1.5, timeStampMs: 1000, user: "b", message: "two" },
      { tagName: "W.B", value: 1.5, timeStampMs: 1000, user: "a", message: "three" },
    ]);
    expect(markers.map((m) => [m.tagName, m.comments.length])).toEqual([
      ["W.A", 2],
      ["W.B", 1],
    ]);
  });
  it("takes each tag's device for the recorded events", () => {
    expect(devicesOf(["WELL-A.FPI", "WELL-A.Rate", "WELL-B.FPI"])).toEqual(["WELL-A", "WELL-B"]);
  });
});
