import { describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@/test/render";
import { getSessionId, setSessionId, setUsername } from "@/lib/api";
import { UserSettings } from "./UserSettings";

async function openMenu() {
  await userEvent.click(screen.getByRole("button", { name: /user settings/i }));
}

describe("UserSettings (the 'User: …' corner menu)", () => {
  it("shows the user (WPF's 'User: name') and the profile from the gateway", async () => {
    setSessionId("s1");
    setUsername("testuser");
    renderWithProviders(<UserSettings />);
    expect(screen.getByText("testuser")).toBeInTheDocument();
    // Hovering the avatar shows WPF's "User: name" as the header name label.
    await userEvent.hover(screen.getByRole("button", { name: /user settings/i }));
    expect((await screen.findAllByText("User: testuser")).length).toBeGreaterThan(0);
    await userEvent.unhover(screen.getByRole("button", { name: /user settings/i }));
    await openMenu();
    await waitFor(() => expect(screen.getAllByText("test@example.com").length).toBeGreaterThan(0));
    expect(screen.getByText("Test User")).toBeInTheDocument();
    expect(screen.getByText("Engineers")).toBeInTheDocument();
  });

  it("toggles light/dark (dark is the default) and remembers it", async () => {
    setSessionId("s2");
    renderWithProviders(<UserSettings />);
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    await openMenu();
    await userEvent.click(await screen.findByText(/Theme: Light/));
    expect(document.documentElement.classList.contains("light")).toBe(true);
    expect(localStorage.getItem("lift-theme")).toBe("light");
  });

  it("logout clears the session", async () => {
    setSessionId("s3");
    renderWithProviders(<UserSettings />);
    await openMenu();
    await userEvent.click(await screen.findByText("Logout"));
    await waitFor(() => expect(getSessionId()).toBe(""));
  });
});

describe("UserSettings language picker", () => {
  async function renderWithLanguages(list: { code: string; name: string; nativeName: string; dir: "ltr" | "rtl" }[]) {
    vi.resetModules();
    const setLanguage = vi.fn();
    vi.doMock("@/lib/useLanguages", () => ({ useLanguages: () => ({ languages: list, current: "en", setLanguage }) }));
    const { renderWithProviders: render } = await import("@/test/render");
    const { UserSettings: Menu } = await import("./UserSettings");
    setSessionId("lang");
    render(<Menu />);
    await openMenu();
    return setLanguage;
  }
  const en = { code: "en", name: "English", nativeName: "English", dir: "ltr" as const };
  const ar = { code: "ar", name: "Arabic", nativeName: "العربية", dir: "rtl" as const };

  it("is hidden when only one language exists", async () => {
    await renderWithLanguages([en]);
    await screen.findByText("Logout");
    expect(screen.queryByText("Language")).not.toBeInTheDocument();
  });

  it("lists every language by its own name and switches on click", async () => {
    const setLanguage = await renderWithLanguages([en, ar]);
    expect(await screen.findByText("Language")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("radio", { name: "العربية" }));
    expect(setLanguage).toHaveBeenCalledWith("ar");
  });
});
