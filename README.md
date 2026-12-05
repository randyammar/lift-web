# LIFT Web — artificial-lift monitoring demo

LIFT is a web front end for monitoring and optimizing **artificial-lift oil wells**: electric submersible pumps
(ESP), sucker-rod pumps (SRP) and progressing-cavity pumps (PCP). It brings a field's wells onto a GIS map,
streams their live sensor values, raises alarms and failure predictions, and helps engineers find production
gains such as VFD frequency, choke and stroke-rate changes.

This repository is a **self-contained demo** of that app. It needs **no gateway, Director or historian**. Every API
call is answered inside the browser from one mock data file, and live values update every 3 seconds. Clone it,
install it, and the whole app runs on your machine.

---

## Contents

- [What you can do in the demo](#what-you-can-do-in-the-demo)
- [Quick start](#quick-start)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [The demo field](#the-demo-field)
- [How the mock backend works](#how-the-mock-backend-works)
- [Configuration](#configuration)
- [Scripts](#scripts)
- [Testing](#testing)
- [Changing the data](#changing-the-data)

---

## What you can do in the demo

| Area | What it shows |
| --- | --- |
| **Landing page** | Product tour with scroll-driven showcase sections, before sign-in. |
| **GIS map** | All wells on a MapLibre map with clustering, colour-coded status (running, down, no communication, functionally down) and region, field and gathering-centre panels. |
| **Overview dashboards** | Field and well KPIs, production rates, well-status summaries, real-time HMI views, failure-prediction panels and the Valiant dashboard. |
| **ESP monitoring** | Live frequency, pressures, temperatures, motor current and load, plus pump and motor performance curves. |
| **ESP optimization** | Optimization opportunities and the predicted gain for each well. |
| **SRP monitoring** | Surface and downhole dynagraph cards, polished-rod motion and gearbox torque. |
| **PCP** | Views for progressing-cavity wells. |
| **Alarms & beacons** | Active alarms, alarm history, beacon (FPI) history. Acknowledge them and add remarks. |
| **Diagnostics** | Well diagnostics and data-integrity checks. |
| **Pump control** | Start and stop pumps and change frequency setpoints. Changes are kept in memory. |
| **Well test** | Well-test history and new test entries. |
| **Lift reports** | Optimization reports. Jobs run to completion and download real `.pdf`, `.xlsx` and `.zip` files. |
| **Record events & knowledge** | Recorded events and well documents. |
| **Shell tools** | Asset properties, asset trends, tag history, plot collections and the detector editor, opened as windows inside the app shell. |

## Quick start

You need **Node.js 20.19+ or 22.12+** (required by Vite 8) and npm.

```powershell
git clone https://github.com/randyammar/lift-web.git
cd lift-web
npm install
Copy-Item .env.example .env
npm run dev
```

Open the URL Vite prints (by default http://localhost:5173) and click **Sign In**. Any username and password work,
and the server field can stay as it is.

> `.env` turns on demo mode (`VITE_DEMO=true`). If you skip the copy step, the app looks for a real gateway and its
> API calls fail.

The map's base tiles come from OpenStreetMap, so they need an internet connection. Everything else works offline.

## Tech stack

- **React 19**, **TypeScript** and **Vite**
- **React Router** for routing, **TanStack Query** for server state, **Zustand** for client state
- **Tailwind CSS** and **Radix UI** primitives, with shared components in `src/design-system`
- **MapLibre GL** with `react-map-gl` and `supercluster` for the GIS map
- **ECharts** and **uPlot** for charts and trends
- **i18next** for translations
- **MSW (Mock Service Worker)** for the in-browser mock backend
- **Vitest** and Testing Library for unit tests, **Playwright** for end-to-end tests, **oxlint** for linting

## Project structure

```
src/
  main.tsx              App entry; starts the mock backend when VITE_DEMO=true
  App.tsx               Routes: landing (/), login (/login), app shell (/app/*)
  app/                  Global providers (query client, theme, i18n)
  shell/                App shell: icon bar, window frames, navigation, view registry, session
  features/             One folder per module (gis, overview, espMonitoring, srpMonitoring,
                        alarms, liftReports, pumpControl, wellTest, shellTools, landing, ...)
  design-system/        Theme, shared components, chart wrappers, hooks
  enso/                 Platform-level views and charts shared by the modules
  lib/                  API client, realtime transport (SignalR / SSE), utilities
  locales/              Translation strings
  mock/                 Demo backend: handlers, data file, generated file downloads
scripts/
  generate-demo-data.mjs  Seeded generator for src/mock/demo-data.json
tests/fixtures/         Response shapes used by the generator and the tests
e2e/
  mocked/               Playwright suites that run against the mock gateway
  live/                 Playwright suites that need a real gateway
  support/              Shared mock gateway for the e2e tests
public/                 Static assets, landing-page images, the MSW service worker
```

## The demo field

`src/mock/demo-data.json` describes one demo field:

- **North Region**, with 3 fields (Field Alpha, Field Bravo and Field Charlie), 3 gathering centres and 2 operators.
- **24 wells**: 17 ESP, 6 SRP (rod pump) and 1 natural-flow well, placed on the map at realistic coordinates.
  The natural-flow well stands in for PCP, which is not an asset type in this app.
- Profiles for each well: frequency, pressures, temperatures, motor current and load, rates (oil, water, gas and
  liquid), water cut, data integrity, predicted run life, failure-prediction confidence, and VFD, choke and stroke
  optimization opportunities.
- A mix of statuses for the map legend: ALP-104 and CHL-302 are down, BRV-203 has no communication and BRV-206 is
  functionally down.
- Active alarms, beacon (FPI) history, alarm history, recorded events, documents, well-test history for each well,
  plot collections, Lift Reports optimization details and diagnostics.

## How the mock backend works

`src/mock/handlers.ts` answers every gateway route (`/api/...`) with [MSW](https://mswjs.io). It is a port of
`e2e/support/mockGateway.ts`, with the same routes and response shapes, driven by the demo JSON.

- **Live values.** Tag values come from the well profiles and drift slowly over time. Field, region and operator
  totals are summed from the wells, so the map panels, dashboards and lists always agree.
- **Realtime channel.** `/api/live` is a Server-Sent Events stream (the app's `VITE_REALTIME_TRANSPORT=sse` mode).
  It pushes the subscribed tags every 3 seconds.
- **History.** The historian builds trends from the same drift function, so each trend joins up with the live value.
- **Engineering charts.** ESP pump and motor curves, SRP dynagraph cards (surface and downhole), polished-rod motion
  and gearbox torque are generated for each well.
- **Writes.** Acknowledgements, remarks, pump commands, setpoints, recorded events, documents, well tests, plot
  collections and units are kept in memory until the page reloads.
- **Reports.** Report jobs run and finish. Downloads are real files built in the browser (`src/mock/files.ts`).
- **Unknown routes.** A request the mock does not know returns 404 and logs `[LIFT demo] unmocked ...` in the
  browser console.

## Configuration

Settings live in `.env`. Copy `.env.example` to start.

| Variable | Default | Meaning |
| --- | --- | --- |
| `VITE_DEMO` | `true` in `.env.example` | `true` answers every API call from the in-browser mock. `false` sends calls to a real gateway. |
| `VITE_REALTIME_TRANSPORT` | `signalr` | Live-channel transport, `signalr` or `sse`. The mock serves `sse` only. |
| `VITE_GATEWAY_URL` | `http://localhost:5090` | Gateway origin, used when `VITE_DEMO` is not `true`. |

To use a real backend, set `VITE_DEMO=false` and point `VITE_GATEWAY_URL` at your gateway.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the Vite dev server. |
| `npm run build` | Type-checks and builds for production into `dist/`. |
| `npm run preview` | Serves the production build. |
| `npm run lint` | Lints with oxlint. |
| `npm test` | Runs the unit tests once (Vitest). |
| `npm run test:watch` | Runs the unit tests in watch mode. |
| `npm run test:coverage` | Runs the unit tests with a coverage report. |
| `npm run e2e` | Runs the Playwright `mocked` suite against a fresh production build. |
| `npm run e2e:live` | Runs the Playwright `live` suite. A real gateway must be running. |
| `npm run e2e:ui` | Opens the Playwright UI. |
| `npm run demo:data` | Regenerates `src/mock/demo-data.json`. |

## Testing

- **Unit tests** sit next to the code (`*.test.ts`, `*.test.tsx`) and use Vitest, jsdom and Testing Library. Their
  MSW setup is in `src/test/msw`.
- **End-to-end tests** use Playwright. The `mocked` project builds the app, serves it on port 4174 and covers the
  dashboard, overview, configurator, diagnostics, pump control, lift reports, beacon actions, shell tools and more.
  It runs 8 workers, because each browser renders the WebGL map in software.
- The `live` project (`e2e/live`) runs smoke and multi-user tests against a real gateway, which you start
  separately.

Install the Playwright browsers once before the first run:

```powershell
npx playwright install chromium
```

## Changing the data

Edit `src/mock/demo-data.json` directly, or change the generator and rebuild the file:

```powershell
npm run demo:data
```

`scripts/generate-demo-data.mjs` is seeded, so it always produces the same file. It reads the shapes it needs from
`tests/fixtures/*.json`.
