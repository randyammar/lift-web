import { describe, expect, it } from "vitest";
import { renderWithProviders, screen } from "@/test/render";
import { WellDetailsCard } from "./MarkerView";
import type { GisMarker } from "./types";

const marker = (assetTypeId: number) =>
  ({ name: "W", markerType: "x", asset: { id: 1, name: "W", displayName: "W", assetTypeId }, coordinates: [[0, 0]], properties: {}, actions: [] }) as unknown as GisMarker;

describe("WellDetailsCard (ShowWellInfo)", () => {
  it("SRP: Production only, with the two rates SRPWellDetailsComponent hard-codes", () => {
    renderWithProviders(<WellDetailsCard marker={marker(5)} monitoringAvailable={false} optimizationAvailable={false} />);
    expect(screen.getByText("Production")).toBeInTheDocument();
    expect(screen.queryByText("Equipment")).toBeNull();
    expect(screen.getByText(/1100\.00\s+bpd/)).toBeInTheDocument();
    expect(screen.getByText(/1145\.39\s+bpd/)).toBeInTheDocument();
  });
  it("ESP: no Equipment block; the optimized row needs the optimization module", () => {
    renderWithProviders(<WellDetailsCard marker={marker(7)} monitoringAvailable optimizationAvailable={false} />);
    expect(screen.getByText("Current Oil Rate")).toBeInTheDocument();
    expect(screen.queryByText("Optimized Oil Rate")).toBeNull();
    expect(screen.queryByText("Equipment")).toBeNull();
  });
});
