// Nybl.Module.PumpController: what the panel's switches and frequency box write (the gateway computes the
// same values itself; these only describe them in the confirmation).

export type PumpSlot = { tag: string | null; label: string; writable: boolean };

export type PumpPanel = {
  well: string;
  title: string;
  slots: Record<"pumpOn" | "pumpOff" | "frequency" | "remoteClear" | "remoteLockout" | "pushFrequency" | "pushStartStop", PumpSlot>;
  pumpOnWriteValue: number | null;
  pumpOffWriteValue: number | null;
  frequencyMultiplier: number | null;
};

/** PumpCommandToggleSwitch: switching on writes the panel's OnValue (PumpOnValue / PumpOffValue) when there is one, else 1; off writes 0. */
export function pumpCommandText(on: boolean, onValue: number | null) {
  if (!on) return "Off (0)";
  return onValue !== null ? `On (writes ${onValue})` : "On (1)";
}

/** ScaledFrequencySetpointLabel.TryGetScaledValue: entered ÷ FrequencyMultiplier, or null (the typed text is written as is). */
export function frequencyWrite(entered: string, multiplier: number | null): number | null {
  const value = Number(entered.trim());
  if (multiplier === null || entered.trim() === "" || !Number.isFinite(value)) return null;
  return value / multiplier;
}
