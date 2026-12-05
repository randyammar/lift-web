import { describe, expect, it } from "vitest";
import { queryClient } from "./queryClient";

describe("queryClient defaults", () => {
  it("disables refetch-on-window-focus (app relies on SessionMonitor/explicit polling instead)", () => {
    const opts = queryClient.getDefaultOptions();
    expect(opts.queries?.refetchOnWindowFocus).toBe(false);
  });

  it("is a shared singleton (same instance import), so logout's queryClient.clear() reaches every screen's cache", async () => {
    const mod1 = await import("./queryClient");
    const mod2 = await import("./queryClient");
    expect(mod1.queryClient).toBe(mod2.queryClient);
  });
});
