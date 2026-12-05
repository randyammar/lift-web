import { describe, expect, it } from "vitest";
import { COMMENT_TOO_LONG, endDateLabel, formatDateTime, recordEventsTitle, startDateLabel, toLocalInput, toWire, validateCycle, validateFailure } from "./recordEvents/model";
import { assetsDisplay, filterDocuments, opensInBrowser, searchAssets, uploadTooBigMessage, type DocumentRow } from "./knowledge/model";
import { chartData, deleteQuestion, editTitle, formatTestDate, newTestDates, niceReadableTime, parseDraft, type Draft, type WellTest } from "./wellTest/model";
import { pcpTitle, srpMonitoringTitle } from "./srpMonitoring/MonitoringView";
import { availableConstraints, CHOKE_CONSTRAINTS, selfCheckCsv, selfCheckErrors, selfCheckState, VFD_CONSTRAINTS } from "./espOptimization/selfCheck";
import { arrayGridRows } from "@/enso/EnsoArrayDataGrid";
import { durationRange } from "./common/DurationPolarChart";

describe("Record Events (MaintenanceSchedulerViewModel)", () => {
  it("builds the Title from the display name and the well name", () => {
    expect(recordEventsTitle("Well A", "WELL-A")).toBe("Well A   |   WELL-A   |  Record Events");
    expect(recordEventsTitle("WELL-A", "WELL-A")).toBe("WELL-A   |   Record Events");
    expect(recordEventsTitle(null, "WELL-A")).toBe("WELL-A   |   Record Events");
    expect(recordEventsTitle(null, "")).toBe("Record Events");
  });
  it("switches the date labels with 'Search by date added'", () => {
    expect(startDateLabel(false)).toBe("Cycle Start Date: ");
    expect(endDateLabel(false)).toBe("Cycle End Date: ");
    expect(startDateLabel(true)).toBe("From: ");
    expect(endDateLabel(true)).toBe("To: ");
  });
  it("checks a cycle the way AddNewCycleExecute does, in order", () => {
    const long = "x".repeat(201);
    expect(validateCycle("2026-10-02T10:00", "2026-10-01T10:00", long)).toBe("Start Time stamp Can't be after the End Time stamp");
    expect(validateCycle("2026-10-01T10:00", "2026-10-02T10:00", long)).toBe(COMMENT_TOO_LONG);
    expect(validateCycle("2026-10-01T10:00", "2026-10-02T10:00", "x".repeat(200))).toBeNull();
    expect(validateCycle("", "2026-10-02T10:00", "")).not.toBeNull();
  });
  it("checks a failure the way AddNewEventExecute does", () => {
    expect(validateFailure("2026-10-01T10:00", "x".repeat(201))).toBe(COMMENT_TOO_LONG);
    expect(validateFailure("2026-10-01T10:00", "")).toBeNull();
  });
  it("sends the picker's wall clock without a zone", () => {
    expect(toLocalInput(new Date(2026, 9, 9, 7, 5))).toBe("2026-10-09T07:05");
    expect(toWire("2026-10-09T07:05")).toBe("2026-10-09T07:05:00");
    expect(formatDateTime("")).toBe("");
    expect(formatDateTime("not a date")).toBe("");
  });
});

const doc = (id: number, assetIds: number[]): DocumentRow => ({
  id,
  name: `D${id}`,
  description: null,
  visibility: "Public",
  username: "u",
  createdDate: "",
  modifiedDate: "",
  canEdit: true,
  assets: assetIds.map((a) => ({ id: a, name: `A${a}`, displayName: `Asset ${a}` })),
  versions: [],
});

describe("Documents (DocumentsViewModel)", () => {
  it("lists the assets of a document, or None", () => {
    expect(assetsDisplay([])).toBe("None");
    expect(assetsDisplay(doc(1, [1, 2]).assets)).toBe("Asset 1, Asset 2");
  });
  it("searches assets by name or display name, ignoring case", () => {
    const assets = [
      { name: "WELL-A", displayName: "Well A" },
      { name: "SRP-1", displayName: null },
    ];
    expect(searchAssets(assets, "well")).toHaveLength(1);
    expect(searchAssets(assets, "srp")).toHaveLength(1);
    expect(searchAssets(assets, "  ")).toEqual([]);
  });
  it("shows every document without a filter, otherwise those on a filtered asset", () => {
    const docs = [doc(1, [1]), doc(2, [2]), doc(3, [])];
    expect(filterDocuments(docs, [])).toHaveLength(3);
    expect(filterDocuments(docs, [2]).map((d) => d.id)).toEqual([2]);
    expect(filterDocuments(docs, [1, 2]).map((d) => d.id)).toEqual([1, 2]);
  });
  it("opens only safe file types in the browser", () => {
    expect(opensInBrowser(".PDF")).toBe(true);
    expect(opensInBrowser(".html")).toBe(false);
    expect(opensInBrowser(".svg")).toBe(false);
    expect(opensInBrowser(null)).toBe(false);
  });
  it("words the size failure like the WPF message", () => {
    expect(uploadTooBigMessage(15)).toBe("Could not upload file. Please ensure that the file is less than 15 MB and try again.");
    expect(uploadTooBigMessage(2.5)).toBe("Could not upload file. Please ensure that the file is less than 2.5 MB and try again.");
  });
});

const test = (id: number, end: string, oil: number): WellTest => ({
  id,
  wellName: "WELL-A",
  testStartDate: end,
  testEndDate: end,
  validatedBy: "x",
  oilRate: oil,
  waterRate: oil / 2,
  gasRate: oil * 10,
  totalLiquidRate: oil * 1.5,
  waterRatioText: "0.50",
  gasOilRatioText: "10.00",
  waterCutText: "0.33",
  gasLiquidRatioText: "6.67",
  isLatest: id === 1,
});

describe("Well Tests (WellTestsMainViewModel)", () => {
  it("words the editor titles and the delete question", () => {
    expect(editTitle(7)).toBe("Edit Well Test Result (Well Test ID: 7)");
    expect(deleteQuestion({ id: 7, wellName: "WELL-A" })).toBe("Are you sure you want to well test result (ID: 7) for WELL-A?");
  });
  it("starts a new test as the day before now", () => {
    const now = new Date(2026, 9, 9, 12);
    const { start, end } = newTestDates(now);
    expect(end).toBe(now);
    expect(now.getTime() - start.getTime()).toBe(86_400_000);
  });
  it("formats a test date as 'ddd dd MMM yyyy, hh tt'", () => {
    expect(formatTestDate(new Date(2026, 9, 9, 15, 30).toISOString())).toBe("Fri 09 Oct 2026, 03 PM");
    expect(formatTestDate(new Date(2026, 0, 1, 0, 5).toISOString())).toBe("Thu 01 Jan 2026, 12 AM");
  });
  it("reads a time distance the way DateTimeToNiceReadableTimeConverter does", () => {
    const now = new Date(2026, 9, 9, 12, 0, 0);
    const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();
    expect(niceReadableTime(now.toISOString(), now)).toBe("Now");
    expect(niceReadableTime(ago(1000), now)).toBe("1 Second ago");
    expect(niceReadableTime(ago(75_000), now)).toBe("1 Minute, 15 Seconds ago");
    expect(niceReadableTime(ago(3600_000 + 120_000), now)).toBe("1 Hour, 2 Minutes ago");
    expect(niceReadableTime(ago(86_400_000 * 3 + 5 * 3600_000), now)).toBe("3 Days, 5 Hours ago");
    expect(niceReadableTime(new Date(now.getTime() + 2 * 86_400_000).toISOString(), now)).toBe("2 Days, 0 Hours in future");
  });
  it("charts each rate against the end date and pads the range by five days", () => {
    const data = chartData([test(2, "2026-10-10T00:00:00", 200), test(1, "2026-10-01T00:00:00", 100)]);
    expect(data.oil.map((p) => p[1])).toEqual([100, 200]); // sorted by time
    expect(data.range!.max - data.range!.min).toBe((9 + 10) * 86_400_000);
    expect(chartData([]).range).toBeNull();
  });
  it("saves as WPF binds: any validator text, the dates and rates as entered; only non-numbers fail", () => {
    const draft: Draft = { id: null, start: "2026-10-01T06:00", end: "2026-10-02T06:00", validatedBy: " J. Smith ", oilRate: "400", waterRate: "100.5", gasRate: "0" };
    const ok = parseDraft(draft);
    expect("value" in ok && ok.value).toMatchObject({ validatedBy: " J. Smith ", oilRate: 400, waterRate: 100.5, gasRate: 0, testStartDate: "2026-10-01T06:00:00" });
    expect(parseDraft({ ...draft, validatedBy: "" })).toHaveProperty("error");
    expect(parseDraft({ ...draft, end: "2026-09-30T06:00" })).toHaveProperty("value");
    expect(parseDraft({ ...draft, gasRate: "-1" })).toHaveProperty("value");
    expect(parseDraft({ ...draft, oilRate: "abc" })).toHaveProperty("error");
    expect(parseDraft({ ...draft, waterRate: "" })).toHaveProperty("error");
  });
});

describe("Rod pump titles (SRP Monitoring / PCP)", () => {
  it("names the well in the title when there is one", () => {
    expect(srpMonitoringTitle("SRP-1")).toBe("SRP Well Monitoring (SRP-1)");
    expect(srpMonitoringTitle("")).toBe("SRP Well Monitoring");
    expect(pcpTitle("SRP-1")).toBe("PCP Well (SRP-1)");
    expect(pcpTitle("")).toBe("PCP Well");
  });
});

describe("ESP Optimization self-check", () => {
  it("passes with no codes and fails with a count", () => {
    expect(selfCheckState(0)).toMatchObject({ passed: true, statusText: "Passed (0)" });
    expect(selfCheckState(2)).toMatchObject({ passed: false, statusText: "Failed (2)", summaryText: "Optimization self-check failed – 2 issues found." });
  });
  it("explains a failed check and an invalid-data check", () => {
    const rows = selfCheckErrors("HC1, CC2_NaN", (v) => (v === "IntakePressure" ? "psi" : null));
    expect(rows[0]).toMatchObject({ checkGroup: "Hydraulic", contributor: "Pwf", code: "HC1", value: "1", description: "Check Well flowing pressure - Failed validation" });
    expect(rows[1]).toMatchObject({ code: "CC2", value: "Invalid / Missing Data", description: "PIP is invalid - Invalid PIP. Expected value in psi < 14.96." });
  });
  it("shows a single passed row when nothing failed, and an unknown code as unknown", () => {
    expect(selfCheckErrors("", () => null)).toEqual([{ checkGroup: "Optimization Self-Check", contributor: "", description: "All optimization self-checks passed", code: "0", value: "0" }]);
    expect(selfCheckErrors("ZZ9", () => null)[0]).toMatchObject({ checkGroup: "Optimization Self-Check", contributor: "Unknown" });
  });
  it("escapes the CSV export", () => {
    const csv = selfCheckCsv([{ checkGroup: "A", contributor: "B,C", description: 'say "hi"', code: "X", value: "1" }]);
    expect(csv).toBe('Check Group,Contributor,Error Description,Code,Value\r\nA,"B,C","say ""hi""",X,1\r\n');
  });
  it("offers 'None' and every constraint whose rate and PIP are above zero", () => {
    const values: Record<string, number> = { MaxGVFOilRate: 10, MaxGVFPip: 5, InflowMinimumPipOilRate: 10, InflowMinimumPipPip: 0 };
    expect(availableConstraints(CHOKE_CONSTRAINTS, (p) => values[p] ?? null)).toEqual(["None", "Max GVF"]);
    expect(availableConstraints(VFD_CONSTRAINTS, () => null)).toEqual(["None"]);
  });
});

describe("Shared monitoring pieces", () => {
  it("lays out an array grid, with '-' where a tag array is shorter", () => {
    const rows = arrayGridRows([1, 2, 3], [{ tag: "a", value: [10, 20] }]);
    expect(rows.map((r) => r.cells)).toEqual([
      { __base: 1, a: 10 },
      { __base: 2, a: 20 },
      { __base: 3, a: "-" },
    ]);
    expect(arrayGridRows(null, [])).toEqual([]);
  });
  it("sizes the Daily / Weekly / Monthly chart ranges", () => {
    const now = new Date(2026, 9, 9);
    expect(durationRange("Daily", now).resolution).toBe(15);
    expect(durationRange("Weekly", now).resolution).toBe(60);
    expect(durationRange("Monthly", now)).toMatchObject({ resolution: 360 });
    expect(now.getTime() - durationRange("Monthly", now).start.getTime()).toBe(30 * 86_400_000);
  });
});
