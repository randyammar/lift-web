// Enso.Common.Quality.DataQuality / DataQualityDescriptions

export const DataQuality = {
  BAD_NON_SPECIFIC: 0,
  BAD_CONFIGURATION_ERROR: 4,
  BAD_NOT_CONNECTED: 8,
  BAD_DEVICE_FAILURE: 12,
  BAD_SENSOR_FAILURE: 16,
  BAD_COMMUNICATION_FAILURE: 24,
  BAD_STALE_DATA: 100,
  BAD_FLATLINING: 101,
  BAD_DIRECTOR_COMMUNICATION_FAILURE: 150,
  GOOD: 192,
} as const;

const DISPLAY: Record<number, string> = {
  0: "Bad [Non-Specific]",
  4: "Bad [Configuration Error]",
  8: "Bad [Not Connected]",
  12: "Bad [Device Failure]",
  16: "Bad [Sensor Failure]",
  24: "Bad [Communication Failure]",
  100: "Bad [Stale Data]",
  101: "Bad [Flatlining]",
  150: "Bad [Director Communication Failure]",
  192: "Good",
};

export function displayQuality(q: number | null | undefined): string {
  return q === null || q === undefined ? "" : DISPLAY[q] ?? "Unknown";
}

export const isGoodQuality = (q: number | null | undefined) => q === DataQuality.GOOD;
