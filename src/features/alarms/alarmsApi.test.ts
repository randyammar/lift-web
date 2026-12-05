import { describe, expect, it } from "vitest";
import { severityBackground, severityForeground, severityName, severityTextColor, toCsv, type SeverityLevel } from "./alarmsApi";

const levels: SeverityLevel[] = [
  { level: 0, name: "Normal", alarmColor: "Default", textColor: "Black", description: null, isEnabled: true },
  { level: 1, name: "Information", alarmColor: "Blue", textColor: "Black", description: null, isEnabled: true },
  { level: 4, name: "Very Critical", alarmColor: "Red", textColor: "White", description: null, isEnabled: true },
];

describe("alarm severity converters", () => {
  it("names levels and falls back to Undefined", () => {
    expect(severityName(levels, 4)).toBe("Very Critical");
    expect(severityName(levels, 3)).toBe("Undefined");
  });
  it("colours like AlarmSeverityToBackground / Foreground converters", () => {
    expect(severityBackground(levels, 4, null)).toBe("hsl(var(--severity-very-critical) / 0.16)");
    expect(severityBackground(levels, 1, null)).toBe("hsl(var(--severity-information) / 0.16)");
    expect(severityBackground(levels, 4, "2026-10-09T07:30:00")).toBe("transparent");
    expect(severityBackground(levels, 0, null)).toBe("transparent");
    expect(severityForeground(levels, 4, null)).toBe("hsl(var(--severity-very-critical))");
    expect(severityForeground(levels, 4, "2026-10-09T07:30:00")).toBe("hsl(var(--foreground))");
    expect(severityTextColor(levels, 1)).toBe("hsl(var(--severity-information))");
    expect(severityTextColor(levels, 3)).toBe("hsl(var(--muted-foreground))");
  });
  it("quotes CSV fields that need it", () => {
    expect(toCsv(["A", "B"], [["x, y", 'say "hi"']])).toBe('A,B\r\n"x, y","say ""hi"""');
  });
});
