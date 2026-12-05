import { Segmented } from "@ds/components/display";
import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { EnsoLabel } from "@/enso/EnsoLabel";
import { EnsoTrend } from "@/enso/charts/EnsoTrend";
import { EnsoHistorianPolarChart } from "@/enso/charts/EnsoHistorianPolarChart";
import { useMappings, useTagDescriptions } from "@/enso/hooks";
import { replaceDeviceNameInTag } from "@/enso/tagHelper";
import { MODULES } from "@/shell/modules";
import { useSelectedWellOfType } from "../common/assets";

import { ESP, valiantTitle } from "./header";
import { useViewTitle } from "@/shell/frameContext";
import { useTranslation } from "react-i18next";

/** DashboardViewModel.mTimeSliceSelectionPeriodDictionary (hours; -1 = Custom). */
export const VALIANT_TIME_SLICES: [string, number][] = [
  ["1 hour", 1],
  ["6 hours", 6],
  ["12 hours", 12],
  ["24 hours", 24],
  ["1 week", 168],
  ["1 month", 720],
  ["3 months", 2160],
  ["6 months", 4320],
  ["1 year", 8640],
  ["Custom", -1],
];

/** UpdateDuration: Daily 1 day @ 15 min, Weekly 7 days @ 1 hour, Monthly 30 days @ 6 hours. */
export function valiantDuration(duration: "Daily" | "Weekly" | "Monthly", now = new Date()) {
  const days = duration === "Daily" ? 1 : duration === "Weekly" ? 7 : 30;
  const resolution = duration === "Daily" ? 15 : duration === "Weekly" ? 60 : 360;
  return {
    start: new Date(now.getTime() - days * 86400000),
    end: now,
    resolution,
  };
}

/**
 * Nybl.Module.ValiantDashboard.UI.DashboardView: time slice + custom range, the motor current / intake
 * pressure polar charts (daily / weekly / monthly), and for each "User Tags" mapping entry its value, unit
 * and a trend, all on the selected ESP well.
 */
export default function ValiantDashboardView() {
  const { t: tr } = useTranslation();
  const well = useSelectedWellOfType(ESP);
  const wellName = well?.name ?? "";
  useViewTitle(valiantTitle(well));
  const { data: mappings } = useMappings(MODULES.VALIANT_DASHBOARD);

  // LoadMappings runs once, in the constructor, for the well selected then: entries whose point exists.
  const [initialWell] = useState(wellName);
  const userTags = useMemo(() => {
    const list: string[] = [];
    const sorted = [...(mappings ?? [])].sort((a, b) => a.displaySortOrder - b.displaySortOrder);
    for (const m of sorted) {
      if (m.variableName !== "User Tags" || !m.defaultValue?.trim()) continue;
      for (const entry of m.defaultValue.split(",")) {
        const tag = entry.split(";")[0];
        if (tag?.trim()) list.push(replaceDeviceNameInTag(tag, initialWell));
      }
    }
    return list;
  }, [mappings, initialWell]);
  const { loaded, data: descriptions } = useTagDescriptions(userTags);
  const items = loaded ? userTags.filter((t) => descriptions[t]).map((t) => ({ tag: t, label: descriptions[t]?.description ?? "" })) : [];

  const [sliceOption, setSliceOption] = useState("1 hour");
  const [slice, setSlice] = useState(0); // the trends start at TimeSlice Default until the combo box changes
  const [customStart, setCustomStart] = useState(() => toInput(new Date(Date.now() - 3600000)));
  const [customEnd, setCustomEnd] = useState(() => toInput(new Date()));
  const customRange = useMemo(() => ({ from: new Date(customStart), to: new Date(customEnd) }), [customStart, customEnd]);
  const isCustom = sliceOption === "Custom";

  const [duration, setDuration] = useState<"Daily" | "Weekly" | "Monthly">("Daily");
  const [polarRange, setPolarRange] = useState(() => valiantDuration("Daily"));
  const [radialOpen, setRadialOpen] = useState(true);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  return (
    <div className="h-full overflow-auto" data-testid="valiant-module">
      <div className="flex flex-col bg-card text-foreground">
        <div className="flex min-h-[50px] items-center">
          <span className="ml-[5px] mr-[3px] text-muted-foreground">{tr("Common_SelectTimeSlice2")}</span>
          <select
            aria-label={tr("Common_SelectTimeSlice")}
            className="ds-input h-7 text-xs mx-[3px] w-[110px]"
            value={sliceOption}
            onChange={(e) => {
              setSliceOption(e.target.value);
              setSlice(VALIANT_TIME_SLICES.find(([n]) => n === e.target.value)?.[1] ?? 0);
            }}
          >
            {VALIANT_TIME_SLICES.map(([n]) => (
              <option key={n}>{n}</option>
            ))}
          </select>
          <span className="mx-[5px] h-[30px] border-l border-border" />
          <span className="text-muted-foreground">{tr("Common_From2")} </span>
          <input
            type="datetime-local"
            aria-label={tr("Common_From")}
            className="ds-input h-7 text-xs min-w-[160px]"
            disabled={!isCustom}
            value={customStart}
            onChange={(e) => setCustomStart(e.target.value)}
          />
          <span className="ml-[5px] text-muted-foreground">{tr("Common_To3")} </span>
          <input
            type="datetime-local"
            aria-label={tr("Common_To")}
            className="ds-input h-7 text-xs min-w-[160px]"
            disabled={!isCustom}
            value={customEnd}
            onChange={(e) => setCustomEnd(e.target.value)}
          />
        </div>

        <Expander header={<span>{tr("Valiant_RadialCharts")}</span>} open={radialOpen} onToggle={() => setRadialOpen((o) => !o)}>
          <div className="mt-px grid grid-cols-[auto_1fr_1fr] border border-border bg-muted/35">
            <div className="mx-2 flex flex-col justify-center">
              <Segmented
                size="xs"
                className="flex-col items-stretch"
                value={duration}
                onChange={(d) => {
                  setDuration(d);
                  setPolarRange(valiantDuration(d));
                }}
                options={(["Daily", "Weekly", "Monthly"] as const).map((d) => ({ value: d, label: d }))}
              />
            </div>
            {[
              ["Motor Current", `${wellName}.MotorActualCurrent`],
              ["Intake Pressure", `${wellName}.IntakePressure`],
            ].map(([title, tag]) => (
              <div key={title} className="flex flex-col items-center">
                <span className="font-semibold text-foreground">{title}</span>
                <EnsoHistorianPolarChart
                  tag={wellName ? tag : null}
                  start={polarRange.start}
                  end={polarRange.end}
                  resolutionMinutes={polarRange.resolution}
                  seriesColors="chart-1"
                  title={title}
                  height={200}
                  className="my-[5px] w-full py-[5px]"
                />
              </div>
            ))}
          </div>
        </Expander>

        {items.map((item) => {
          const tag = replaceDeviceNameInTag(item.tag, wellName); // UpdateWellData retargets every control
          return (
            <Expander
              key={item.tag}
              className="m-[2px]"
              header={<span className="text-[15px] font-bold text-muted-foreground">{item.label}</span>}
              open={!collapsed[item.tag]}
              onToggle={() => setCollapsed((c) => ({ ...c, [item.tag]: !c[item.tag] }))}
            >
              <div className="m-[5px] grid grid-cols-[auto_1fr]">
                <div className="flex w-[250px] items-start self-start">
                  <EnsoLabel tag={tag} showUnit={false} fontWeight={700} fontSize={40} />
                  <EnsoLabel tag={tag} showValue={false} fontWeight={700} fontSize={20} className="mb-2 ml-[5px] self-end text-muted-foreground" />
                </div>
                <EnsoTrend
                  tag={tag}
                  timeSlice={slice}
                  customRange={customRange}
                  group="MySharedMouseGroup"
                  minHeight={175}
                  height={175}
                  className="bg-card"
                />
              </div>
            </Expander>
          );
        })}
      </div>
    </div>
  );
}

/** RadExpander (Windows8): a header row with the arrow, the content below. */
function Expander({
  header,
  open,
  onToggle,
  children,
  className,
}: {
  header: React.ReactNode;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <button className="flex w-full items-center gap-1 px-1 py-1 text-left hover:bg-muted" aria-expanded={open} onClick={onToggle}>
        {open ? <ChevronDown className="h-4 w-4 text-muted-foreground" /> : <ChevronRight className="h-4 w-4 text-muted-foreground" />}
        {header}
      </button>
      {open && children}
    </div>
  );
}

function toInput(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
