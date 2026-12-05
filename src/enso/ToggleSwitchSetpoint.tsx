import { useEffect, useState } from "react";
import { ConfirmWriteDialog, type PendingWrite } from "@/components/enso/ConfirmWriteDialog";
import { configName, useEnsoViewType, useScopedWell } from "./context";
import { useTagDescriptions, useTagValues } from "./hooks";
import { writeSetpoint, type SetpointRequest } from "./setpoints";
import { useEnsoControl } from "./useEnsoControl";
import { useTranslation } from "react-i18next";

/** A setpoint's on/off state: 1 / true / "1" / "true" (ObjectToBooleanConverter: non-zero number, "true"). */
export const isOn = (v: unknown) => v === true || (typeof v === "number" && v !== 0) || (typeof v === "string" && /^(1|true)$/i.test(v.trim()));

/**
 * Enso.BaseControls.Setpoint.ToggleSwitchSetpointControl: shows its point's state; when the point is writable
 * (IOType Write, application not read-only) switching it writes 1 / 0 — after a confirmation naming the well,
 * the action and the value, through the gateway (which re-derives the tag from the control's configuration for
 * the well, checks the permissions and waits for the value to read back). Greyed out when not writable.
 */
export function ToggleSwitchSetpoint({ name, label, className }: { name: string; label?: string; className?: string }) {
  const { t: tr } = useTranslation();
  const { tags } = useEnsoControl(name);
  const well = useScopedWell();
  const control = configName(useEnsoViewType(), name);
  const tag = tags[0];
  return (
    <SetpointToggle
      tag={tag}
      className={className}
      testId={`toggle-${name}`}
      request={well ? (on) => ({ source: "control", well, control, on }) : null}
      describe={(on) => ({ title: tr("Common_ToggleSetpoint"), target: `${well ?? ""} — ${label ?? name}${tag ? ` (${tag})` : ""}`, on })}
    />
  );
}

/**
 * The switch itself (RadToggleSwitchButton + DisableGrid + result popup), shared with the Pump Control panel.
 * `writeValue` shows what switching on writes when it is not 1 (PumpCommandToggleSwitch.OnValue).
 */
export function SetpointToggle({
  tag,
  request,
  describe,
  writeValue,
  className,
  testId,
}: {
  tag: string | undefined;
  request: ((on: boolean) => SetpointRequest) | null;
  describe: (on: boolean) => { title: string; target: string; on: boolean };
  writeValue?: (on: boolean) => string;
  className?: string;
  testId?: string;
}) {
  const values = useTagValues(tag ? [tag] : []);
  const { data: desc } = useTagDescriptions(tag ? [tag] : []);
  const current = tag ? values[tag]?.v : undefined;
  const on = isOn(current);
  const writable = !!tag && !!request && desc[tag]?.writable === true;
  const [pending, setPending] = useState<PendingWrite | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  // ShowResultPopup: the result stays for 5 seconds.
  useEffect(() => {
    if (!result) return;
    const t = window.setTimeout(() => setResult(null), 5000);
    return () => window.clearTimeout(t);
  }, [result]);

  const toggle = () => {
    if (!writable || busy || !request) return;
    const next = !on;
    const d = describe(next);
    const show = (v: boolean) => (writeValue ? writeValue(v) : v ? "On (1)" : "Off (0)");
    setPending({
      title: d.title,
      target: d.target,
      from: `${on ? "On" : "Off"}${current === undefined || current === null ? "" : ` (${String(current)})`}`,
      to: show(next),
      run: async () => {
        setBusy(true);
        try {
          await writeSetpoint(request(next));
          setResult({ ok: true, text: "Setpoint was successful!" });
        } finally {
          setBusy(false);
        }
      },
    });
  };

  return (
    <span className={`relative inline-flex ${className ?? ""}`}>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-disabled={!writable}
        disabled={!writable || busy}
        title={tag ? (writable ? tag : `${tag} (not writable)`) : undefined}
        data-testid={testId}
        className={`relative inline-flex h-5 w-10 items-center rounded-full border border-border ${on ? "bg-primary" : "bg-accent"} ${writable ? "cursor-pointer" : "cursor-default"}`}
        onClick={toggle}
      >
        <span className={`absolute h-4 w-4 rounded-full bg-card shadow transition-[left] ${on ? "left-[21px]" : "left-[1px]"}`} />
        {(!writable || busy) && <span className="absolute inset-0 rounded-full bg-card/35" />}
      </button>
      {result && (
        <span
          role="status"
          className={`absolute left-full top-1/2 z-20 ml-2 -translate-y-1/2 whitespace-nowrap border border-border bg-card px-2 py-1 text-[12px] font-semibold shadow ${result.ok ? "text-success" : "text-danger"}`}
        >
          {result.text}
        </span>
      )}
      <ConfirmWriteDialog pending={pending} onClose={() => setPending(null)} />
    </span>
  );
}
