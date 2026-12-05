import { describe, expect, it } from "vitest";
import { parseFpiAlarmsByMonth } from "./fpiAlarms";

const months = ["5", "6", "7", "8", "9", "10"];
const empty = Array.from({ length: 6 }, () => "0");

describe("parseFpiAlarmsByMonth (DashboardViewModelV2 FPI array)", () => {
  it("reads months, per-level counts and the wells with their alarm times", () => {
    const level1 = ["2;W-1;W-2;2026-05-01 10:00;2026-05-02 11:00", "0", "1;W-3;2026-07-04 09:30", "0", "0", "0"];
    const parsed = parseFpiAlarmsByMonth([...months, ...level1, ...empty, ...empty, ...empty])!;
    expect(parsed.months).toEqual([5, 6, 7, 8, 9, 10]);
    expect(parsed.levels[0].counts).toEqual([2, 0, 1, 0, 0, 0]);
    expect(parsed.levels[0].wells[0]).toEqual([
      { wellName: "W-1", alarmTimeStamp: "2026-05-01 10:00" },
      { wellName: "W-2", alarmTimeStamp: "2026-05-02 11:00" },
    ]);
    expect(parsed.levels[0].wells[2]).toEqual([{ wellName: "W-3", alarmTimeStamp: "2026-07-04 09:30" }]);
    expect(parsed.levels[3].counts).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it("ignores values that are not the 30-entry array", () => {
    expect(parseFpiAlarmsByMonth(undefined)).toBeNull();
    expect(parseFpiAlarmsByMonth("1;2;3")).toBeNull();
    expect(parseFpiAlarmsByMonth(months)).toBeNull();
  });
});
