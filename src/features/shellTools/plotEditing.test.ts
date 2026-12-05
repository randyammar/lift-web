import { describe, expect, it } from "vitest";
import { pairByTimestamp } from "@/enso/charts/EnsoPlot";
import { chartConfigName, copyCollection, fitToWindow, newChart, newCollection, parseVisibility, slideWindow, tileHorizontally, tileVertically, visibilityString, type EditablePlotItem } from "./plotEditing";

const item = (left: number, top: number, width: number, height: number): EditablePlotItem => ({ ...newChart("trend"), left, top, width, height });

describe("plot collection editing", () => {
  it("names a chart's configuration after its guid, as PlotCollectionCanvas does", () => {
    expect(chartConfigName("ab-cd-ef")).toBe("Enso.UI.ApplicationBase.PlotCollections.PlotCollectionsView._ab_cd_ef");
  });

  it("starts a new collection untitled, public and unsaved, and new charts at (30, 50) 500 × 300", () => {
    expect(newCollection("testuser")).toMatchObject({ id: 0, name: "Untitled", visibility: "Public", owner: "testuser", isUnsaved: true, isEditable: true, items: [] });
    const c = newChart("dynagraph");
    expect(c).toMatchObject({ kind: "dynagraph", title: "Nybl Dynagraph", left: 30, top: 50, width: 500, height: 300, timeSlice: "Default" });
    expect(c.configName).toBe(chartConfigName(c.guid));
    expect(newChart("plot", { width: 320, height: 210 })).toMatchObject({ width: 320, height: 210 });
  });

  it("copies a layout with new guids, each chart starting from the original's configuration", () => {
    const source = { ...newCollection("alice"), id: 4, name: "Daily", isUnsaved: false, isEditable: false, items: [item(0, 0, 100, 100)] };
    const copy = copyCollection(source, "testuser");
    expect(copy).toMatchObject({ id: 0, name: "Daily - Copy", owner: "testuser", isEditable: true, isUnsaved: true });
    expect(copy.guid).not.toBe(source.guid);
    expect(copy.items[0].guid).not.toBe(source.items[0].guid);
    expect(copy.items[0].copyFrom).toBe(source.items[0].guid);
    expect(copy.items[0].configName).toBe(chartConfigName(copy.items[0].guid));
    // A copy of a copy still points at the chart whose configuration exists.
    expect(copyCollection(copy, "testuser").items[0].copyFrom).toBe(source.items[0].guid);
  });

  it("tiles one row / column per chart, at least 200 px each", () => {
    const items = [item(0, 0, 10, 10), item(5, 5, 10, 10)];
    expect(tileHorizontally(items, { width: 1000, height: 600 }).map((i) => [i.left, i.top, i.width, i.height])).toEqual([
      [2, 2, 996, 296],
      [2, 302, 996, 296],
    ]);
    expect(tileVertically(items, { width: 1000, height: 600 }).map((i) => [i.left, i.top, i.width, i.height])).toEqual([
      [2, 2, 496, 596],
      [502, 2, 496, 596],
    ]);
    expect(tileHorizontally(items, { width: 1000, height: 300 }).map((i) => i.height)).toEqual([196, 196]);
  });

  it("fits to the window by the share of free space right of / below the charts", () => {
    const [fitted] = fitToWindow([item(100, 100, 400, 200)], { width: 1005, height: 605 }, "both");
    // free share: x (1000 − 500) / 1000 = 0.5, y (600 − 300) / 600 = 0.5
    expect([fitted.left, fitted.top, fitted.width, fitted.height]).toEqual([150, 150, 600, 300]);
    const [h] = fitToWindow([item(100, 100, 400, 200)], { width: 1005, height: 605 }, "horizontal");
    expect([h.left, h.top, h.width, h.height]).toEqual([150, 100, 600, 200]);
  });

  it("slides the historian window like EnsoTrend", () => {
    const base = { from: new Date("2026-10-01T00:00:00Z"), to: new Date("2026-10-02T00:00:00Z") };
    const iso = (w: { from: Date; to: Date }) => [w.from.toISOString(), w.to.toISOString()];
    expect(iso(slideWindow(base, base, 480, "forward"))).toEqual(["2026-10-01T20:00:00.000Z", "2026-10-02T08:00:00.000Z"]);
    expect(iso(slideWindow(base, base, 480, "backward"))).toEqual(["2026-09-30T16:00:00.000Z", "2026-10-01T04:00:00.000Z"]);
    expect(iso(slideWindow(base, base, 480, "toEnd"))).toEqual(["2026-10-01T16:00:00.000Z", "2026-10-02T00:00:00.000Z"]);
    expect(iso(slideWindow(base, base, 480, "toStart"))).toEqual(["2026-10-01T00:00:00.000Z", "2026-10-01T08:00:00.000Z"]);
    expect(slideWindow({ from: new Date(0), to: new Date(1) }, base, 480, "reset")).toBe(base);
  });

  it("reads and writes visibility with its user groups", () => {
    expect(visibilityString("Public", ["Engineers", "Operators"])).toBe("Public,Engineers,Operators");
    expect(visibilityString("Public", [])).toBe("Public");
    expect(visibilityString("Private", ["Engineers"])).toBe("Private");
    expect(parseVisibility("Public, Engineers")).toEqual({ mode: "Public", groups: ["Engineers"] });
    expect(parseVisibility("Private")).toEqual({ mode: "Private", groups: [] });
  });
});

describe("EnsoPlot pairing", () => {
  it("pairs base-axis and tag values that share a timestamp", () => {
    const base: [number, unknown][] = [
      [1, 10],
      [2, 20],
      [4, 40],
      [5, "n/a"],
    ];
    const ys: [number, unknown][] = [
      [2, 200],
      [3, 300],
      [4, 400],
      [5, 500],
    ];
    expect(pairByTimestamp(base as never, ys as never)).toEqual([
      [20, 200, 2],
      [40, 400, 4],
    ]);
  });
});
