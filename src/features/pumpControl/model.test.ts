import { describe, expect, it } from "vitest";
import { frequencyWrite, pumpCommandText } from "./model";
import { isOn } from "@/enso/ToggleSwitchSetpoint";

describe("pump control", () => {
  it("Pump On / Off write the panel value when there is one, else 1; off writes 0", () => {
    expect(pumpCommandText(true, 32)).toBe("On (writes 32)");
    expect(pumpCommandText(true, null)).toBe("On (1)");
    expect(pumpCommandText(false, 32)).toBe("Off (0)");
  });
  it("frequency = entered ÷ FrequencyMultiplier, or the text as is", () => {
    expect(frequencyWrite("55", 0.1)).toBeCloseTo(550);
    expect(frequencyWrite("55", null)).toBeNull();
    expect(frequencyWrite("abc", 0.1)).toBeNull();
  });
  it("toggle state follows ObjectToBooleanConverter", () => {
    expect(isOn(32)).toBe(true);
    expect(isOn(0)).toBe(false);
    expect(isOn("true")).toBe(true);
    expect(isOn("0")).toBe(false);
    expect(isOn(null)).toBe(false);
  });
});
