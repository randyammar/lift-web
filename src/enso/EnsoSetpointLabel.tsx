import { useEffect, useState } from "react";
import { Check, X } from "lucide-react";
import { ConfirmWriteDialog, type PendingWrite } from "@/components/enso/ConfirmWriteDialog";
import { configName, useEnsoViewType, useScopedWell } from "./context";
import { formatValue } from "./dotnetFormat";
import { useTagDescriptions, useTagValues } from "./hooks";
import { isGoodQuality } from "./quality";
import { writeSetpoint, type SetpointRequest } from "./setpoints";
import { useEnsoControl } from "./useEnsoControl";
import { useTranslation } from "react-i18next";

/**
 * Enso.BaseControls.Setpoint.EnsoSetpointLabel on a view: its point's value (and unit, as configured) in a box;
 * clicking it when the point is writable (IOType Write, application not read-only) opens the write box, and the
 * typed text is written after a confirmation, through the gateway (which re-derives the tag from the control's
 * configuration for the well, checks the permissions and waits for the value to read back).
 */
export function EnsoSetpointLabel({ name, label, className }: { name: string; label?: string; className?: string }) {
  const { tags, config } = useEnsoControl(name);
  const well = useScopedWell();
  const control = configName(useEnsoViewType(), name);
  const cfg: Record<string, unknown> = config ?? {};
  return (
    <SetpointTextBox
      tag={tags[0]}
      label={label ?? name}
      className={className}
      testId={`setpoint-${name}`}
      request={well ? (text) => ({ source: "control", well, control, text }) : null}
      target={`${well ?? ""} — ${label ?? name}`}
      showValue={typeof cfg.showValue === "boolean" ? cfg.showValue : true}
      showUnit={typeof cfg.showUnit === "boolean" ? cfg.showUnit : true}
      showQuality={typeof cfg.showQuality === "boolean" ? cfg.showQuality : true}
      format={typeof cfg.valueFormat === "string" ? cfg.valueFormat : "0.00"}
    />
  );
}

/**
 * The box itself (value display, write box with ✓ / ✕, Enter / Escape, 5-second result popup), shared with the
 * Pump Control panel. `preview` shows what is written when it is not the typed text (the scaled frequency).
 */
export function SetpointTextBox({
  tag,
  label,
  target,
  request,
  preview,
  showValue = true,
  showUnit = false,
  showQuality = false,
  format,
  className = "w-[150px]",
  testId,
}: {
  tag: string | undefined;
  label: string;
  target: string;
  request: ((text: string) => SetpointRequest) | null;
  preview?: (text: string) => string | number | null;
  showValue?: boolean;
  showUnit?: boolean;
  showQuality?: boolean;
  /** ValueFormat; the point's own format when left out. */
  format?: string;
  className?: string;
  testId?: string;
}) {
  const { t: tr } = useTranslation();
  const values = useTagValues(tag ? [tag] : []);
  const { data: desc } = useTagDescriptions(tag ? [tag] : []);
  const d = tag ? desc[tag] : undefined;
  const writable = !!tag && !!request && d?.writable === true;
  const point = tag ? values[tag] : undefined;
  const current = point?.v;
  const shown = current === undefined || current === null ? "" : formatValue(current, format ?? d?.format ?? null, point?.k);
  const unit = d?.unit ?? "";
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const [pending, setPending] = useState<PendingWrite | null>(null);
  const [result, setResult] = useState<string | null>(null);

  useEffect(() => {
    if (!result) return;
    const t = window.setTimeout(() => setResult(null), 5000);
    return () => window.clearTimeout(t);
  }, [result]);

  const leave = () => {
    setEditing(false);
    setText("");
  };
  const confirm = () => {
    if (text.trim() === "" || !request) return;
    const scaled = preview?.(text) ?? null;
    setPending({
      title: tr("PumpControl_WriteSetpoint"),
      target: `${target}${tag ? ` (${tag})` : ""}`,
      from: shown,
      to: scaled !== null && scaled !== "" ? `${text} (writes ${scaled})` : text,
      run: async () => {
        await writeSetpoint(request(text));
        leave();
        setResult("Setpoint was successful");
      },
    });
  };

  return (
    <span className="relative inline-flex items-center">
      {editing ? (
        <span className="flex items-center gap-1">
          <input
            autoFocus
            aria-label={`${label} value`}
            className={`ds-input h-7 text-xs ${className}`}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                confirm();
              } else if (e.key === "Escape") leave();
            }}
          />
          {showUnit && unit && <span className="ml-0.5">{unit}</span>}
          <button title={tr("PumpControl_Write")} aria-label={`Write ${label}`} className="p-0.5 text-success hover:bg-accent" onClick={confirm}>
            <Check className="h-4 w-4" />
          </button>
          <button title={tr("Cancel")} aria-label={`Cancel ${label}`} className="p-0.5 text-danger hover:bg-accent" onClick={leave}>
            <X className="h-4 w-4" />
          </button>
        </span>
      ) : (
        <button
          type="button"
          data-testid={testId}
          disabled={!writable}
          title={tag ? (writable ? `${tag} — click to write` : `${tag} (not writable)`) : undefined}
          className={`flex h-[24px] items-center border border-border px-1 text-left ${className} ${writable ? "cursor-text hover:border-primary" : "cursor-default text-muted-foreground"}`}
          onClick={() => writable && setEditing(true)}
        >
          {showValue && showQuality && point && !isGoodQuality(point.q) && <span className="font-bold text-danger">*</span>}
          {showValue && <span>{shown}</span>}
          {showUnit && unit && <span className="ml-1">{unit}</span>}
        </button>
      )}
      {result && (
        <span role="status" className="absolute left-full z-20 ml-2 whitespace-nowrap border border-border bg-card px-2 py-1 font-semibold text-success shadow">
          {result}
        </span>
      )}
      <ConfirmWriteDialog pending={pending} onClose={() => setPending(null)} />
    </span>
  );
}
