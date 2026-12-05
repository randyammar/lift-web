import { apiPost } from "@/lib/api";
import { formatValue } from "./dotnetFormat";

export type SetpointRequest =
  | { source: "pump-control"; well: string; slot: string; on?: boolean; text?: string }
  | { source: "control"; well: string; control: string; on: boolean }
  | { source: "control"; well: string; control: string; text: string };

export type SetpointResult = { success: boolean; confirmed: boolean; tag?: string; written?: unknown; readBack?: unknown; message?: string | null };

/**
 * POST /api/setpoints: the gateway works out the tag and the value, writes, and waits for the value to read back.
 * Resolves only when the value read back matches; any refusal, failure or mismatch is thrown with its message.
 */
export async function writeSetpoint(request: SetpointRequest): Promise<SetpointResult> {
  const result = (await apiPost("/api/setpoints", request)) as SetpointResult;
  if (!result.success) throw new Error(result.message || "Setpoint failed!");
  if (!result.confirmed) throw new Error(result.message || "The value read back does not match the value written.");
  return result;
}

/** A tag value as the confirmation dialog shows it. */
export const showValue = (v: unknown, format?: string | null) => (v === null || v === undefined || v === "" ? "" : formatValue(v, format ?? null));
