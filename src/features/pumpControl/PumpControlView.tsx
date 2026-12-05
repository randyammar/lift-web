import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api";
import { SetpointTextBox } from "@/enso/EnsoSetpointLabel";
import { SetpointToggle } from "@/enso/ToggleSwitchSetpoint";
import { useViewTitle } from "@/shell/frameContext";
import type { ViewProps } from "@/shell/viewRegistry";
import { AssetTypes, useSelectedWellOfType } from "../common/assets";
import { frequencyWrite, pumpCommandText, type PumpPanel } from "./model";
import { useTranslation } from "react-i18next";

const ESP = [AssetTypes.ESP_WELL];
const PURPLE = "#907cc4"; // Nybl_Purple

/**
 * Nybl.Module.PumpController.UI.PumpControllerView ("Send Pump Commands") for the selected ESP well: Pump On /
 * Off (writing the panel's PumpOnValue / PumpOffValue), the two "Push update" switches, the frequency (entered
 * Hz ÷ FrequencyMultiplier), Remote Clear and Remote Lock Out. Every write is confirmed (well, action, value),
 * stays pending until the gateway reads the value back, and reports a refusal or a mismatch.
 */
export default function PumpControlView(_: ViewProps) {
  const { t: tr } = useTranslation();
  const well = useSelectedWellOfType(ESP);
  const { data, error } = useQuery<PumpPanel>({
    queryKey: ["pump-control", well?.name],
    queryFn: () => apiGet(`/api/setpoints/pump-control?well=${encodeURIComponent(well!.name)}`),
    enabled: !!well,
  });
  useViewTitle(data?.title ?? (well ? `Pump controls for ${well.name}` : "Pump Controls"));

  if (!well) return <div className="p-4 text-foreground">{tr("PumpControl_SelectAnESPWellOnThe")}</div>;
  if (error) return <div className="p-4 text-danger">{error instanceof Error ? error.message : "Could not load the pump controls."}</div>;
  if (!data) return <div className="p-4 text-foreground">{tr("Loading")}</div>;

  const toggle = (slot: keyof PumpPanel["slots"], label: string) => (
    <SetpointToggle
      tag={data.slots[slot].tag ?? undefined}
      testId={`pump-${slot}`}
      request={(on) => ({ source: "pump-control", well: data.well, slot, on })}
      describe={(on) => ({ title: tr("PumpControl_SendPumpCommand"), target: `${data.well} — ${label}`, on })}
      writeValue={slot === "pumpOn" || slot === "pumpOff" ? (on) => pumpCommandText(on, slot === "pumpOn" ? data.pumpOnWriteValue : data.pumpOffWriteValue) : undefined}
    />
  );

  return (
    <div className="flex h-full flex-col bg-card text-[12px] text-foreground" style={{ colorScheme: "light" }} data-testid="pump-control">
      <div role="tablist" className="flex border-b border-border">
        <span role="tab" aria-selected className="border-b-2 border-primary px-4 py-2 font-semibold">
          {tr("PumpControl_SendPumpCommands")}
        </span>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-[1fr_2px_1fr] grid-rows-[1fr_2px_1fr] p-2.5">
        <Quadrant title={tr("PumpControl_PumpOnOff")} className="col-start-1 row-start-1">
          <Row label={tr("PumpControl_PumpOn")}>{toggle("pumpOn", "Pump On")}</Row>
          <Row label={tr("PumpControl_PumpOff")}>{toggle("pumpOff", "Pump Off")}</Row>
          <Row label={tr("PumpControl_PushUpdate")}>{toggle("pushStartStop", "Push update (Start/Stop)")}</Row>
        </Quadrant>
        <div className="col-start-2 row-span-3 row-start-1" style={{ background: PURPLE }} />
        <Quadrant title={tr("PumpControl_SetFrequency")} className="col-start-3 row-start-1">
          <Row label={tr("PumpControl_Frequency")}>
            <SetpointLabel panel={data} slot="frequency" label={tr("PumpControl_Frequency2")} />
          </Row>
          <Row label={tr("PumpControl_PushUpdate")}>{toggle("pushFrequency", "Push update (Frequency)")}</Row>
        </Quadrant>
        <div className="col-span-3 col-start-1 row-start-2" style={{ background: PURPLE }} />
        <Quadrant title={tr("PumpControl_RemoteClear")} className="col-start-1 row-start-3">
          <Row label={tr("PumpControl_RemoteClear2")}>
            <SetpointLabel panel={data} slot="remoteClear" label={tr("PumpControl_RemoteClear")} />
          </Row>
        </Quadrant>
        <Quadrant title={tr("PumpControl_RemoteLockOut")} className="col-start-3 row-start-3">
          <Row label={tr("PumpControl_RemoteLockOut2")}>
            <SetpointLabel panel={data} slot="remoteLockout" label={tr("PumpControl_RemoteLockOut")} />
          </Row>
        </Quadrant>
      </div>
    </div>
  );
}

function Quadrant({ title, className, children }: { title: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={`p-2.5 ${className ?? ""}`}>
      <div className="mb-1 inline-block border-b-2 border-border pb-0.5 text-[16px] font-bold text-muted-foreground">{title}</div>
      <div className="flex flex-col">{children}</div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center">
      <span className="w-[140px] whitespace-pre py-1 text-[13px] font-bold text-muted-foreground">{label}</span>
      <span className="ml-[25px] mt-[5px]">{children}</span>
    </div>
  );
}

/**
 * EnsoSetpointLabel / ScaledFrequencySetpointLabel: the current value in a box; clicking it (when writable) opens
 * the write box, Enter or ✓ writes, ✕ or Escape leaves.
 */
function SetpointLabel({ panel, slot, label }: { panel: PumpPanel; slot: "frequency" | "remoteClear" | "remoteLockout"; label: string }) {
  return (
    <SetpointTextBox
      tag={panel.slots[slot].tag ?? undefined}
      label={label}
      target={`${panel.well} — ${label}`}
      testId={`pump-${slot}`}
      request={(text) => ({ source: "pump-control", well: panel.well, slot, text })}
      preview={slot === "frequency" ? (text) => frequencyWrite(text, panel.frequencyMultiplier) : undefined}
    />
  );
}
