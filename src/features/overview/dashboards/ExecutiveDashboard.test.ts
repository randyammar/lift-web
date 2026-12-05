import { describe, expect, it } from "vitest";
import { EXECUTIVE_FIGURES, pilotProgressMonth } from "./ExecutiveDashboard";

describe("ExecutiveDashboardViewModel port", () => {
  it("keeps WPF's hard-coded figures", () => {
    expect(EXECUTIVE_FIGURES).toEqual({
      actualReturn: 835000,
      returnOnInvestment: 85,
      incrementalProduction: 8500,
      incrementalProductionUnit: "bpd",
      failuresPrevented: 0,
      monthlyVfdOptimizationReturn: 65000,
      monthlyChokeOptimizationReturn: 33000,
    });
  });

  it("LoadPilotProgressMonth: Feb..Jul → 1..6, any other month → 6", () => {
    expect(pilotProgressMonth(new Date(2026, 1, 10))).toBe(1);
    expect(pilotProgressMonth(new Date(2026, 6, 10))).toBe(6);
    expect(pilotProgressMonth(new Date(2026, 0, 10))).toBe(6);
    expect(pilotProgressMonth(new Date(2026, 9, 10))).toBe(6);
  });
});
