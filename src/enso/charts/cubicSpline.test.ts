import { describe, expect, it } from "vitest";
import { cubicSplineFitAndEval, splineSeries } from "./cubicSpline";

describe("cubicSpline (Enso CubicSpline port)", () => {
  it("passes through every knot", () => {
    const x = [0, 1, 2, 3, 4, 5];
    const y = [3, 1, 4, 1, 5, 9];
    const ys = cubicSplineFitAndEval(x, y, x);
    ys.forEach((v, i) => expect(v).toBeCloseTo(y[i], 9));
  });

  it("reproduces a straight line exactly", () => {
    const ys = cubicSplineFitAndEval([0, 1, 2, 3], [1, 3, 5, 7], [0.5, 1.25, 2.75]);
    expect(ys[0]).toBeCloseTo(2, 9);
    expect(ys[1]).toBeCloseTo(3.5, 9);
    expect(ys[2]).toBeCloseTo(6.5, 9);
  });

  it("upsamples like ComputeSplineSeries (n·upsampleBy points from first to last x)", () => {
    const pts = splineSeries([0, 1, 2, 3, 4, 5], [0, 2, 0, 2, 0, 2], 10);
    expect(pts).toHaveLength(60);
    expect(pts[0]).toEqual([0, 0]);
    expect(pts[59][0]).toBeCloseTo(5, 9);
    expect(pts[59][1]).toBeCloseTo(2, 9);
  });
});
