// Builds src/mock/demo-data.json — the single mock data file LIFT-Demo runs on.
// Seeded (same output every run). Run: npm run demo:data
//
// Starts from the shapes in tests/fixtures (captured from the real gateway) and scales them up to a
// demo oilfield: 1 region, 3 fields, 24 wells (ESP, SRP, natural flow), with per-well tag profiles,
// alarms, beacons, recorded events, documents, well tests and report data. src/mock/handlers.ts serves it.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const fixture = (n) => JSON.parse(readFileSync(path.resolve(here, `../tests/fixtures/${n}.json`), "utf8"));
const out = path.resolve(here, "../src/mock/demo-data.json");
const auth = fixture("auth"), lift = fixture("lift"), e2e = fixture("lift-e2e");
const p5 = fixture("lift-p5"), p6 = fixture("lift-p6"), p7 = fixture("lift-p7"), p10 = fixture("lift-p10");

// --- seeded random -----------------------------------------------------------------------------
let seed = 20261205;
function rand() {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const between = (a, b, d = 1) => Number((a + rand() * (b - a)).toFixed(d));
const int = (a, b) => a + Math.floor(rand() * (b - a + 1));
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const pad = (n, w = 2) => String(n).padStart(w, "0");
const TODAY = Date.UTC(2026, 11, 5, 8, 0, 0);
const DAY = 86400000;
const iso = (ms) => new Date(ms).toISOString().slice(0, 19); // gateway sends local-style timestamps without Z
const guid = () => "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/x/g, () => Math.floor(rand() * 16).toString(16));

// --- tag catalog: what every well property is, its unit and normal range -----------------------
// Used for tag values, /api/tags/describe, tag search, asset properties and the units tool.
const catalog = [
  // category, name, unit, unitType, [min, max], decimals, applies-to (esp/srp/nf/all), description
  ["Motor", "MotorFrequency", "Hz", "Frequency", [46, 60], 1, "esp", "Drive output frequency"],
  ["Motor", "MotorCurrent", "A", "Current", [32, 78], 1, "esp", "Motor current (avg of phases)"],
  ["Motor", "MotorVoltage", "V", "Voltage", [1900, 2500], 0, "esp", "Motor voltage"],
  ["Motor", "MotorTemperature", "degF", "Temperature", [190, 275], 1, "esp", "Winding temperature"],
  ["Motor", "MotorLoad", "%", "Percent", [55, 92], 1, "esp", "Motor load"],
  ["Motor", "Vibration", "g", "Acceleration", [0.15, 0.9], 2, "esp", "Downhole vibration"],
  ["Pump", "IntakePressure", "psi", "Pressure", [450, 1500], 1, "esp", "Pump intake pressure (PIP)"],
  ["Pump", "DischargePressure", "psi", "Pressure", [2700, 3500], 1, "esp", "Pump discharge pressure"],
  ["Pump", "IntakeTemperature", "degF", "Temperature", [155, 225], 1, "esp", "Pump intake temperature"],
  ["Pump", "PumpEfficiency", "%", "Percent", [48, 72], 1, "esp", "Hydraulic efficiency"],
  ["Rod Pump", "StrokesPerMinute", "spm", "Speed", [5, 11], 1, "srp", "Pumping speed"],
  ["Rod Pump", "PumpFillage", "%", "Percent", [62, 98], 1, "srp", "Downhole pump fillage"],
  ["Rod Pump", "PeakPolishedRodLoad", "lbf", "Force", [14000, 22000], 0, "srp", "Peak polished rod load"],
  ["Rod Pump", "MinPolishedRodLoad", "lbf", "Force", [4000, 8000], 0, "srp", "Minimum polished rod load"],
  ["Rod Pump", "GearboxTorque", "%", "Percent", [45, 88], 1, "srp", "Gearbox loading"],
  ["Wellhead", "TubingPressure", "psi", "Pressure", [160, 420], 1, "all", "Wellhead tubing pressure"],
  ["Wellhead", "CasingPressure", "psi", "Pressure", [70, 280], 1, "all", "Wellhead casing pressure"],
  ["Wellhead", "FlowlineTemperature", "degF", "Temperature", [95, 155], 1, "all", "Flowline temperature"],
  ["Wellhead", "ChokeSize", "1/64 in", "Length", [24, 64], 0, "all", "Choke bean size"],
  ["Production", "OilRate", "bbl/d", "LiquidRate", [0, 0], 1, "all", "Measured/estimated oil rate"],
  ["Production", "WaterRate", "bbl/d", "LiquidRate", [0, 0], 1, "all", "Water rate"],
  ["Production", "LiquidRate", "bbl/d", "LiquidRate", [0, 0], 1, "all", "Total liquid rate"],
  ["Production", "GasRate", "scf/d", "GasRate", [0, 0], 0, "all", "Gas rate"],
  ["Production", "WaterCut", "%", "Percent", [0, 0], 1, "all", "Water cut"],
  ["Production", "CalculatedOilRate", "bbl/d", "LiquidRate", [0, 0], 1, "all", "VFM calculated oil rate"],
  ["Production", "CalculatedWaterRate", "bbl/d", "LiquidRate", [0, 0], 1, "all", "VFM calculated water rate"],
  ["Analytics", "OilOpportunity", "bbl/d", "LiquidRate", [0, 0], 1, "esp", "VFD optimized oil opportunity"],
  ["Analytics", "ChokeOilOpportunity", "bbl/d", "LiquidRate", [0, 0], 1, "all", "Choke optimized oil opportunity"],
  ["Analytics", "StrokeOilOpportunity", "bbl/d", "LiquidRate", [0, 0], 1, "srp", "Stroke optimized oil opportunity"],
  ["Analytics", "DataIntegrity", "%", "Percent", [0, 0], 0, "all", "Data integrity score"],
  ["Analytics", "PredictedRunlifeDays", "days", "Time", [0, 0], 0, "all", "Predicted remaining run life"],
  ["Analytics", "RunlifeConfidence", "%", "Percent", [0, 0], 0, "all", "Run life prediction confidence"],
  ["Analytics", "FPIndicator", "", "", [0, 0], 2, "esp", "Failure probability indicator"],
  ["Analytics", "GasInterferenceConfidence", "%", "Percent", [2, 40], 0, "esp", "Gas interference confidence"],
  ["Analytics", "TubingObstructionConfidence", "%", "Percent", [1, 25], 0, "esp", "Tubing obstruction confidence"],
  ["Analytics", "TubingLeakConfidence", "%", "Percent", [1, 20], 0, "esp", "Tubing leak confidence"],
  ["Analytics", "IntakeObstructionConfidence", "%", "Percent", [1, 30], 0, "esp", "Intake obstruction confidence"],
  ["Analytics", "MotorOverheatingConditionIndex", "", "", [0.05, 0.6], 2, "esp", "Motor overheating index"],
  ["Analytics", "CableStressConfidence", "%", "Percent", [1, 22], 0, "esp", "Cable stress confidence"],
];

// --- assets --------------------------------------------------------------------------------------
const T = { REGION: 18, FIELD: 13, ESP: 7, SRP: 5, NF: 4, OP: 105, GC: 19, PUMP: 8, MOTOR: 9, PROT: 10, CABLE: 11 };
const typeName = { 18: "Region", 13: "Field", 7: "ESP Well", 5: "SRP Well", 4: "Natural Flow Well", 105: "Operator", 19: "Gathering Center", 8: "ESP", 9: "ESP Motor", 10: "ESP Protector", 11: "ESP Cable" };
let assetId = 1;
const asset = (name, displayName, typeId, extra = {}) => ({ id: assetId++, guid: guid(), name, displayName, assetTypeId: typeId, assetType: typeName[typeId], locationId: 0, description: "", ...extra });

const region = asset("REGION-1", "North Region", T.REGION);
const fieldDefs = [
  ["FIELD-1", "Field Alpha", "ALP", 23.62, 57.86, [["esp", 8], ["srp", 2]], "GC-1"],
  ["FIELD-2", "Field Bravo", "BRV", 23.46, 58.06, [["esp", 5], ["srp", 3]], "GC-2"],
  ["FIELD-3", "Field Charlie", "CHL", 23.78, 57.68, [["esp", 4], ["srp", 1], ["nf", 1]], "GC-3"],
];
const operators = [asset("OP-1", "North Operations", T.OP), asset("OP-2", "South Operations", T.OP)];
const fields = [], wells = [], gatheringCenters = [], components = {};
const relationships = [];
let relId = 1;
const relate = (parent, child) => relationships.push({ id: relId++, parentAssetId: parent.id, childAssetId: child.id, parentRelationshipId: 0 });
for (const op of operators) relate(region, op);

const statusPlan = { "ALP-104": 0, "BRV-203": -3, "BRV-206": 2, "CHL-302": 0 }; // a few wells not running normally
for (const [fname, fdisplay, code, lat, lng, mix, gcName] of fieldDefs) {
  const field = asset(fname, fdisplay, T.FIELD, { lat, lng });
  fields.push(field);
  relate(region, field);
  const gc = asset(gcName, `Gathering Center ${gcName.slice(3)}`, T.GC, { lat: lat + 0.01, lng: lng - 0.012 });
  gatheringCenters.push(gc);
  relate(field, gc);
  let n = 1;
  for (const [kind, count] of mix) {
    for (let k = 0; k < count; k++, n++) {
      const num = Number(fname.slice(-1)) * 100 + n;
      const name = `${code}-${num}`;
      const typeId = kind === "esp" ? T.ESP : kind === "srp" ? T.SRP : T.NF;
      const angle = rand() * Math.PI * 2, dist = 0.015 + rand() * 0.07;
      const w = asset(name, `${fdisplay.split(" ")[1]} ${num}`, typeId, {
        kind, field: fname, station: gcName,
        operator: operators[(n + Number(fname.slice(-1))) % 2].name,
        lat: Number((lat + Math.sin(angle) * dist).toFixed(5)), lng: Number((lng + Math.cos(angle) * dist).toFixed(5)),
      });
      wells.push(w);
      relate(field, w);
      relate(operators.find((o) => o.name === w.operator), w);
      if (kind === "esp") {
        components[name] = [
          asset(`PUMP-${num}`, `Pump ${num}`, T.PUMP), asset(`MOTOR-${num}`, `Motor ${num}`, T.MOTOR),
          asset(`PROT-${num}`, `Protector ${num}`, T.PROT), asset(`CABLE-${num}`, `Cable ${num}`, T.CABLE),
        ].map(({ id, name: cn, displayName, assetTypeId }) => ({ id, name: cn, displayName, assetTypeId }));
      }
    }
  }
}

// --- per-well tag profiles -------------------------------------------------------------------------
const remarksPool = ["", "", "", "", "Pump tripped twice last week, monitoring", "Scale treatment scheduled", "Waiting on VFD tuning", "High water cut trend under review", "Choke changed to 48/64"];
const profiles = {};
for (const w of wells) {
  const status = statusPlan[w.name] ?? 1;
  const running = status === 1 || status === 2;
  const liquid = w.kind === "esp" ? between(900, 3200) : w.kind === "srp" ? between(180, 650) : between(400, 1100);
  const wc = between(18, 82);
  const oil = Number((liquid * (1 - wc / 100)).toFixed(1));
  const water = Number((liquid - oil).toFixed(1));
  const p = {
    WellName: w.name,
    Status: status,
    ProducingMethod: w.kind === "esp" ? "ESP" : w.kind === "srp" ? "SRP" : "Natural Flow",
    Station: w.station,
    HasVfd: w.kind === "esp" ? (rand() < 0.8 ? 1 : 0) : 0,
    Fpi: w.kind === "esp" && rand() < 0.3 ? 1 : 0,
    WellUserRemarks: pick(remarksPool),
    PumpStartDate: iso(TODAY - int(40, 900) * DAY) + "Z",
    OptimizePumpForMaxProduction: 1,
    EnableChokeOptimization: 1,
    LiquidRate: running ? liquid : 0,
    OilRate: running ? oil : 0,
    WaterRate: running ? water : 0,
    WaterCut: wc,
    GasRate: running ? Math.round(oil * between(350, 900, 0)) : 0,
    CalculatedOilRate: running ? Number((oil * between(0.93, 1.07, 3)).toFixed(1)) : 0,
    CalculatedWaterRate: running ? Number((water * between(0.93, 1.07, 3)).toFixed(1)) : 0,
    DataIntegrity: status === -3 ? int(20, 45) : int(58, 99),
    PredictedRunlifeDays: status === 0 ? 0 : int(15, 720),
    RunlifeConfidence: int(62, 95),
    OilOpportunity: w.kind === "esp" && running ? between(0, 260) : 0,
    ChokeOilOpportunity: running ? between(0, 140) : 0,
    StrokeOilOpportunity: w.kind === "srp" && running ? between(0, 60) : 0,
    VfdAdditionalWater: w.kind === "esp" && running ? between(0, 220) : 0,
    ChokeAdditionalWater: running ? between(0, 120) : 0,
    StrokeWaterOpportunity: w.kind === "srp" && running ? between(0, 50) : 0,
  };
  p.FPIndicator = p.Fpi ? between(0.55, 0.92, 2) : between(0.02, 0.35, 2);
  for (const [, name, , , [lo, hi], d, appliesTo] of catalog) {
    if (p[name] !== undefined || lo === hi) continue;
    if (appliesTo !== "all" && appliesTo !== w.kind) continue;
    p[name] = running || /Pressure|Temperature|ChokeSize/.test(name) ? between(lo, hi, d) : 0;
  }
  if (!running && w.kind === "esp") Object.assign(p, { MotorFrequency: 0, MotorCurrent: 0, MotorLoad: 0, Vibration: 0 });
  profiles[w.name] = p;
}

// --- alarms, detectors, beacons --------------------------------------------------------------------
const detectorDefs = [
  ["High Motor Temp", "High Limit", 4, "MotorTemperature", "Motor temperature high", "esp"],
  ["Low Intake Pressure", "Low Limit", 3, "IntakePressure", "Intake pressure low", "esp"],
  ["High Vibration", "High Limit", 3, "Vibration", "Vibration above limit", "esp"],
  ["Motor Overload", "High Limit", 4, "MotorCurrent", "Motor current above nameplate", "esp"],
  ["Low Pump Fillage", "Low Limit", 2, "PumpFillage", "Pump fillage below 70 %", "srp"],
  ["Well Down", "State Change", 4, "Status", "Well stopped", "all"],
  ["Communication Loss", "Stale Data", 2, "Status", "No data received for 30 min", "all"],
  ["High Water Cut", "High Limit", 1, "WaterCut", "Water cut increasing", "all"],
];
const detectors = detectorDefs.map(([name, type, severity, prop, , kind], i) => ({
  id: i + 1, detectorGuid: guid(), detectorName: name, name, detectorDescription: `${name} detector`, description: `${name} detector`,
  detectorType: type, severity, isEnabled: true,
  watchingTags: wells.filter((w) => kind === "all" || w.kind === kind).map((w) => `${w.name}.${prop}`),
}));
const alarmFor = (w, di, ms, extra = {}) => {
  const d = detectorDefs[di];
  return { detector: detectors[di], tagName: `${w.name}.${d[3]}`, message: d[4], display: `${w.name} ${d[4].toLowerCase()}`, severity: d[2], ms, ...extra };
};
const espWells = wells.filter((w) => w.kind === "esp"), srpWells = wells.filter((w) => w.kind === "srp");
const active = [
  alarmFor(wells.find((w) => w.name === "ALP-104"), 5, TODAY - 5 * 3600000),
  alarmFor(wells.find((w) => w.name === "CHL-302"), 5, TODAY - 26 * 3600000),
  alarmFor(wells.find((w) => w.name === "BRV-203"), 6, TODAY - 2 * 3600000),
  alarmFor(espWells[2], 0, TODAY - 50 * 60000),
  alarmFor(espWells[5], 1, TODAY - 3 * 3600000),
  alarmFor(espWells[7], 2, TODAY - 9 * 3600000, { ack: true }),
  alarmFor(espWells[9], 3, TODAY - 30 * 60000),
  alarmFor(srpWells[1], 4, TODAY - 7 * 3600000),
  alarmFor(srpWells[3], 4, TODAY - 20 * 3600000, { ack: true }),
  alarmFor(wells[11], 7, TODAY - 40 * 3600000),
];
const triggeredAlarms = active.map((a) => ({
  alarmGuid: guid(), detectorGuid: a.detector.detectorGuid, detectorName: a.detector.detectorName,
  alarmMessage: a.message, alarmDisplayMessage: a.display, currentState: "Triggered",
  triggerTimeStamp: iso(a.ms), returnedToNormalTimeStamp: null, severity: a.severity,
  isAcknowledged: !!a.ack, tagName: a.tagName, wellName: a.tagName.split(".")[0],
}));

const actionsTemplate = p6.beacons.beacons[0].eventActions;
const users = ["operator1", "operator2", "j.smith", "a.khan", "m.rashid"];
const beaconOf = (a, id, acked) => {
  const well = wells.find((w) => w.name === a.tagName.split(".")[0]);
  const prop = a.tagName.split(".")[1];
  const cat = catalog.find((c) => c[1] === prop);
  return {
    id, transactionId: `t${id}`, eventActions: actionsTemplate, directorId: 3, timestamp: iso(a.ms), severity: a.severity,
    message: a.message, displayMessage: a.message, displayName: well.displayName, detectorName: a.detector.detectorName,
    detectorGuid: a.detector.detectorGuid, tagName: a.tagName, asset: well.name, unit: cat?.[2] ?? "",
    value: String(profiles[well.name][prop] ?? ""),
    isAcknowledged: acked, acknowledgedBy: acked ? pick(users) : null,
    acknowledgedTimestamp: acked ? iso(a.ms + int(10, 240) * 60000) : null, acknowledgementComment: acked ? pick(["seen", "Field crew informed", "Monitoring", "Known issue"]) : null,
    cached: null,
  };
};
const beacons = active.map((a, i) => beaconOf(a, i + 1, !!a.ack));
const history = Array.from({ length: 90 }, (_, i) => {
  const w = pick(wells);
  const options = detectorDefs.map((d, k) => [d, k]).filter(([d]) => d[5] === "all" || d[5] === w.kind);
  const [, k] = pick(options);
  return beaconOf(alarmFor(w, k, TODAY - int(1, 60 * 24) * 3600000), 500 + i, rand() < 0.85);
}).sort((a, b) => b.timestamp.localeCompare(a.timestamp));

const alarmHistory = history.flatMap((b) => {
  const base = { detectorId: b.detectorGuid, detectorType: detectors.find((d) => d.detectorGuid === b.detectorGuid)?.detectorType ?? "", detectorName: b.detectorName, tagName: b.tagName, alarmId: `A-${b.id}`, alarmDisplayMessage: `${b.asset} ${b.message.toLowerCase()}`, alarmSeverity: b.severity };
  const ev = [{ ...base, eventTimeStamp: b.timestamp, eventId: `E-${b.id}-1`, eventType: "Triggered", eventMessage: b.message, acknowledgedBy: null, acknowledgementComment: null }];
  if (b.isAcknowledged) ev.push({ ...base, eventTimeStamp: b.acknowledgedTimestamp, eventId: `E-${b.id}-2`, eventType: "Acknowledged", eventMessage: "Acknowledged", acknowledgedBy: b.acknowledgedBy, acknowledgementComment: b.acknowledgementComment });
  if (rand() < 0.8) ev.push({ ...base, eventTimeStamp: iso(Date.parse(b.timestamp + "Z") + int(1, 30) * 3600000), eventId: `E-${b.id}-3`, eventType: "Returned To Normal", eventMessage: "Returned to normal", acknowledgedBy: null, acknowledgementComment: null });
  return ev;
});

// --- recorded events, documents, well tests ----------------------------------------------------------
const eventTypes = [...p5.recordedEvents.types, { id: 3, typeName: "ESP Failure" }, { id: 4, typeName: "Electrical Fault" }, { id: 5, typeName: "Rod Part" }, { id: 6, typeName: "Stimulation" }];
let eventId = 600;
const recordedEvents = Array.from({ length: 36 }, () => {
  const w = pick(wells);
  const failure = rand() < 0.35;
  const start = TODAY - int(2, 240) * DAY + int(6, 16) * 3600000;
  const type = failure ? pick(w.kind === "srp" ? ["Rod Part", "Electrical Fault"] : ["ESP Failure", "Electrical Fault"]) : pick(["Pump Change", "Workover", "Stimulation"]);
  return {
    id: eventId++, asset: w.name, assetDisplayName: w.displayName, cycleAddTimestamp: iso(start - int(1, 5) * DAY), username: pick(users),
    startTimestamp: iso(start), endTimestamp: failure ? null : iso(start + int(1, 4) * DAY),
    externalEventType: type, internalEventType: failure ? "REPORTED FAILURE" : "SCHEDULED MAINTENANCE",
    comments: failure ? pick(["Motor shorted to ground", "Low insulation resistance", "Tripped on underload", "Rod parted at 3,400 ft"]) : pick(["Planned swap", "Upsized pump", "Acid job", "Replaced tubing string", "Routine workover"]),
  };
}).sort((a, b) => b.startTimestamp.localeCompare(a.startTimestamp));

const docTemplates = [
  ["Completion report", "As-built completion", "Completion Generator", ".pdf"],
  ["ESP design sheet", "Pump sizing and curves", null, ".xlsx"],
  ["Workover program", "Planned workover steps", null, ".docx"],
  ["Well schematic", "Current downhole schematic", null, ".pdf"],
  ["Production test summary", "Monthly test summary", "Well Test Generator", ".pdf"],
  ["Electrical inspection", "VFD and transformer inspection", null, ".pdf"],
  ["Rod string design", "Taper design and loads", null, ".xlsx"],
  ["HSE permit", "Permit to work", null, ".pdf"],
];
let docId = 300, verId = 400;
const documents = docTemplates.map(([name, description, generator, ext], i) => {
  const linked = Array.from(new Set(Array.from({ length: int(1, 4) }, () => pick(wells)))).map((w) => ({ id: w.id, name: w.name, displayName: w.displayName }));
  const created = TODAY - int(30, 300) * DAY;
  const nVersions = int(1, 3);
  const versions = Array.from({ length: nVersions }, (_, v) => {
    const latest = v === 0;
    const base = name.toLowerCase().replace(/[^a-z]+/g, "-");
    return {
      id: verId++, guid: guid(), description: latest ? "Latest revision" : `Revision ${nVersions - v}`, fileExtension: ext, originalFileName: base,
      displayFileName: `${base}-v${nVersions - v}${ext}`, fileSizeMb: between(0.2, 4.5, 2).toFixed(2), uploadedDate: iso(created + (nVersions - v) * 7 * DAY),
      username: pick(users), versionMode: latest ? "Latest Version" : "Previous Versions",
    };
  });
  return {
    id: docId++, name, reportGenerator: generator ? { name: generator, reportName: `${name} (generated)`, lastGenerated: iso(TODAY - int(1, 20) * DAY) } : null,
    description, visibility: i % 4 === 3 ? "Private" : "Public", username: pick(users), createdDate: iso(created), modifiedDate: versions[0].uploadedDate,
    canEdit: true, assets: linked, versions,
  };
});

let testId = 100;
const wellTests = {};
for (const w of wells) {
  const p = profiles[w.name];
  const liquid = p.LiquidRate || between(300, 1500);
  wellTests[w.name] = Array.from({ length: 6 }, (_, m) => {
    const drift = 1 - m * between(0.005, 0.03, 3);
    const l = liquid * drift, wc = Math.min(0.95, p.WaterCut / 100 - m * 0.01);
    const oil = Math.round(l * (1 - wc)), water = Math.round(l - oil), gas = Math.round(oil * between(400, 800, 0));
    const start = TODAY - (m * 30 + int(3, 8)) * DAY;
    return {
      id: testId++, wellName: w.name, testStartDate: iso(start), testEndDate: iso(start + DAY), validatedBy: pick(["J. Smith", "A. Khan", "M. Rashid", "S. Patel"]),
      oilRate: oil, waterRate: water, gasRate: gas, totalLiquidRate: oil + water,
      waterRatioText: (water / Math.max(1, oil + water)).toFixed(2), gasOilRatioText: (gas / Math.max(1, oil)).toFixed(2),
      waterCutText: (water / Math.max(1, oil + water)).toFixed(2), gasLiquidRatioText: (gas / Math.max(1, oil + water)).toFixed(2), isLatest: m === 0,
    };
  });
}

// --- GIS -------------------------------------------------------------------------------------------
let markerId = 100;
const wellMarker = (w) => ({
  id: markerId++, markerGuid: guid(), name: w.name, displayName: w.displayName,
  markerType: w.kind === "esp" ? "EspWellMarker" : w.kind === "srp" ? "SrpWellMarker" : "NaturalFlowMarker",
  asset: { id: w.id, guid: w.guid, name: w.name, displayName: w.displayName, assetTypeId: w.assetTypeId },
  coordinates: [[w.lat, w.lng]],
  properties: { ProductionAlarm: { tag: `${w.name}.Status`, value: null }, CurrentProduction: { tag: `${w.name}.OilRate`, value: null } },
  actions: [{ guid: guid(), trigger: "MouseHover", triggerGuid: guid(), actionGuid: guid(), action: "ShowWellInfo", arguments: null }],
});
const layer = (id, name, markers) => ({ id, name, displayName: name, displayOrder: id, isInitiallyVisible: true, zoomRangeMin: 0, zoomRangeMax: 0, isDynamic: false, isSelectable: true, markers });
const gis = {
  properties: { ...e2e.gis.properties, Provider: "OpenStreetMap", InitialZoomLevel: "10", InitialCenter: "23.62, 57.88" },
  layerCollections: [
    { id: 1, name: "Wells", displayName: "Wells", displayOrder: 1, isInitiallyVisible: true, layers: [
      layer(10, "ESP", wells.filter((w) => w.kind === "esp").map(wellMarker)),
      layer(11, "SRP", wells.filter((w) => w.kind === "srp").map(wellMarker)),
      layer(12, "Natural Flow", wells.filter((w) => w.kind === "nf").map(wellMarker)),
    ] },
    { id: 2, name: "Facilities", displayName: "Facilities", displayOrder: 2, isInitiallyVisible: true, layers: [
      layer(20, "Fields", fields.map((f) => ({ id: markerId++, markerGuid: guid(), name: f.name, displayName: f.displayName, markerType: "FieldMarker", asset: { id: f.id, guid: f.guid, name: f.name, displayName: f.displayName, assetTypeId: f.assetTypeId }, coordinates: [[f.lat, f.lng]], properties: {}, actions: [] }))),
      layer(21, "Gathering Centers", gatheringCenters.map((g) => ({ id: markerId++, markerGuid: guid(), name: g.name, displayName: g.displayName, markerType: "FacilityMarker", asset: { id: g.id, guid: g.guid, name: g.name, displayName: g.displayName, assetTypeId: g.assetTypeId }, coordinates: [[g.lat, g.lng]], properties: {}, actions: [] }))),
    ] },
  ],
};

// --- lift reports: ESP optimization details per well ----------------------------------------------------
const optTemplate = p7.optimization["WELL-A"];
const optimization = {};
for (const w of espWells) {
  const p = profiles[w.name];
  const s = (p.LiquidRate || 800) / optTemplate.currentTotalLiquidRate;
  const o = {};
  for (const [k, v] of Object.entries(optTemplate)) o[k] = typeof v === "number" && !/^(optimizePump|enableChoke)/.test(k) && !/Pressure|Pwf|Pip|Temperature|Frequency|Lift|gvf|GVF|Velocity|Ratio/.test(k) ? Number((v * s).toFixed(2)) : v;
  Object.assign(o, {
    motorFrequency: p.MotorFrequency, optimizedFrequency: Math.min(62, Number((p.MotorFrequency + between(2, 6)).toFixed(1))), intakePressure: p.IntakePressure,
    motorTemperature: p.MotorTemperature, hasVfdOpportunity: p.OilOpportunity > 20, hasChokeOpportunity: p.ChokeOilOpportunity > 20,
    vfdOptimizedProductionOpportunity: p.OilOpportunity, chokeOptimizedProductionOpportunity: p.ChokeOilOpportunity,
    latestWellTestDate: new Date(Date.parse(wellTests[w.name][0].testStartDate + "Z")).toLocaleString("en-US", { timeZone: "UTC" }),
  });
  optimization[w.name] = o;
}

// --- shell tools, diagnostics --------------------------------------------------------------------------
const firstEsp = espWells[0].name;
const retarget = (obj) => JSON.parse(JSON.stringify(obj).replaceAll("WELL-A", firstEsp).replaceAll("Well A", espWells[0].displayName));
const plotCollections = [
  ...retarget(p6.plotCollections),
];
const units = {
  ...p6.units,
  types: [
    ...p6.units.types,
    { unitType: "LiquidRate", unit: "bbl/d", units: ["bbl/d", "m3/d"] },
    { unitType: "GasRate", unit: "scf/d", units: ["scf/d", "m3/d", "mscf/d"] },
  ],
};

const data = {
  meta: {
    description: "LIFT demo data — a 3-field oilfield with 24 wells. Served in the browser by src/mock/handlers.ts.",
    today: iso(TODAY),
    templateAliases: { "WELL-A": espWells[0].name, "WELL-B": espWells[1].name, "SRP-1": srpWells[0].name, "OP-1": "OP-1" },
  },
  auth: {
    profile: { ...auth.profile, username: "demo.engineer", firstName: "Demo", lastName: "Engineer", email: "demo.engineer@example.com", isAdministrator: true },
    servers: [{ id: 1, name: "lift.ai (demo)", url: "https://lift-demo.local" }],
    loginSteps: [
      { progress: 0, key: "SystemInit_InitializingApplication" }, { progress: 0.1, key: "SystemInit_InitializingAudience" },
      { progress: 0.3, key: "SystemInit_BuildingUserDataCenter" }, { progress: 0.5, key: "SystemInit_RegisteringUserToServers" },
      { progress: 0.7, key: "SystemInit_LoadingDataFromServers" }, { progress: 0.9, key: "SystemInit_LoadingModules" },
    ],
  },
  modules: { ...e2e.modules, isAdministrator: true, permissions: Object.fromEntries(Object.keys(e2e.modules.permissions).map((k) => [k, true])) },
  mappings: withAreaMappings(e2e.mappings),
  controls: { ...lift.controls, ...e2e.controls },
  assetTypeProperties: e2e.assetTypeProperties,
  alarmSeverities: e2e.alarmSeverities,
  tagCatalog: catalog.map(([category, name, unit, unitType, range, decimals, appliesTo, description]) => ({ category, name, unit, unitType, range, decimals, appliesTo, description })),
  assets: { region, fields, operators, gatheringCenters, wells: wells.map(({ lat, lng, ...w }) => ({ ...w, lat, lng })), relationships, components },
  profiles,
  gis,
  alarms: { triggered: triggeredAlarms, history: alarmHistory, detectors },
  beacons: { current: beacons, history },
  recordedEvents: { info: { ...p5.recordedEvents.info, username: "demo.engineer" }, types: eventTypes, saved: recordedEvents },
  documents: { ...p5.documents, documents },
  wellTests,
  liftReports: { reports: p7.reports, optimization },
  shell: { units, plotCollections, assetPropertiesTemplate: p6.assetProperties },
  statusMessagesTemplate: e2e.statusMessages,
  diagnostics: { ...p10, wellDiagnostics: p10.wellDiagnostics, _comment: undefined },
};

mkdirSync(path.dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(data, null, 1));
console.log(`wrote ${out}\n  ${fields.length} fields, ${wells.length} wells (${espWells.length} ESP, ${srpWells.length} SRP), ${triggeredAlarms.length} active alarms, ${history.length} beacon history, ${recordedEvents.length} recorded events, ${documents.length} documents`);

// The fixtures map only field-level overview variables; add the region and operator ones so their panels fill too.
function withAreaMappings(mappings) {
  const out = structuredClone(mappings);
  const guid = "31c37e9b-4a50-49a5-a4de-cdedf676fb29";
  const have = new Set(out[guid].map((m) => m.variableName));
  const add = (variableName, tagName) => { if (!have.has(variableName)) out[guid].push({ variableName, tagName, tagAllowed: true, defaultValue: null }); };
  const area = { Region: "REGION-1", Operator: "OP-1" };
  for (const [k, asset] of Object.entries(area)) {
    add(`Total ${k} Wells Up Count`, `${asset}.WellsUp`);
    add(`Total ${k} Wells Down Count`, `${asset}.WellsDown`);
    add(`Total ${k} Oil Rate`, `${asset}.OilRate`);
    add(`Total ${k} Water Rate`, `${asset}.WaterRate`);
    add(`Total ${k} Gas Rate`, `${asset}.GasRate`);
    add(`Total ${k} Liquid Rate`, `${asset}.LiquidRate`);
    add(`Total ${k} Oil Production Opportunity`, `${asset}.Opportunity`);
    add(`Optimum ${k} Oil Production Rate`, `${asset}.OptimumOil`);
    add(`${k} Oil Production Choke Optimized Opportunity`, `${asset}.ChokeOpportunity`);
    add(`Choke Optimized Optimum ${k} Production Rate`, `${asset}.ChokeOptimumRate`);
  }
  add("Total Operator Wells  Count", "OP-1.TotalOperatorWellsCount");
  add("Total Field Wells Count", "FIELD-1.TotalOperatorWellsCount");
  return out;
}
