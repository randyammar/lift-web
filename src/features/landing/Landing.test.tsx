import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithProviders } from "@/test/render";
import en from "@/locales/en/translation.json";
import { Landing } from "./Landing";

describe("Landing", () => {
  it("renders the hero and every Sign In link goes to /login", () => {
    renderWithProviders(<Landing />, { route: "/" });

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(en.Landing_HeroTitle);
    const signIn = screen.getAllByRole("link", { name: new RegExp(en.Landing_SignIn, "i") });
    expect(signIn.length).toBeGreaterThan(0);
    for (const link of signIn) expect(link).toHaveAttribute("href", "/login");
  });

  it("shows only real captures from /assets/landing", () => {
    const { container } = renderWithProviders(<Landing />, { route: "/" });
    const images = [...container.querySelectorAll("img")].map((img) => img.getAttribute("src"));
    expect(images.length).toBeGreaterThan(0);
    for (const src of images) expect(src).toMatch(/^\/assets\/landing\/[a-z-]+-(dark|light)\.webp$/);
  });
});
