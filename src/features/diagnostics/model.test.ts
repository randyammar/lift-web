import { describe, expect, it } from "vitest";
import { liveDataCenterRow, logTone, MAX_LOG_COUNT, mergeLogs, validatePassword, type DataCenterRow, type LogEntry } from "./model";

const log = (seq: number): LogEntry => ({
  seq,
  timeStamp: "",
  level: "INFO",
  loggerName: "x",
  renderedMessage: `m${seq}`,
  threadName: null,
  exception: null,
});

describe("diagnostics", () => {
  it("logs: newest first, at most 1000 kept", () => {
    expect(mergeLogs([log(1)], [log(2), log(3)]).map((l) => l.seq)).toEqual([3, 2, 1]);
    const many = Array.from({ length: 1200 }, (_, i) => log(i + 1));
    const merged = mergeLogs([], many);
    expect(merged).toHaveLength(MAX_LOG_COUNT);
    expect(merged[0].seq).toBe(1200);
  });
  it("log rows take EventTypeToBackgroundColorConverter's level colours", () => {
    expect(logTone("ERROR")).toBe("error");
    expect(["CRITICAL", "EMERGENCY", "FATAL"].map(logTone)).toEqual(["fatal", "fatal", "fatal"]);
    expect(["ALERT", "WARN"].map(logTone)).toEqual(["warn", "warn"]);
    expect(["INFO", "DEBUG", "NOTICE", "", null].map(logTone)).toEqual([null, null, null, null, null]);
  });
  it("password rules are WPF's LocallyValidatePassword", () => {
    expect(validatePassword("", "a", "a")).toBe("Please enter your old password once and your new password twice.");
    expect(validatePassword("Old1pass", "Newpass1", "Newpass2")).toMatch(/do not match/);
    expect(validatePassword("Same1pass", "Same1pass", "Same1pass")).toBe("Please enter a new different password.");
    expect(validatePassword("Old1pass", "newpass1", "newpass1")).toMatch(/^Invalid Password/);
    expect(validatePassword("Old1pass", "Newpass", "Newpass")).toMatch(/^Invalid Password/);
    expect(validatePassword("Old1pass", "Newpass1", "Newpass1")).toBeNull();
    expect(validatePassword("Old1pass", "Ünewpass1", "Ünewpass1")).toBeNull(); // char.IsUpper is Unicode
  });
});

describe("liveDataCenterRow", () => {
  const row = { key: "W.A", value: 1, displayValue: "1", timeStamp: "2026-10-22T10:00:00Z" } as DataCenterRow;

  it("keeps the loaded row until the live point arrives, then follows it", () => {
    expect(liveDataCenterRow(row, undefined)).toBe(row);
    const next = liveDataCenterRow(row, { v: 2, d: "2.0", ts: "2026-10-22T10:00:05Z" });
    expect([next.value, next.displayValue, next.timeStamp]).toEqual([2, "2.0", "2026-10-22T10:00:05Z"]);
  });

  it("shows a loaded status message until a newer live value replaces it", () => {
    const message = { value: "Calc OK", timeStamp: "2026-10-22T10:00:06Z" };
    expect(liveDataCenterRow(row, { v: 2, ts: "2026-10-22T10:00:05Z" }, message).value).toBe("Calc OK");
    expect(liveDataCenterRow(row, { v: 3, ts: "2026-10-22T10:00:07Z" }, message).value).toBe(3);
  });
});
