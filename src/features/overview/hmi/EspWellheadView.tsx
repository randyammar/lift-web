import { useEffect, useMemo, useState } from "react";
import { EnsoView, WellScope } from "@/enso/context";
import { EnsoLabel } from "@/enso/EnsoLabel";
import { EnsoTrend } from "@/enso/charts/EnsoTrend";
import type { Asset } from "@/enso/types";
import { ErrorOverlayScreen } from "@/components/enso/ErrorOverlayScreen";
import { useViewTitle } from "@/shell/frameContext";
import { useSelectedAssets } from "@/shell/selection";
import { AssetTypes, isSupportedWell, useAssets } from "../../common/assets";

const VIEW = "Enso.Sole.Lift.Overview.UI.HMI.EspWellheadView";

/** Each side: four trends (EspTags[0..3] / [8..11]) with their labels (EspTags[4..7] / [12..19]). */
const LEFT: { trend: string; labels: [string, string][] }[] = [
  {
    trend: "UpstreamPressureTrend",
    labels: [["Upstream Pressure", "UpstreamPressureLabel"]],
  },
  {
    trend: "DischargePressureTrend",
    labels: [["Discharge Pressure", "DischargePressureLabel"]],
  },
  {
    trend: "IntakePressureTrend",
    labels: [["Intake Pressure", "IntakePressureLabel"]],
  },
  {
    trend: "IntakeTemperatureTrend",
    labels: [["Discharge Temperature", "IntakeTemperatureLabel"]],
  },
];
const RIGHT: { trend: string; labels: [string, string][] }[] = [
  {
    trend: "DownstreamPressureTrend",
    labels: [["Downstream Pressure", "DownstreamPressureLabel"]],
  },
  {
    trend: "CurrentTrend",
    labels: [
      ["Current A", "CurrentALabel"],
      ["Current B", "CurrentBLabel"],
      ["Current C", "CurrentCLabel"],
    ],
  },
  {
    trend: "VoltageTrend",
    labels: [
      ["Voltage AC", "VoltageACLabel"],
      ["Voltage BA", "VoltageBALabel"],
      ["Voltage CB", "VoltageCBLabel"],
    ],
  },
  {
    trend: "WindingTemperatureTrend",
    labels: [["Motor Temperature", "WindingTemperatureLabel"]],
  },
];

/** LoadSelectedWellNameFromDataCenter: the first selected supported well; the tags follow it only when it is an ESP well. */
export function useHmiWell(): { found: boolean; esp: Asset | null } {
  const { data: assets } = useAssets();
  const selected = useSelectedAssets();
  const first = useMemo(() => {
    for (const name of selected) {
      const a = assets?.find((x) => x.name === name);
      if (a && isSupportedWell(a.assetTypeId)) return a;
    }
    return null;
  }, [assets, selected]);
  const [esp, setEsp] = useState<Asset | null>(null);
  useEffect(() => {
    if (first?.assetTypeId === AssetTypes.ESP_WELL) setEsp(first);
  }, [first]);
  return { found: !!first, esp };
}

/**
 * Enso.Sole.Lift.Overview.UI.HMI.EspWellheadView ("ESP Well Display"): the ESP well drawing (EspVectorDrawing,
 * converted to SVG) between eight trends with their live labels, on the selected ESP well; "No ESP Well
 * selected." when no supported well is selected.
 */
export default function EspWellheadView() {
  const { data: assets } = useAssets();
  const { found, esp } = useHmiWell();
  useViewTitle(esp?.displayName?.trim() ? `ESP Well Details (${esp.displayName})` : "ESP Well Details");

  const side = (items: typeof LEFT, align: "left" | "right") => (
    <div className={`absolute bottom-2.5 top-2.5 grid grid-cols-[450px_auto] grid-rows-4 ${align === "left" ? "left-2.5" : "right-2.5"}`}>
      {items.map((it) => (
        <div key={it.trend} className="contents">
          <EnsoTrend name={it.trend} height={200} className="w-[450px] self-center bg-transparent" />
          <div className="mt-2.5 flex flex-col">
            {it.labels.map(([title, name], i) => (
              <div key={name} className={i ? "mt-0.5 flex flex-col" : "flex flex-col"}>
                <span className="font-semibold text-foreground">{title}</span>
                <EnsoLabel name={name} className="text-foreground" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <EnsoView type={VIEW}>
      <WellScope well={esp?.name ?? null}>
        <div className="relative h-full min-h-[860px] border-[0.5px] border-border bg-primary/10" data-testid="esp-hmi">
          <div className="absolute inset-0 bg-card/90">
            <div className="absolute inset-0 flex items-center justify-center">
              <img
                src="/lift/overview/esp_vector.svg"
                alt=""
                className="mb-[30px] h-[800px] w-[400px] object-contain"
                style={{

                }}
              />
            </div>
            {side(LEFT, "left")}
            {side(RIGHT, "right")}
            {assets && !found && <ErrorOverlayScreen message="No ESP Well selected." />}
          </div>
        </div>
      </WellScope>
    </EnsoView>
  );
}
