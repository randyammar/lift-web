import { describe, expect, it } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TitleTooltips } from "./title-tooltips";

describe("TitleTooltips (native titles as the styled tooltip)", () => {
  it("shows an element's title on hover and puts the attribute back when the pointer leaves", async () => {
    render(
      <>
        <button title="Zoom in">+</button>
        <TitleTooltips />
      </>,
    );
    const button = screen.getByRole("button");
    await userEvent.hover(button);
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Zoom in");
    // Parked while hovered, so the browser's own tooltip doesn't show on top.
    expect(button).not.toHaveAttribute("title");
    await userEvent.unhover(button);
    expect(button).toHaveAttribute("title", "Zoom in");
    await waitFor(() => expect(screen.queryByRole("tooltip")).toBeNull());
  });

  it("keeps an icon-only element named while its title is parked", async () => {
    render(
      <>
        <button title="Refresh">
          <svg />
        </button>
        <TitleTooltips />
      </>,
    );
    const button = screen.getByTitle("Refresh");
    await userEvent.hover(button);
    expect(screen.getByRole("button", { name: "Refresh" })).toBeInTheDocument();
    await userEvent.unhover(button);
    expect(button).not.toHaveAttribute("aria-label");
  });

  it("follows a title that changes while hovered", async () => {
    const { rerender } = render(
      <>
        <span title="Connecting">•</span>
        <TitleTooltips />
      </>,
    );
    await userEvent.hover(screen.getByText("•"));
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Connecting");
    rerender(
      <>
        <span title="Connected">•</span>
        <TitleTooltips />
      </>,
    );
    await waitFor(() => expect(screen.getByRole("tooltip")).toHaveTextContent("Connected"));
    expect(screen.getByText("•")).not.toHaveAttribute("title");
  });
});
