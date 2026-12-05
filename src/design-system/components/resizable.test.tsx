import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ResizablePanel } from "./resizable";

const panel = (edge: "left" | "right") => (
  <ResizablePanel storageKey="test-width" defaultWidth={350} minWidth={320} maxWidth={600} maxViewportFraction={1} edge={edge} label="Drag to resize">
    <div>content</div>
  </ResizablePanel>
);

describe("ResizablePanel", () => {
  beforeEach(() => localStorage.clear());

  it("starts at the default width and resizes from the keyboard within its limits", () => {
    render(panel("right"));
    const handle = screen.getByRole("separator", { name: "Drag to resize" });
    expect(handle).toHaveAttribute("aria-valuenow", "350");
    fireEvent.keyDown(handle, { key: "ArrowRight" });
    expect(handle).toHaveAttribute("aria-valuenow", "366");
    for (let i = 0; i < 10; i++) fireEvent.keyDown(handle, { key: "ArrowLeft" });
    expect(handle).toHaveAttribute("aria-valuenow", "320"); // minWidth
  });

  it("grows towards its edge: a left-edge panel widens with ArrowLeft", () => {
    render(panel("left"));
    const handle = screen.getByRole("separator");
    fireEvent.keyDown(handle, { key: "ArrowLeft" });
    expect(handle).toHaveAttribute("aria-valuenow", "366");
  });

  it("remembers the width and resets it on double-click", () => {
    const { unmount } = render(panel("right"));
    fireEvent.keyDown(screen.getByRole("separator"), { key: "ArrowRight" });
    unmount();
    render(panel("right"));
    const handle = screen.getByRole("separator");
    expect(handle).toHaveAttribute("aria-valuenow", "366");
    fireEvent.doubleClick(handle);
    expect(handle).toHaveAttribute("aria-valuenow", "350");
    expect(localStorage.getItem("test-width")).toBeNull();
  });
});
