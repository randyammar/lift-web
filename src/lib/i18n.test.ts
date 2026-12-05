import { describe, expect, it } from "vitest";
import i18n from "./i18n";

describe("i18n", () => {
  it("renders a missing key as [key], mirroring WPF's fallback", () => {
    expect(i18n.t("This_Key_Does_Not_Exist")).toBe("[This_Key_Does_Not_Exist]");
  });

  it("shows free text given with a defaultValue (tx / useTx) as itself, not as [text]", async () => {
    const { tx } = await import("./i18n");
    expect(tx("Trend for WELL-A over 9/9/2026")).toBe("Trend for WELL-A over 9/9/2026");
    expect(tx("Common_OK")).toBe("OK");
  });

  it("has the LIFT product name and splash steps", () => {
    expect(i18n.t("Nav_ProductName")).toBe("lift.ai");
    expect(i18n.t("SystemInit_LoadingModules")).toBe("Loading Modules...");
  });
});
