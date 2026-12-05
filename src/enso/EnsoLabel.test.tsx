import { describe, expect, it } from "vitest";
import { renderWithProviders, screen, waitFor } from "@/test/render";
import { EnsoView, WellScope } from "./context";
import { EnsoLabel } from "./EnsoLabel";

const VIEW = "Enso.Sole.Lift.Overview.UI.OverlayView";

describe("EnsoLabel", () => {
  it("shows the configured tag's value with the saved ValueFormat", async () => {
    const { container } = renderWithProviders(
      <EnsoView type={VIEW}>
        <EnsoLabel name="CurrentMotorFrequencyEsp" showUnit={false} />
      </EnsoView>,
      { session: true },
    );
    await waitFor(() => expect(container.textContent).toContain("52.3"));
    expect(container.querySelector("[data-tag]")?.getAttribute("data-tag")).toBe("WELL-A.MotorFrequency");
    expect(container.textContent).not.toContain("*");
  });

  it("rewrites the tag for the selected well and flags bad quality with a red *", async () => {
    const { container } = renderWithProviders(
      <EnsoView type={VIEW}>
        <WellScope well="WELL-B">
          <EnsoLabel name="CurrentMotorFrequencyEsp" showUnit={false} />
        </WellScope>
      </EnsoView>,
      { session: true },
    );
    await waitFor(() => expect(container.textContent).toContain("48.1"));
    expect(container.querySelector("[data-tag]")?.getAttribute("data-tag")).toBe("WELL-B.MotorFrequency");
    expect(container.textContent).toContain("*");
  });

  it("can show only the unit (ShowValue=False) of another control's tag", async () => {
    renderWithProviders(
      <EnsoView type={VIEW}>
        <EnsoLabel name="UnitMotorFrequencyEsp" tagOf="CurrentMotorFrequencyEsp" showValue={false} />
      </EnsoView>,
      { session: true },
    );
    expect(await screen.findByText("Hz")).toBeInTheDocument();
  });
});
