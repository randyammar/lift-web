import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FlashOnChange } from "./display";

describe("FlashOnChange", () => {
  it("flashes when the value changes, not when it mounts", () => {
    const { container, rerender } = render(<FlashOnChange value="1">1</FlashOnChange>);
    const cell = container.firstElementChild!;
    expect(cell.classList.contains("ds-value-flash")).toBe(false);
    rerender(<FlashOnChange value="1">1</FlashOnChange>);
    expect(cell.classList.contains("ds-value-flash")).toBe(false);
    rerender(<FlashOnChange value="2">2</FlashOnChange>);
    expect(cell.classList.contains("ds-value-flash")).toBe(true);
  });
});
