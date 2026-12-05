// Shapes the gateway hands out — see gateway/Live/TagValues.cs and gateway/Controllers.

/** One data point's current state (short keys: this is the live stream's payload). */
export type TagValue = {
  /** tag key, e.g. "WELL-101.MotorFrequency" */
  t: string;
  /** raw value: number, bool, string, ISO date, or an array of those; null for structured points */
  v: unknown;
  /** the Director's DisplayValue */
  d?: string | null;
  /** Enso data quality (192 = good) */
  q: number;
  /** value timestamp (ISO, UTC) */
  ts?: string | null;
  /** value kind where JSON loses it: "d" DateTime, "da" DateTime[], "i" integer, "sa" string[] */
  k?: string | null;
};

export type TagDescription = {
  key: string;
  displayKey: string | null;
  description: string | null;
  dataType: string | null;
  dimension: number;
  ioType: string | null;
  format: string | null;
  unit: string | null;
  unitType: string | null;
  min: unknown;
  max: unknown;
  requiresWriteAuthentication: boolean;
  historianKey: string | null;
  /** IsWriteEnabled of the setpoint controls: not read-only, IOType Write or write authentication. */
  writable?: boolean;
};

/** An Enso.BaseControls configuration as JSON (camelCased WPF properties plus `kind`). */
export type ControlConfig = {
  kind: string;
  category?: string | null;
  id?: number;
  tags?: { tagName: string; [key: string]: unknown }[];
  [key: string]: unknown;
};

export type ModuleInfo = {
  guid: string;
  name: string;
  displayName: string | null;
  description?: string | null;
  isDefault: boolean;
  isEnabled: boolean;
  displayOrder: number;
};

export type ModulesResponse = {
  modules: ModuleInfo[];
  isAdministrator: boolean;
  permissions: Record<string, boolean>;
};

export type Mapping = {
  variableName: string;
  displayName: string | null;
  tagName: string | null;
  tagAllowed: boolean;
  defaultValue: string | null;
  category: string | null;
  description: string | null;
  displaySortOrder: number;
};

export type Asset = {
  id: number;
  guid: string | null;
  name: string;
  displayName: string | null;
  assetTypeId: number;
  assetType: string | null;
  locationId: number;
  description: string | null;
};
