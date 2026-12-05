import "@testing-library/jest-dom/vitest";
import { afterAll, afterEach, beforeAll, vi } from "vitest";
import { cleanup } from "@testing-library/react";
import { server } from "./msw/server";
import { queryClient } from "@/lib/queryClient";

// --- MSW: fail loudly on any request we forgot to mock, instead of silently hanging. ---
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

// --- React Testing Library cleanup + app state reset between tests. ---
afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  queryClient.clear();
  document.documentElement.className = "";
  document.documentElement.removeAttribute("dir");
  document.documentElement.removeAttribute("data-color-theme");
  document.documentElement.removeAttribute("data-bold-boost");
  document.documentElement.style.cssText = "";
});

// Query retries default to 1 in the app (queryClient.ts); tests want failures to surface
// immediately instead of waiting out a retry delay.
queryClient.setDefaultOptions({ queries: { retry: false, refetchOnWindowFocus: false } });

// --- jsdom polyfills the app (or its libraries) touch but jsdom doesn't implement. ---
if (!window.matchMedia) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

class MockResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal("ResizeObserver", MockResizeObserver);

class MockIntersectionObserver {
  root = null;
  rootMargin = "";
  thresholds: number[] = [];
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}
vi.stubGlobal("IntersectionObserver", MockIntersectionObserver);

if (!window.HTMLElement.prototype.scrollTo) {
  window.HTMLElement.prototype.scrollTo = vi.fn();
}
window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;

// Radix UI's Select (used throughout Reports/Dashboard/Login) calls these pointer-capture APIs
// on its trigger/viewport, which jsdom doesn't implement at all — every interaction throws
// "target.hasPointerCapture is not a function" without this.
if (!window.HTMLElement.prototype.hasPointerCapture) {
  window.HTMLElement.prototype.hasPointerCapture = vi.fn(() => false);
}
if (!window.HTMLElement.prototype.setPointerCapture) {
  window.HTMLElement.prototype.setPointerCapture = vi.fn();
}
if (!window.HTMLElement.prototype.releasePointerCapture) {
  window.HTMLElement.prototype.releasePointerCapture = vi.fn();
}
if (!window.HTMLElement.prototype.scrollIntoView) {
  window.HTMLElement.prototype.scrollIntoView = vi.fn();
}

// jsdom's real URL.createObjectURL implementation throws on Blobs it didn't construct itself
// (e.g. one MSW builds internally for a response body) — always replace it with a plain stub
// rather than only filling the gap when it's missing. Individual tests may still override the
// return value with vi.spyOn when they need a specific blob: URL.
URL.createObjectURL = vi.fn(() => "blob:mock-url");
URL.revokeObjectURL = vi.fn();

// --- Third-party libraries that don't run meaningfully under jsdom. ---

// framer-motion: keep real components (so props/children still render) but skip animation work.
vi.mock("framer-motion", async () => {
  const actual = await vi.importActual<typeof import("framer-motion")>("framer-motion");
  return { ...actual, AnimatePresence: actual.AnimatePresence };
});

// lenis: smooth-scroll library with no jsdom-relevant behavior — used by the Landing page.
vi.mock("lenis", () => ({
  default: class MockLenis {
    destroy() {}
    raf() {}
    on() {}
    off() {}
  },
}));

// echarts-for-react: rendering real canvas charts is both unsupported in jsdom and not what
// these tests assert on. Stub renders the built `option` as JSON in a queryable node instead —
// tests assert on chart *data* (series/categories/values), not pixels.
vi.mock("@ds/charts/EChart", () => {
  const React = require("react");
  const EChart = ({ option }: { option: unknown }) =>
    React.createElement("div", {
      "data-testid": "echart",
      "data-option": JSON.stringify(option),
    });
  return { EChart };
});

// uPlot needs a real canvas; tests assert on the series the chart was given, not pixels.
vi.mock("@ds/charts/TimeSeriesChart", () => {
  const React = require("react");
  const TimeSeriesChart = React.forwardRef(({ series }: { series: { label: string }[] }, ref: unknown) => {
    React.useImperativeHandle(ref, () => ({ setData() {}, resetZoom() {}, toPng: () => null, getData: () => ({ x: [], series: [] }) }));
    return React.createElement("div", { "data-testid": "timeseries", "data-series": JSON.stringify(series.map((s) => s.label)) });
  });
  return { TimeSeriesChart };
});
