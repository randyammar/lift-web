import { describe, expect, it } from "vitest";
import { newAlarmCount, type Beacon } from "../shellTools/model";
import { shortDateTime, trendActionArgs } from "../shellTools/beaconActions";
import { DDT_RECOMMENDATIONS, buildArchivedTable, displayTable, gridTime, initialRange, normalizeColumnName, sliceRange, summarisePrompt, topContributors } from "./model";

const T = (h: number) => new Date(2026, 9, 9, h, 0, 0).getTime();

describe("Well Diagnostics", () => {
  it("starts five minutes after the alarm, a week back (ten minutes for a CTRL + click)", () => {
    const alarm = new Date(2026, 9, 9, 9, 15);
    expect(initialRange(alarm, false)).toEqual({ from: new Date(2026, 9, 2, 9, 20), to: new Date(2026, 9, 9, 9, 20) });
    expect(initialRange(alarm, true)).toEqual({ from: new Date(2026, 9, 9, 9, 10), to: new Date(2026, 9, 9, 9, 20) });
    const now = new Date(2026, 9, 9, 12);
    expect(sliceRange("6 hours", now)).toEqual({ from: new Date(2026, 9, 9, 6), to: now });
    expect(sliceRange("1 month", now)?.from).toEqual(new Date(2026, 8, 9, 12));
    expect(sliceRange("Custom", now)).toBeNull();
  });

  it("builds one row per timestamp and drops times whose FPIndicator came first as 0", () => {
    const rows = buildArchivedTable(["W.FPIndicator", "W.GasInterferenceConfidence"], {
      "W.FPIndicator": [
        [T(3), 0.9],
        [T(2), 0],
        [T(1), 0.5],
      ],
      "W.GasInterferenceConfidence": [
        [T(3), 0.4],
        [T(2), 0.7],
        [T(0), 0.1],
      ],
    });
    expect(rows.map((r) => [r.timestamp, ...r.values])).toEqual([
      [T(3), 0.9, 0.4],
      [T(1), 0.5, null],
      [T(0), null, 0.1],
    ]);
  });

  it("shows non-administrators Timestamp, the first measure and the top three contributors", () => {
    const columns = ["FPIndicator", "Gas", "TubingObstruction", "TubingLeak", "Intake", "Motor", "Cable"].map((t) => ({ tag: `W.${t}`, header: `W\n${t}` }));
    const rows = [
      { timestamp: T(1), values: [0.9, 0.1, 0.5, 0, 0.8, 0.3, 0] },
      { timestamp: T(2), values: [0.7, 0.3, 0.5, 0, 0.6, null, 0] },
    ];
    expect(topContributors(rows, 8)).toEqual([4, 2, 5]); // Intake 0.7, TubingObstruction 0.5, Motor 0.3
    const display = displayTable(rows, columns, false);
    expect(display.kind === "rows" && display.columns.map((c) => c.tag)).toEqual(["W.FPIndicator", "W.Intake", "W.TubingObstruction", "W.Motor"]);
    expect(display.kind === "rows" && display.rows.map((r) => r.timestamp)).toEqual([T(2), T(1)]);
    expect(displayTable(rows, columns, true).kind === "rows" && (displayTable(rows, columns, true) as { columns: unknown[] }).columns).toHaveLength(7);
    expect(displayTable([{ timestamp: T(1), values: [0.9, 0, 0, 0, 0, 0, 0] }], columns, false)).toEqual({ kind: "noContributors" });
  });

  it("finds recommendations by the header's last line, as NormalizeColumnName does", () => {
    expect(normalizeColumnName("WELL-A\nTubingLeakConfidence")).toBe("TubingLeakConfidence");
    expect(normalizeColumnName("WELL-A\nTubingLeakConfidence\n(%)")).toBe("(%)");
    expect(DDT_RECOMMENDATIONS.TubingLeakConfidence.scenario).toBe("Tubing Leak");
    expect(DDT_RECOMMENDATIONS.MotorOverheatingConditionIndex.actions).toHaveLength(3);
    expect(gridTime(new Date(2026, 9, 9, 13, 5, 7).getTime())).toBe("10/09/2026 01:05:07 PM");
  });

  it("writes the Summarise prompt from the archived rows", () => {
    const prompt = summarisePrompt([{ timestamp: new Date(2026, 9, 9, 9, 5, 0).getTime(), values: [0.82, 0.65, 0, 0.123, null, 0, 0] }], "Well A");
    expect(prompt).toContain("Well: Well A\r\nTimestamp: 10/9/2026 9:05:00 AM\r\nMessage: Failure is imminent or may have already occurred\r\nDetails: 65% confidence for Gas Interference, 12% confidence for Tubing Leak");
    expect(prompt.startsWith("Imagine a model that spits out a natural language interpretation of the following FPI (Failure prediction) events:\r\n                Well:")).toBe(true);
    expect(summarisePrompt([{ timestamp: 0, values: [0.1] }], null)).toContain("Message: Field verification is required\r\nDetails: No significant failure modes detected");
  });
});

describe("Beacon event actions", () => {
  it("opens the trend action's tags a month either side of the beacon", () => {
    const args = trendActionArgs({ tagName: "WELL-A.FPIndicator", timestamp: "2026-10-09T09:15:00" }, "MotorTemperature,IntakePressure");
    expect(args.tags).toEqual(["WELL-A.MotorTemperature", "WELL-A.IntakePressure"]);
    expect(args.title).toBe("Trend for WELL-A over 9/9/2026 9:15 AM - 11/9/2026 9:15 AM");
    expect(shortDateTime(new Date(2026, 0, 2, 0, 7))).toBe("1/2/2026 12:07 AM");
  });

  it("counts changed beacons the filtered grid doesn't hold as new alarms", () => {
    const b = (tagName: string, timestamp: string) => ({ tagName, timestamp }) as Beacon;
    const previous = new Map([
      ["A.x", "t1"],
      ["B.x", "t1"],
    ]);
    expect(newAlarmCount(previous, [b("A.x", "t1"), b("B.x", "t2"), b("C.x", "t1")], [b("A.x", "t1"), b("B.x", "t1")])).toBe(1);
  });
});
