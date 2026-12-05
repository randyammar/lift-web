# LIFT-Demo — lift.ai web app on mock data

A copy of the LIFT web front end (`Sole/Source/Development/Solutions/Nybl.VisionAI/Nybl.VisionAI.Web/web`,
local `LIFT_WEB` branch) that runs with **no gateway, Director or historian**. Every API call is answered in the
browser from one mock data file, and live values tick every 3 seconds.

## Run it

```powershell
cd "C:\Dev\Nybl Core\LIFT-Demo"
npm install
npm run dev
```

Open the URL Vite prints (default http://localhost:5173), click **Sign In** and log in with **any** username and
password (the server field can stay as it is).

## The demo field

`src/mock/demo-data.json` is the mock data file:

- **North Region** with 3 fields (Field Alpha, Field Bravo, Field Charlie), 3 gathering centres, 2 operators.
- **24 wells**: 17 ESP, 6 SRP (rod pump) and 1 natural-flow well, on the GIS map with real-looking coordinates.
  Natural-flow stands in for PCP, which is not an asset type in this app.
- Per-well profiles: frequency, pressures, temperatures, motor current/load, rates (oil/water/gas/liquid), water cut,
  data integrity, predicted run life, failure-prediction confidences, VFD / choke / stroke optimization opportunities.
- Status mix for the map legend: ALP-104 and CHL-302 down, BRV-203 no communication, BRV-206 functionally down.
- Active alarms, beacon (FPI) history, alarm history, recorded events, documents, well-test history per well,
  plot collections, Lift Reports optimization details, diagnostics.

## How it works

- `src/mock/handlers.ts` answers every gateway route (`/api/...`) with [MSW](https://mswjs.io). It is a port of
  `e2e/support/mockGateway.ts` (same routes, same response shapes) driven by the demo JSON:
  - tag values come from the well profiles with a slow drift over time; field / region / operator totals are
    summed from the wells, so the map panels, dashboards and lists agree;
  - `/api/live` is a Server-Sent Events stream (the app's `VITE_REALTIME_TRANSPORT=sse` mode) that pushes the
    subscribed tags every 3 seconds;
  - the historian returns trends from the same drift function, so history joins the live value;
  - ESP pump and motor curves, SRP dynagraph cards (surface and downhole), polished-rod motion and gearbox torque
    are generated per well;
  - writes (acknowledge alarms and beacons, remarks, pump start/stop and frequency setpoints, recorded events,
    documents, well tests, plot collections, units) are kept in memory until the page reloads;
  - report jobs run and finish; downloads are real `.pdf`, `.xlsx` and `.zip` files built in the browser
    (`src/mock/files.ts`).
- `src/main.tsx` starts the mock worker before the app renders when `VITE_DEMO=true` (set in `.env`). Set it to
  `false` and set `VITE_GATEWAY_URL` to point the app at a real gateway again.
- A request the mock does not know returns 404 and logs `[LIFT demo] unmocked ...` in the browser console.

The map's base tiles come from the internet (OpenStreetMap); everything else works offline.

## Changing the data

Edit `src/mock/demo-data.json` directly, or change the generator and rebuild it:

```powershell
npm run demo:data
```

`scripts/generate-demo-data.mjs` is seeded, so it always produces the same file. It reads the shapes it needs
from `tests/fixtures/*.json`.
