// .NET ToString(format) for numbers and dates, en-US culture — what WPF's StringFormatConverter does with an
// Enso control's ValueFormat ("0.00", "#,##0", "N2", "P1", "dd/MM/yyyy HH:mm"...). Kept dependency-free and
// covered by dotnetFormat.test.ts against values checked in .NET.

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

// ---------------------------------------------------------------------------------------------------
// Numbers
// ---------------------------------------------------------------------------------------------------

/** Rounds half away from zero like .NET (and unlike toFixed's binary surprises), then fixes the digits. */
function toFixedAway(value: number, decimals: number): string {
  if (!isFinite(value)) return String(value);
  const d = Math.max(0, Math.min(20, decimals));
  const factor = Math.pow(10, d);
  // Nudge by a relative epsilon so 1.005 → 1.01 as .NET's decimal-correct rounding gives.
  const scaled = Math.abs(value) * factor;
  const rounded = Math.round(scaled * (1 + Number.EPSILON * 4)) / factor;
  const out = rounded.toFixed(d);
  return value < 0 && Number(out) !== 0 ? "-" + out : out;
}

function groupThousands(intPart: string): string {
  return intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function formatStandardNumber(value: number, spec: string, precisionText: string, isInteger: boolean): string | null {
  const precision = precisionText === "" ? null : parseInt(precisionText, 10);
  const letter = spec.toUpperCase();
  const negative = value < 0;
  const abs = Math.abs(value);
  switch (letter) {
    case "F": {
      const s = toFixedAway(abs, precision ?? 2);
      return (negative && Number(s) !== 0 ? "-" : "") + s;
    }
    case "N": {
      const s = toFixedAway(abs, precision ?? 2);
      const [i, f] = s.split(".");
      const body = groupThousands(i) + (f !== undefined ? "." + f : "");
      return (negative && Number(s) !== 0 ? "-" : "") + body;
    }
    case "P": {
      const s = toFixedAway(abs * 100, precision ?? 2);
      const [i, f] = s.split(".");
      const body = groupThousands(i) + (f !== undefined ? "." + f : "");
      return (negative && Number(s) !== 0 ? "-" : "") + body + "%";
    }
    case "C": {
      const s = toFixedAway(abs, precision ?? 2);
      const [i, f] = s.split(".");
      const body = "$" + groupThousands(i) + (f !== undefined ? "." + f : "");
      return negative && Number(s) !== 0 ? "(" + body + ")" : body;
    }
    case "D": {
      if (!isInteger) return null; // .NET throws FormatException → the converter shows nothing
      const s = Math.trunc(abs).toString().padStart(precision ?? 0, "0");
      return (negative ? "-" : "") + s;
    }
    case "E": {
      const p = precision ?? 6;
      const [mant, exp] = abs.toExponential(p).split("e");
      const expNum = parseInt(exp, 10);
      const e = (expNum < 0 ? "-" : "+") + Math.abs(expNum).toString().padStart(3, "0");
      return (negative ? "-" : "") + mant + (spec === "e" ? "e" : "E") + e;
    }
    case "X": {
      if (!isInteger) return null;
      const hex = (value >>> 0).toString(16);
      return (spec === "x" ? hex : hex.toUpperCase()).padStart(precision ?? 0, "0");
    }
    case "G":
    case "R": {
      if (precision === null || precision === 0) return String(Number(value.toPrecision(15)));
      return String(Number(value.toPrecision(precision)));
    }
    default:
      return null;
  }
}

type NumberSection = {
  prefix: string;
  suffix: string;
  intPattern: string; // the 0/# before the decimal point (group commas removed)
  fracPattern: string; // the 0/# after the decimal point
  grouping: boolean;
  scale: number; // divide by 1000^n for trailing commas
  percent: number; // multiply by 100 per %
  exponent: { minDigits: number; sign: "+" | "-"; upper: boolean } | null;
  hasDigits: boolean;
};

function parseSection(fmt: string): NumberSection {
  const section: NumberSection = { prefix: "", suffix: "", intPattern: "", fracPattern: "", grouping: false, scale: 0, percent: 0, exponent: null, hasDigits: false };
  let i = 0;
  let inFraction = false;
  let seenDigit = false;
  let pendingCommas = 0;
  const literal = (ch: string) => {
    if (seenDigit) section.suffix += ch;
    else section.prefix += ch;
  };
  while (i < fmt.length) {
    const ch = fmt[i];
    if (ch === "\\" && i + 1 < fmt.length) {
      literal(fmt[i + 1]);
      i += 2;
      continue;
    }
    if (ch === "'" || ch === '"') {
      const end = fmt.indexOf(ch, i + 1);
      const text = end < 0 ? fmt.slice(i + 1) : fmt.slice(i + 1, end);
      literal(text);
      i = end < 0 ? fmt.length : end + 1;
      continue;
    }
    if (ch === "0" || ch === "#") {
      if (section.exponent) {
        i++;
        continue;
      }
      if (pendingCommas > 0) {
        section.grouping = true; // commas between digits group
        pendingCommas = 0;
      }
      seenDigit = true;
      section.hasDigits = true;
      if (inFraction) section.fracPattern += ch;
      else section.intPattern += ch;
      i++;
      continue;
    }
    if (ch === ",") {
      if (seenDigit && !inFraction) pendingCommas++;
      i++;
      continue;
    }
    if (ch === ".") {
      if (!inFraction) {
        if (pendingCommas > 0) {
          section.scale += pendingCommas; // commas right before the point scale
          pendingCommas = 0;
        }
        inFraction = true;
        seenDigit = true;
        section.hasDigits = true;
      } else literal(ch);
      i++;
      continue;
    }
    if ((ch === "E" || ch === "e") && seenDigit && /^[eE][+-]?0/.test(fmt.slice(i))) {
      const m = /^[eE]([+-]?)(0+)/.exec(fmt.slice(i))!;
      section.exponent = { minDigits: m[2].length, sign: m[1] === "+" ? "+" : "-", upper: ch === "E" };
      i += m[0].length;
      continue;
    }
    if (ch === "%") {
      section.percent++;
      literal(ch);
      i++;
      continue;
    }
    if (ch === "‰") {
      section.percent += 1.5; // per mille: ×1000 (handled below)
      literal(ch);
      i++;
      continue;
    }
    literal(ch);
    i++;
  }
  if (pendingCommas > 0) section.scale += pendingCommas; // trailing commas scale
  return section;
}

function applySection(value: number, s: NumberSection, isNegativeSection: boolean): string {
  if (!s.hasDigits) return s.prefix + s.suffix;
  let v = Math.abs(value);
  if (s.percent) v *= s.percent === 1.5 ? 1000 : Math.pow(100, Math.round(s.percent));
  if (s.scale) v /= Math.pow(1000, s.scale);

  if (s.exponent) {
    const decimals = s.fracPattern.length;
    let exp = v === 0 ? 0 : Math.floor(Math.log10(v));
    const intDigits = Math.max(1, s.intPattern.length);
    exp -= intDigits - 1;
    let mant = v / Math.pow(10, exp);
    let mantText = toFixedAway(mant, decimals);
    if (Number(mantText) >= Math.pow(10, intDigits)) {
      exp += 1;
      mant = v / Math.pow(10, exp);
      mantText = toFixedAway(mant, decimals);
    }
    const expText = Math.abs(exp).toString().padStart(s.exponent.minDigits, "0");
    const sign = exp < 0 ? "-" : s.exponent.sign === "+" ? "+" : "";
    const neg = value < 0 && !isNegativeSection ? "-" : "";
    return neg + s.prefix + mantText + (s.exponent.upper ? "E" : "e") + sign + expText + s.suffix;
  }

  const maxFrac = s.fracPattern.length;
  const minFrac = s.fracPattern.replace(/#+$/, "").length;
  let text = toFixedAway(v, maxFrac);
  let [intText, fracText = ""] = text.split(".");
  // trim optional (#) fraction digits
  while (fracText.length > minFrac && fracText.endsWith("0")) fracText = fracText.slice(0, -1);
  const minInt = (s.intPattern.match(/0/g) ?? []).length ? s.intPattern.length - s.intPattern.indexOf("0") : 0;
  if (intText === "0" && minInt === 0) intText = "";
  intText = intText.padStart(minInt, "0");
  if (s.grouping) intText = groupThousands(intText);
  const body = intText + (fracText.length ? "." + fracText : "");
  const isZero = Number(text) === 0;
  const neg = value < 0 && !isNegativeSection && !isZero ? "-" : "";
  return neg + s.prefix + body + s.suffix;
}

/** value.ToString(format) for a number (en-US). Returns null where .NET would throw. */
export function formatNumber(value: number, format?: string | null, isInteger = false): string | null {
  if (value === null || value === undefined || Number.isNaN(value)) return value === null || value === undefined ? null : "NaN";
  if (!isFinite(value)) return value > 0 ? "∞" : "-∞";
  const fmt = format ?? "";
  if (fmt === "") return isInteger ? Math.trunc(value).toString() : String(Number(value.toPrecision(15)));
  const standard = /^([A-Za-z])(\d{0,2})$/.exec(fmt);
  if (standard) return formatStandardNumber(value, standard[1], standard[2], isInteger);

  // Custom: up to three sections (positive;negative;zero)
  const sections = splitSections(fmt);
  if (sections.length === 1) return applySection(value, parseSection(sections[0]), false);
  if (value === 0 && sections.length >= 3 && sections[2] !== "") return applySection(value, parseSection(sections[2]), false);
  if (value < 0 && sections[1] !== "") return applySection(value, parseSection(sections[1]), true);
  return applySection(value, parseSection(sections[0]), false);
}

function splitSections(fmt: string): string[] {
  const parts: string[] = [];
  let current = "";
  for (let i = 0; i < fmt.length; i++) {
    const ch = fmt[i];
    if (ch === "\\" && i + 1 < fmt.length) {
      current += ch + fmt[++i];
      continue;
    }
    if (ch === "'" || ch === '"') {
      const end = fmt.indexOf(ch, i + 1);
      const stop = end < 0 ? fmt.length : end;
      current += fmt.slice(i, stop + 1);
      i = stop;
      continue;
    }
    if (ch === ";") {
      parts.push(current);
      current = "";
      continue;
    }
    current += ch;
  }
  parts.push(current);
  return parts;
}

// ---------------------------------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------------------------------

const pad = (n: number, w: number) => n.toString().padStart(w, "0");

/** date.ToString(format) (en-US). The date is shown in the browser's local time. */
export function formatDate(date: Date, format?: string | null): string {
  if (isNaN(date.getTime())) return "";
  const fmt = format ?? "";
  switch (fmt) {
    case "":
    case "G":
      return formatDate(date, "M/d/yyyy h:mm:ss tt");
    case "d":
      return formatDate(date, "M/d/yyyy");
    case "D":
      return formatDate(date, "dddd, MMMM d, yyyy");
    case "f":
      return formatDate(date, "dddd, MMMM d, yyyy h:mm tt");
    case "F":
      return formatDate(date, "dddd, MMMM d, yyyy h:mm:ss tt");
    case "g":
      return formatDate(date, "M/d/yyyy h:mm tt");
    case "t":
      return formatDate(date, "h:mm tt");
    case "T":
      return formatDate(date, "h:mm:ss tt");
    case "s":
      return formatDate(date, "yyyy'-'MM'-'dd'T'HH':'mm':'ss");
    case "u":
      return formatDate(new Date(date.getTime() + date.getTimezoneOffset() * 60000), "yyyy'-'MM'-'dd HH':'mm':'ss'Z'");
    case "M":
    case "m":
      return formatDate(date, "MMMM d");
    case "Y":
    case "y":
      return formatDate(date, "MMMM yyyy");
  }

  let out = "";
  let i = 0;
  while (i < fmt.length) {
    const ch = fmt[i];
    if (ch === "\\" && i + 1 < fmt.length) {
      out += fmt[i + 1];
      i += 2;
      continue;
    }
    if (ch === "'" || ch === '"') {
      const end = fmt.indexOf(ch, i + 1);
      out += end < 0 ? fmt.slice(i + 1) : fmt.slice(i + 1, end);
      i = end < 0 ? fmt.length : end + 1;
      continue;
    }
    let run = 1;
    while (i + run < fmt.length && fmt[i + run] === ch) run++;
    const h = date.getHours();
    switch (ch) {
      case "y":
        out += run <= 2 ? pad(date.getFullYear() % 100, run) : pad(date.getFullYear(), run);
        break;
      case "M":
        out += run >= 4 ? MONTHS[date.getMonth()] : run === 3 ? MONTHS[date.getMonth()].slice(0, 3) : pad(date.getMonth() + 1, run);
        break;
      case "d":
        out += run >= 4 ? DAYS[date.getDay()] : run === 3 ? DAYS[date.getDay()].slice(0, 3) : pad(date.getDate(), run);
        break;
      case "H":
        out += pad(h, Math.min(run, 2));
        break;
      case "h":
        out += pad(h % 12 === 0 ? 12 : h % 12, Math.min(run, 2));
        break;
      case "m":
        out += pad(date.getMinutes(), Math.min(run, 2));
        break;
      case "s":
        out += pad(date.getSeconds(), Math.min(run, 2));
        break;
      case "f":
      case "F": {
        const ms = pad(date.getMilliseconds(), 3) + "0000";
        let frac = ms.slice(0, Math.min(run, 7));
        if (ch === "F") frac = frac.replace(/0+$/, "");
        out += frac;
        break;
      }
      case "t":
        out += run === 1 ? (h < 12 ? "A" : "P") : h < 12 ? "AM" : "PM";
        break;
      case "z": {
        const offset = -date.getTimezoneOffset();
        const sign = offset >= 0 ? "+" : "-";
        const oh = Math.floor(Math.abs(offset) / 60);
        const om = Math.abs(offset) % 60;
        out += run === 1 ? sign + oh : run === 2 ? sign + pad(oh, 2) : sign + pad(oh, 2) + ":" + pad(om, 2);
        break;
      }
      case "K": {
        const offset = -date.getTimezoneOffset();
        out += (offset >= 0 ? "+" : "-") + pad(Math.floor(Math.abs(offset) / 60), 2) + ":" + pad(Math.abs(offset) % 60, 2);
        break;
      }
      case "g":
        out += "A.D.";
        break;
      default:
        out += ch.repeat(run);
    }
    i += run;
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------
// StringFormatConverter
// ---------------------------------------------------------------------------------------------------

/** Mixed fraction like StringFormatConverter.ToFractions (accuracy 4 → quarters). */
export function toFractions(number: number, precision = 4): string {
  let whole = Math.trunc(number);
  const fraction = Math.abs(number - whole);
  let numerator = 0;
  let denominator = 1;
  if (fraction !== 0) {
    let n = 0;
    while (n <= precision && n / precision < fraction) n++;
    const hi = n / precision;
    const lo = (n - 1) / precision;
    if (fraction - lo < hi - fraction) n--;
    if (n === precision) {
      whole++;
    } else {
      const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
      const g = gcd(n, precision);
      numerator = n / g;
      denominator = precision / g;
    }
  }
  if (whole > 0) return numerator > 0 ? `${whole} ${numerator}/${denominator}` : `${whole}`;
  return numerator > 0 ? `${numerator}/${denominator}` : `${whole}`;
}

/**
 * WPF StringFormatConverter.Convert(value, ValueFormat): numbers and dates go through ToString(format),
 * strings as they are, string[] joined with ", ", "(fr)" as a mixed fraction. Anything else (bool, number
 * arrays, null) shows nothing — exactly as the WPF label does.
 */
export function formatValue(value: unknown, format: string | null | undefined, kind?: string | null): string {
  if (value === null || value === undefined) return "";
  const fmt = format ?? "";
  if (fmt === "(fr)") {
    if (typeof value === "number") return toFractions(value);
    return "";
  }
  if (typeof value === "number") return formatNumber(value, fmt, kind === "i") ?? "";
  if (kind === "d" && typeof value === "string") {
    const date = new Date(value);
    // DateTime.MinValue shows as empty
    if (date.getUTCFullYear() <= 1) return "";
    return formatDate(date, fmt);
  }
  if (typeof value === "string") return value;
  if (Array.isArray(value) && kind === "sa") return value.filter((s) => typeof s === "string" && s.trim() !== "").join(", ");
  return "";
}
