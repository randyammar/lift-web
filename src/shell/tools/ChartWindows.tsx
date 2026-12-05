import { useState } from "react";
import { EnsoTrend } from "@/enso/charts/EnsoTrend";
import { EnsoDynagraph, EnsoHistorianDynagraph } from "@/enso/charts/EnsoDynagraph";
import { TagPicker } from "./TagPicker";
import { useTranslation } from "react-i18next";

// LIFT-Demo: with the mock backend on, the toolbar chart windows open with sample wells already plotted.
const DEMO = import.meta.env.VITE_DEMO === "true";
const DEMO_TREND_TAGS = DEMO ? ["ALP-101.MotorFrequency", "ALP-101.IntakePressure", "ALP-101.MotorCurrent", "ALP-101.MotorTemperature"] : [];
const DEMO_CARD_TAGS = DEMO ? ["BRV-206.SurfaceCard", "BRV-206.DownholeCard"] : [];
const DEMO_HISTORY_CARD_TAGS = DEMO ? ["BRV-206.SurfaceCard"] : [];

/** MainViewModel.LaunchTrendWindowCommand / EnsoTrendStandalone: a standalone trend, axes by unit type. */
export function TrendWindow({ initialTags = DEMO_TREND_TAGS }: { initialTags?: string[] }) {
  const [tags, setTags] = useState(initialTags);
  return (
    <div className="flex h-full flex-col bg-card">
      <TagPicker tags={tags} onChange={setTags} />
      <div className="min-h-0 flex-1">
        <EnsoTrend tag={tags.join(", ")} standalone axisScaleMode="MultipleByUnitType" timeSlice={initialTags.length ? 1 : 0} />
      </div>
    </div>
  );
}

/** LaunchDynagraphWindowCommand: standalone EnsoDynagraph (latest cards of the chosen tags). */
export function DynagraphWindow() {
  const { t } = useTranslation();
  const [tags, setTags] = useState<string[]>(DEMO_CARD_TAGS);
  return (
    <div className="flex h-full flex-col bg-card">
      <TagPicker tags={tags} onChange={setTags} placeholder={t("Shell_SearchDynagraphTagsToAdd")} />
      <div className="min-h-0 flex-1 p-2">
        <EnsoDynagraph tag={tags.join(", ")} height="100%" />
      </div>
    </div>
  );
}

/** LaunchHistorianDynagraphWindowCommand: standalone EnsoHistorianDynagraph. */
export function HistorianDynagraphWindow() {
  const { t } = useTranslation();
  const [tags, setTags] = useState<string[]>(DEMO_HISTORY_CARD_TAGS);
  return (
    <div className="flex h-full flex-col bg-card">
      <TagPicker tags={tags} onChange={setTags} placeholder={t("Shell_SearchDynagraphTagsToAdd")} />
      <div className="min-h-0 flex-1">
        <EnsoHistorianDynagraph tag={tags.join(", ")} />
      </div>
    </div>
  );
}
