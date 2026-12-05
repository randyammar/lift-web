/** Enso.WellTest.UI.WellTestsMainViewModel — the pieces that are not UI. */

export type WellTest = {
  id: number;
  wellName: string;
  testStartDate: string;
  testEndDate: string;
  validatedBy: string | null;
  oilRate: number;
  waterRate: number;
  gasRate: number;
  totalLiquidRate: number;
  waterRatioText: string;
  gasOilRatioText: string;
  waterCutText: string;
  gasLiquidRatioText: string;
  isLatest: boolean;
};

export type WellTestsResponse = { readOnly: boolean; tests: WellTest[] };

/** The unit labels the view model hard-codes (the Director has already converted the values to the user's units). */
export const LIQUID_VOLUME_RATE_UNIT = "bpd";
export const GAS_VOLUME_UNIT = "scf";
export const GAS_LIQUID_RATIO_UNIT = `${GAS_VOLUME_UNIT}/${LIQUID_VOLUME_RATE_UNIT}`;

export const ADD_TITLE = "Add New Well Test Result";
export const editTitle = (id: number) => `Edit Well Test Result (Well Test ID: ${id})`;
export const deleteQuestion = (t: Pick<WellTest, "id" | "wellName">) => `Are you sure you want to well test result (ID: ${t.id}) for ${t.wellName}?`;

/** The icons beside the rates: WPF Path data (the "F1M" fill-rule prefix dropped) and the box each one is stretched into. */
export const OIL_ICON = { path: "M87.269,0C87.269,0 0,67.578 0,148.355 0,196.553 39.073,231.26 87.269,231.26 135.465,231.26 174.538,196.553 174.538,148.355 174.538,67.578 87.269,0 87.269,0", box: [174.538, 231.26], token: "oil" } as const;
export const WATER_ICON = {
  path: "M21.844,9.058L12.797,0 3.75,9.058C-1.25,14.058 -1.25,22.16 3.75,27.16 6.246,29.656 9.524,30.914 12.797,30.914 16.07,30.914 19.348,29.664 21.844,27.16 26.844,22.16 26.844,14.058 21.844,9.058z M12.797,27.707C10.231,27.707 7.82,26.707 6.012,24.89 4.195,23.082 3.195,20.671 3.195,18.105 3.195,15.539 4.195,13.128 6.012,11.312L12.797,4.531z",
  box: [26.844, 30.914],
  token: "water",
} as const;
export const GAS_ICON = {
  path: "M15.199,0C15.199,0 16.387,4.238 16.387,7.68 16.387,10.977 14.227,13.656 10.922,13.656 7.617,13.656 5.121,10.984 5.121,7.68L5.16,7.105C1.946,10.953 0,15.91 0,21.328 0,28.398 5.731,34.129 12.801,34.129 19.871,34.129 25.602,28.398 25.602,21.328 25.602,12.695 21.449,5 15.199,0z M12.336,29.328C9.489,29.328 7.176,27.078 7.176,24.305 7.176,21.703 8.848,19.879 11.68,19.312 14.512,18.742 17.442,17.383 19.067,15.191 19.688,17.258 20.016,19.434 20.016,21.648 20.016,25.879 16.578,29.328 12.336,29.328z",
  box: [25.602, 34.129],
  token: "warning",
} as const;

export const WELL_ICON = { path: "M282.341,212.416L263.058,212.416 263.058,227.281 275.903,227.281 275.903,237.629 263.058,237.629 263.058,244.016 220.413,244.016 177.648,109.652 211.955,81.902 282.341,142.518z M141.7,207.904L177.033,184.197 194.516,239.123z M133.856,244.016L136.98,220.072 177.489,244.016z M110.589,244.016L75.385,244.016 75.385,227.584 70.644,227.584 70.644,207.785C73.61,204.035 75.385,199.301 75.385,194.148 75.385,193.57 75.356,192.998 75.312,192.432L122.278,154.441z M61.902,227.584L44.857,227.584 44.857,214.441C47.478,215.543 50.358,216.154 53.38,216.154 56.402,216.154 59.28,215.543 61.902,214.441z M53.38,187.246C57.193,187.246 60.284,190.336 60.284,194.148 60.284,197.963 57.193,201.053 53.38,201.053 49.568,201.053 46.474,197.963 46.474,194.148 46.474,190.336 49.568,187.246 53.38,187.246 M144.858,159.695L172.753,170.746 172.967,171.418 140.485,193.213z M148.289,133.4L158.291,125.311 167.709,154.898 146.576,146.525z M309.187,244.016L309.187,237.629 296.341,237.629 296.341,227.281 309.187,227.281 309.187,212.416 289.903,212.416 289.903,136.92 297.806,130.562 240.913,26.594 197.43,0 172.701,19.48 192.249,64.228 58.182,172.676C56.635,172.332 55.03,172.145 53.38,172.145 41.226,172.145 31.374,181.996 31.374,194.148 31.374,199.301 33.15,204.033 36.114,207.783L36.114,227.584 29.263,227.584 29.263,235.59 15.593,235.59 15.593,244.016 0,244.016 0,259.182 323.797,259.182 323.797,244.016z", box: [323.797, 259.182], token: "oil" } as const;

/** AddNewWellTestCommandExecute: a day-long test ending now. */
export function newTestDates(now = new Date()) {
  return { start: new Date(now.getTime() - 86_400_000), end: now };
}

const pad = (n: number) => String(n).padStart(2, "0");
export const toLocalInput = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const toWire = (local: string) => `${local}:00`;

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** StringFormat '{0:ddd dd MMM yyyy, hh tt}'. */
export function formatTestDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const h = d.getHours() % 12 || 12;
  return `${DAYS[d.getDay()]} ${pad(d.getDate())} ${MONTHS[d.getMonth()]} ${d.getFullYear()}, ${pad(h)} ${d.getHours() < 12 ? "AM" : "PM"}`;
}

/** DateTimeToNiceReadableTimeConverter. */
export function niceReadableTime(iso: string, now = new Date()): string {
  const time = new Date(iso);
  if (Number.isNaN(time.getTime())) return "";
  const ago = now > time;
  const ms = Math.abs(now.getTime() - time.getTime());
  if (ms < 1000) return "Now";
  const totalSeconds = Math.floor(ms / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  let duration: string;
  if (totalSeconds < 60) duration = `${seconds} Seconds`;
  else if (totalSeconds < 3600) duration = `${minutes} Minutes, ${seconds} Seconds`;
  else if (totalSeconds < 86400) duration = `${hours} Hours, ${minutes} Minutes`;
  else duration = `${days} Days, ${hours} Hours`;
  if (duration.startsWith("1 Seconds") || duration.endsWith(" 1 Seconds")) duration = duration.replace("1 Seconds", "1 Second");
  if (duration.startsWith("1 Minutes") || duration.endsWith(" 1 Minutes")) duration = duration.replace("1 Minutes", "1 Minute");
  if (duration.startsWith("1 Hours") || duration.endsWith(" 1 Hours")) duration = duration.replace("1 Hours", "1 Hour");
  if (duration.startsWith("1 Days")) duration = duration.replace("1 Days", "1 Day");
  return duration + (ago ? " ago" : " in future");
}

const DAY = 86_400_000;

/** UpdateChart: each rate against the test end date, with the x range padded five days either side. */
export function chartData(tests: WellTest[]) {
  const point = (rate: (t: WellTest) => number) => tests.map((t) => [new Date(t.testEndDate).getTime(), rate(t)] as [number, number]).sort((a, b) => a[0] - b[0]);
  const times = tests.map((t) => new Date(t.testEndDate).getTime());
  return {
    oil: point((t) => t.oilRate),
    water: point((t) => t.waterRate),
    gas: point((t) => t.gasRate),
    range: times.length ? { min: Math.min(...times) - 5 * DAY, max: Math.max(...times) + 5 * DAY } : null,
  };
}

export type Draft = { id: number | null; start: string; end: string; validatedBy: string; oilRate: string; waterRate: string; gasRate: string };

/**
 * The editor's text boxes bind to doubles: text that is not a number does not bind, so it cannot be saved. Nothing
 * else is checked — WPF only enables Save once Validated By has text; the end picker starts at the start date.
 */
export function parseDraft(d: Draft): { error: string } | { value: { id: number | null; testStartDate: string; testEndDate: string; validatedBy: string; oilRate: number; waterRate: number; gasRate: number } } {
  if (!d.validatedBy) return { error: "Enter who validated the test." };
  if (!d.start || !d.end) return { error: "Select the test start and end time." };
  const rates = [d.oilRate, d.waterRate, d.gasRate].map((t) => (t.trim() === "" ? NaN : Number(t)));
  if (rates.some((r) => !Number.isFinite(r))) return { error: "Failed to save well test" };
  return { value: { id: d.id, testStartDate: toWire(d.start), testEndDate: toWire(d.end), validatedBy: d.validatedBy, oilRate: rates[0], waterRate: rates[1], gasRate: rates[2] } };
}
