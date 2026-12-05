import { describe, expect, it } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { ThemeProvider, useTheme } from "./theme";

describe("ThemeProvider", () => {
  it("defaults to dark, applies the class to <html>, and persists on change", () => {
    const { result } = renderHook(() => useTheme(), {
      wrapper: ({ children }) => <ThemeProvider storageKey="t1">{children}</ThemeProvider>,
    });

    expect(result.current.theme).toBe("dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);

    act(() => result.current.setTheme("light"));

    expect(result.current.theme).toBe("light");
    expect(document.documentElement.classList.contains("light")).toBe(true);
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(localStorage.getItem("t1")).toBe("light");
  });

  it("reads a persisted theme on mount", () => {
    localStorage.setItem("t2", "light");
    const { result } = renderHook(() => useTheme(), {
      wrapper: ({ children }) => <ThemeProvider storageKey="t2">{children}</ThemeProvider>,
    });
    expect(result.current.theme).toBe("light");
  });
});
