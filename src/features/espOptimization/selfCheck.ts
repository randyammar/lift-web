/** OptimizationViewModel's optimization self-check (point "{well}.OptimizationSelfCheckResult": comma-separated codes). */

export type SelfCheckErrorItem = { checkGroup: string; contributor: string; description: string; code: string; value: string };

/** GetSelfCheckErrorMetadata: [check group, contributor, description]. */
const METADATA: Record<string, [string, string, string]> = {
  CC0: ["Critical Conditions", "Operating horsepower", "Amps or Voltage are invalid or pump is not running"],
  CC1: ["Critical Conditions", "Operating Frequency", "Frequency is invalid or pump is not running"],
  CC2: ["Critical Conditions", "PIP", "PIP is invalid"],
  CC3: ["Critical Conditions", "Inverted IPR", "IPR is inverted"],
  HC0: ["Hydraulic", "WHP", "Check Wellhead pressure"],
  HC1: ["Hydraulic", "Pwf", "Check Well flowing pressure"],
  HC2: ["Hydraulic", "Rates", "Check Rates"],
  HC3: ["Hydraulic", "Pump Lift", "Check Pump Lift"],
  TC0: ["Temperature", "PIT", "Check Intake Temperature (must be in deg. F)"],
  TC1: ["Temperature", "PDT", "Check Discharge Temperature (must be in deg. F)"],
  TC2: ["Temperature", "WHT", "Check Wellhead Temperature (must be in deg. F)"],
  CO0: ["Choke Optimization", "Choke Optimization enabled", "Production direction check"],
  CO1: ["Choke Optimization", "Active flag", "Production to increase Pwf check"],
  CO2: ["Choke Optimization", "Pwf / PIP", "Inverted Pwf PIP check"],
  CO3: ["Choke Optimization", "PIP / WHP", "Inverted PIP WHP check"],
  CO4: ["Choke Optimization", "WHP / GVF", "Inverted WHP GVF check"],
  CO5: ["Choke Optimization", "GVF", "Inverted GVF check"],
  CO6: ["Choke Optimization", "Fluids Velocity", "Fluids Velocity inverted"],
  VO0: ["VFD Optimization", "Frequency", "Production direction check"],
  VO1: ["VFD Optimization", "Pwf", "Production to increase Pwf check"],
  VO2: ["VFD Optimization", "Pwf / PIP", "Inverted Pwf PIP check"],
  VO3: ["VFD Optimization", "PIP / WHP", "Inverted PIP WHP check"],
  VO4: ["VFD Optimization", "WHP / GVF", "Inverted WHP GVF check"],
  VO5: ["VFD Optimization", "GVF", "Inverted GVF check"],
  VO6: ["VFD Optimization", "Horsepower / Velocity", "VFD Horsepower inverted"],
};
const UNKNOWN: [string, string, string] = ["Optimization Self-Check", "Unknown", "Unknown optimization self-check error"];

/** BuildNaNReason: [OptimizationVariableNames entry whose point gives the unit, expected range]. */
const NAN_RULES: Record<string, [string | null, string]> = {
  CC0: ["CalculatedMotorPower", "< 0.1"],
  CC1: ["MotorFrequency", "< 29"],
  CC2: ["IntakePressure", "< 14.96"],
  CC3: [null, "values >= 0"],
  HC0: ["UpstreamPressure", "< 0"],
  HC1: ["CalculatedWellFlowPressure", ">= IntakePressure"],
  HC2: ["AveragedOilRate4", ">= 0"],
  HC3: ["DischargePressure", ">= IntakePressure"],
  TC0: ["IntakeTemperature", "between 50-450"],
  TC1: ["DischargeTemperature", "between 50-450"],
  TC2: ["WellHeadTemperature", "between 20-300"],
  CO0: [null, "expected 0"],
  CO1: ["ChokeOptimizedOilRate", "> OilRate"],
  CO2: ["ChokeOptimizedPwf", "directional comparison with actual Pwf"],
  CO3: ["ChokeOptimizedPip", "directional comparison with actual PIP"],
  CO4: ["ChokeOptimizedWellheadPressure", "directional comparison with actual WHP"],
  CO5: ["ChokeOptimizedGVFAtIntake", "directional comparison with actual GVF"],
  CO6: ["ChokeOptimizedFluidsVelocityAroundMotor", "directional comparison with actual velocity"],
  VO0: ["OptimizedFrequency", "directional comparison with actual frequency"],
  VO1: ["VfdOptimizedPwf", "directional comparison with actual Pwf"],
  VO2: ["VfdOptimizedPip", "directional comparison with actual PIP"],
  VO3: ["VfdOptimizedWellheadPressure", "directional comparison with actual WHP"],
  VO4: ["VfdOptimizedGVFAtIntake", "directional comparison with actual GVF"],
  VO5: ["VfdOptimizedFluidsVelocityAroundMotor", "directional comparison with actual velocity"],
  VO6: ["VfdOptimizedBhp", "directional comparison with actual horsepower"],
};

/** GetExpectedUnit's unit-type table. */
export const EXPECTED_UNITS: Record<string, string> = {
  LiquidVolumeRate: "bpd",
  GasVolumeRate: "MSCFD(US)",
  Pressure: "psig",
  Temperature: "F",
  Power: "hp",
  Velocity: "ft/s",
};

/** The variable names whose points' unit types the NaN reasons quote. */
export const UNIT_VARIABLES = Array.from(new Set(Object.values(NAN_RULES).map(([v]) => v).filter((v): v is string => !!v)));

export const selfCheckCodes = (raw: string | null | undefined) =>
  (raw ?? "")
    .split(",")
    .map((c) => c.trim())
    .filter((c) => c.length > 0);

/** ApplyOptimizationSelfCheckState. */
export function selfCheckState(count: number) {
  return {
    passed: count === 0,
    statusText: count === 0 ? "Passed (0)" : `Failed (${count})`,
    summaryText: count === 0 ? "All optimization self-checks passed (0 issues found)." : `Optimization self-check failed – ${count} issues found.`,
  };
}

/**
 * PopulateSelfCheckErrors: one row per code ("…_NaN" → "Invalid / Missing Data" with the expected unit and
 * range, otherwise "1" and "Failed validation"); a single "passed" row when there are none.
 * `unitOf(variable)` returns the unit-type unit of the well's point for that optimization variable (or null).
 */
export function selfCheckErrors(raw: string | null | undefined, unitOf: (variable: string) => string | null): SelfCheckErrorItem[] {
  const codes = selfCheckCodes(raw);
  if (!codes.length) return [{ checkGroup: "Optimization Self-Check", contributor: "", description: "All optimization self-checks passed", code: "0", value: "0" }];
  return codes.map((rawCode) => {
    const isNaN = /_NaN$/i.test(rawCode);
    const code = isNaN ? rawCode.replace("_NaN", "") : rawCode;
    const [checkGroup, contributor, description] = METADATA[code] ?? UNKNOWN;
    let reason: string;
    if (isNaN) {
      const [variable, range] = NAN_RULES[code] ?? [null, ""];
      const unit = variable ? unitOf(variable) : null;
      const condition = contributor.trim() ? contributor : "condition";
      reason = `Invalid ${condition}. Expected value${unit ? ` in ${unit}` : ""}${range ? ` ${range}` : ""}.`;
    } else reason = "Failed validation";
    return { checkGroup, contributor, description: reason ? `${description} - ${reason}` : description, code, value: isNaN ? "Invalid / Missing Data" : "1" };
  });
}

/** WriteSelfCheckErrorsCsv (CsvHelper.Escape: quote when it holds a comma, quote or newline). */
export function selfCheckCsv(rows: SelfCheckErrorItem[]): string {
  const esc = (v: string) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const lines = [["Check Group", "Contributor", "Error Description", "Code", "Value"].map(esc).join(",")];
  for (const r of rows) lines.push([r.checkGroup, r.contributor, r.description, r.code, r.value].map(esc).join(","));
  return lines.join("\r\n") + "\r\n";
}

/** AddChokeConstraints / AddVFDConstraints: a constraint is offered when both its rate and PIP points are > 0. */
export const CHOKE_CONSTRAINTS: [string, string, string][] = [
  ["Max GVF", "MaxGVFOilRate", "MaxGVFPip"],
  ["Min Pwf", "InflowMinimumPipOilRate", "InflowMinimumPipPip"],
  ["Max Motor Erosion", "MotorErosionOilRate", "MotorErosionPip"],
  ["Max Pump Rate", "CurrentMaximumOilRate", "CurrentMaximumPip"],
  ["Max Limit Rate", "MaxLimitOilRate", "MaxLimitPip"],
];
export const VFD_CONSTRAINTS: [string, string, string][] = [
  ["Inflow", "VfdInflowOilRate", "VfdInflowPip"],
  ["Protector Shaft HP", "VfdProtectorShaftOilRate", "VfdProtectorShaftPip"],
  ["Motor HP", "VfdMotorHPOilRate", "VfdMotorHPPip"],
  ["Pump Housing Limit Psi", "VfdPumpHousingOilRate", "VfdPumpHousingPip"],
  ["Gas Lock", "VfdGasLockOilRate", "VfdGasLockPip"],
  ["Protector Bearing Load", "VfdProtectorBearingOilRate", "VfdProtectorBearingPip"],
  ["Pump Shaft Limit HP", "VfdPumpShaftOilRate", "VfdPumpShaftPip"],
  ["Fluids Velocity Around Motor", "VfdFluidsVelocityOilRate", "VfdFluidsVelocityPip"],
  ["Min THP", "VfdMinTHPOilRate", "VfdMinTHPPip"],
  ["Max Allowable Rate", "VfdMaxAllowableOilRate", "VfdMaxAllowablePip"],
  ["Max Field Frequency", "VfdMaxFieldFrequencyOilRate", "VfdMaxFieldFrequencyPip"],
];

/** RefreshChokeConstraints / RefreshVFDConstraints: "None" then every constraint whose two values are > 0. */
export function availableConstraints(defs: [string, string, string][], valueOf: (point: string) => number | null): string[] {
  const list = ["None"];
  for (const [name, rate, pip] of defs) {
    const r = valueOf(rate);
    const p = valueOf(pip);
    if (r !== null && p !== null && r > 0 && p > 0) list.push(name);
  }
  return list;
}
