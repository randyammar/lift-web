import { describe, expect, it } from "vitest";
import { formatDate, formatNumber, formatValue, toFractions } from "./dotnetFormat";

// Expected strings are what .NET Framework (en-US) prints for value.ToString(format).
describe("formatNumber (custom formats)", () => {
  it.each([
    [1234.567, "0.00", "1234.57"],
    [1234.567, "0", "1235"],
    [0.5, "0", "1"], // away from zero
    [2.5, "0", "3"],
    [-2.5, "0", "-3"],
    [1234.5, "#,##0.0", "1,234.5"],
    [1234567.891, "#,##0.00", "1,234,567.89"],
    [0.1234, "0.0%", "12.3%"],
    [12.3, "0.##", "12.3"],
    [12, "0.##", "12"],
    [0.75, "#.##", ".75"],
    [5, "000", "005"],
    [1234567, "#,##0,K", "1,235K"],
    [-5.5, "0.0;(0.0)", "(5.5)"],
    [0, "0.0;(0.0);Zero", "Zero"],
    [1.005, "0.00", "1.01"],
    [-0.001, "0.00", "0.00"],
    [42, "0 bbl", "42 bbl"],
    [12345, "0.00E+00", "1.23E+04"],
  ])("%s with %s → %s", (value, format, expected) => {
    expect(formatNumber(value, format)).toBe(expected);
  });
});

describe("formatNumber (standard formats)", () => {
  it.each([
    [1234.567, "N2", "1,234.57"],
    [1234.567, "N0", "1,235"],
    [1234.5, "F1", "1234.5"],
    [1234.5, "F", "1234.50"],
    [0.1234, "P1", "12.3%"],
    [42, "D5", "00042"],
    [255, "X", "FF"],
    [1234.5, "C", "$1,234.50"],
  ])("%s with %s → %s", (value, format, expected) => {
    const isInt = Number.isInteger(value) && (format.startsWith("D") || format.startsWith("X"));
    expect(formatNumber(value, format, isInt)).toBe(expected);
  });

  it("D on a double is a FormatException in .NET → nothing shown", () => {
    expect(formatNumber(1.5, "D2", false)).toBeNull();
  });
});

describe("formatDate", () => {
  const d = new Date(2026, 9, 9, 14, 5, 7, 89); // local time

  it.each([
    ["dd/MM/yyyy HH:mm", "09/10/2026 14:05"],
    ["MM/dd/yyyy hh:mm tt", "10/09/2026 02:05 PM"],
    ["d-MMM-yy", "9-Oct-26"],
    ["dddd, MMMM d", "Friday, October 9"],
    ["HH:mm:ss.fff", "14:05:07.089"],
    ["g", "10/9/2026 2:05 PM"],
    ["G", "10/9/2026 2:05:07 PM"],
    ["d", "10/9/2026"],
    ["yyyy'-'MM'-'dd", "2026-10-09"],
  ])("%s → %s", (format, expected) => {
    expect(formatDate(d, format)).toBe(expected);
  });
});

describe("formatValue (StringFormatConverter)", () => {
  it("formats numbers, passes strings, joins string arrays", () => {
    expect(formatValue(12.345, "0.00")).toBe("12.35");
    expect(formatValue("ESP", "0.00")).toBe("ESP");
    expect(formatValue(["A", "", "B"], "", "sa")).toBe("A, B");
  });

  it("shows nothing for booleans, numeric arrays and null, like WPF", () => {
    expect(formatValue(true, "0.00")).toBe("");
    expect(formatValue([1, 2], "0.00")).toBe("");
    expect(formatValue(null, "0.00")).toBe("");
  });

  it("formats DateTime values and hides DateTime.MinValue", () => {
    const iso = new Date(2026, 0, 2, 3, 4, 5).toISOString();
    expect(formatValue(iso, "yyyy-MM-dd HH:mm", "d")).toBe("2026-01-02 03:04");
    expect(formatValue("0001-01-01T00:00:00Z", "yyyy", "d")).toBe("");
  });

  it("integers keep integer formatting", () => {
    expect(formatValue(7, "", "i")).toBe("7");
  });
});

describe("toFractions", () => {
  it.each([
    [2.5, "2 1/2"],
    [0.25, "1/4"],
    [3, "3"],
    [1.9, "2"],
    [0.1, "0"],
  ])("%s → %s", (value, expected) => {
    expect(toFractions(value)).toBe(expected);
  });
});
