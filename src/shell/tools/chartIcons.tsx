import { ChartSpline, Clock, Orbit } from "lucide-react";
import { ShellIcon } from "../IconBar";
import { ICON_ORDER, defineShellIcons } from "../shellIcons";
import { useWindowActions } from "../windows";
import { DynagraphWindow, HistorianDynagraphWindow, TrendWindow } from "./ChartWindows";
import { useTranslation } from "react-i18next";

// MainWindow's Trend / Dynagraph / Historian Dynagraph buttons (MainViewModel.Launch*WindowCommand),
// each opening an 800×500 child window titled like WPF's.

function TrendIcon() {
  const { t } = useTranslation();
  const w = useWindowActions();
  return <ShellIcon icon={<ChartSpline />} title={t("Common_Trend")} onClick={() => w.open("Nybl Trend", () => <TrendWindow />, { width: 800, height: 500 })} />;
}

function DynagraphIcon() {
  const { t } = useTranslation();
  const w = useWindowActions();
  return <ShellIcon icon={<Orbit />} title={t("Common_Dynagraph")} onClick={() => w.open("Nybl Dynagraph", () => <DynagraphWindow />, { width: 800, height: 500 })} />;
}

function HistorianDynagraphIcon() {
  const { t } = useTranslation();
  const w = useWindowActions();
  return (
    <ShellIcon
      icon={
        <span className="relative inline-flex">
          <Orbit />
          <Clock className="absolute -bottom-1 -right-1.5 rounded-full bg-card" style={{ width: 11, height: 11 }} />
        </span>
      }
      title={t("Common_HistorianDynagraph")}
      onClick={() => w.open("Nybl Historian Dynagraph", () => <HistorianDynagraphWindow />, { width: 800, height: 500 })}
    />
  );
}

defineShellIcons([
  { key: "trend", order: ICON_ORDER.trend, group: "charts", permission: "System.ViewTrendIcon", render: () => <TrendIcon /> },
  { key: "dynagraph", order: ICON_ORDER.dynagraph, group: "charts", permission: "System.ViewDynagraphIcons", render: () => <DynagraphIcon /> },
  { key: "historianDynagraph", order: ICON_ORDER.historianDynagraph, group: "charts", permission: "System.ViewDynagraphIcons", render: () => <HistorianDynagraphIcon /> },
]);
