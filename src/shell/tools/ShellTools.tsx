import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, BellRing, History, PanelsTopLeft, RotateCcw, Ruler, Save, Stethoscope } from "lucide-react";
import { tokenColor, type TokenName } from "@ds/theme/tokens";
import { Input } from "@ds/components/input";
import { apiGet, apiPost } from "@/lib/api";
import { AlertDialog } from "@ds/components/dialogs";
import { hasUnsavedViewConfigs, saveConfigEdits, useConfigEditsVersion } from "@/enso/configEdits";
import { controlConfigs, useLivePoll, useModules } from "@/enso/hooks";
import { cn } from "@ds/utils/cn";
import { changedUnits, filterUnitTypes, type UnitTypeRow } from "@/features/shellTools/model";
import { IconPopup, ShellIcon } from "../IconBar";
import { useShellNavigation } from "../navigation";
import { ICON_ORDER, defineShellIcons } from "../shellIcons";
import { useTranslation } from "react-i18next";

/** Beacon severity (1 information … 4 very critical) → its token. */
const SEVERITY_TOKEN: Record<number, TokenName> = {
  1: "severity-information",
  2: "severity-urgent",
  3: "severity-critical",
  4: "severity-very-critical",
};

/** AlarmIndicator: the Alarms icon follows the highest severity of the user's beacons and opens ActivatedBeaconView. */
function AlarmIndicator() {
  const { t: tr } = useTranslation();
  const nav = useShellNavigation();
  const refetchInterval = useLivePoll(3000);
  const { data } = useQuery<{ severity: number }>({ queryKey: ["beacons", "highest"], queryFn: () => apiGet("/api/beacons/highest"), refetchInterval });
  const severity = data?.severity ?? 0;
  const token = SEVERITY_TOKEN[severity];
  return (
    <ShellIcon
        title={tr("Common_Alarms")}
        attrs={{ "data-severity": severity }}
        onClick={() => nav.openView("beacons")}
        icon={
          token ? (
            <BellRing className={cn(severity === 4 && "animate-pulse")} style={{ color: tokenColor(token) }} />
          ) : (
            <Bell />
          )
        }
        badge={token ? <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full ring-2 ring-card" style={{ background: tokenColor(token) }} /> : null}
      />
  );
}

function TagHistoryIcon() {
  const { t: tr } = useTranslation();
  const nav = useShellNavigation();
  return <ShellIcon icon={<History />} title={tr("Shell_TagHistory")} onClick={() => nav.openView("tag-history")} />;
}

/**
 * BaseControlConfigurationManager: "Save Configuration" — writes the runtime configurator's pending changes
 * (BaseControlCache.SaveCacheToDatabase). Only administrators see it (MainWindow); disabled with nothing to save.
 */
function SaveConfigurationIcon() {
  const { t: tr } = useTranslation();
  const { data: modules } = useModules();
  useConfigEditsVersion();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!modules?.isAdministrator) return null;
  const unsaved = hasUnsavedViewConfigs();
  const save = async () => {
    setBusy(true);
    try {
      await saveConfigEdits((names) => names.forEach((n) => controlConfigs.clear(n)));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to save the configurations.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <ShellIcon icon={<Save />} badge={unsaved ? <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-warning ring-2 ring-card" /> : null} title={tr("Shell_SaveConfiguration")} disabled={!unsaved || busy} onClick={() => void save()} />
      <AlertDialog message={error} onClose={() => setError(null)} />
    </>
  );
}

/** DiagnosticsLauncher: opens the Diagnostics view. */
function DiagnosticsIcon() {
  const { t: tr } = useTranslation();
  const nav = useShellNavigation();
  return <ShellIcon icon={<Stethoscope />} title={tr("Shell_Diagnostics")} onClick={() => nav.openView("diagnostics")} />;
}

function PlotCollectionsIcon() {
  const { t: tr } = useTranslation();
  const nav = useShellNavigation();
  return <ShellIcon icon={<PanelsTopLeft />} title={tr("Shell_PlotCollections")} onClick={() => nav.openView("plot-collections")} />;
}

type UnitsResponse = { types: UnitTypeRow[]; enabled: boolean; isReadOnly: boolean };

/** UserUnitSelector: "Select Units" — a unit per unit type, saved through the user-unit service. */
function UnitsIcon() {
  const { t: tr } = useTranslation();
  const qc = useQueryClient();
  const { data } = useQuery<UnitsResponse>({ queryKey: ["units"], queryFn: () => apiGet("/api/shell/units"), staleTime: 5 * 60 * 1000 });
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [expanded, setExpanded] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (data) setSelected(Object.fromEntries(data.types.map((t) => [t.unitType, t.unit])));
  }, [data]);

  const rows = data?.types ?? [];
  const changed = changedUnits(rows, selected);
  const unsaved = Object.keys(changed).length > 0;

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await apiPost("/api/shell/units", { units: changed });
      // The Director now converts this user's values and labels to the new units.
      await qc.invalidateQueries({ queryKey: ["units"] });
      await qc.invalidateQueries({ queryKey: ["tags"] });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to save the units.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <IconPopup
      icon={<Ruler />}
      title={tr("Shell_Units")}
      heading={unsaved ? "Select Units - Unsaved" : "Select Units"}
      width={380}
      open={open}
      onOpenChange={setOpen}
      disabled={!data?.enabled}
    >
      <div data-testid="units-selector">
        <div className="mb-1 flex items-center gap-1">
          <Input inputSize="sm" aria-label={tr("Shell_SearchUnits")} placeholder={tr("Common_Search")} className="flex-1" value={search} onChange={(e) => setSearch(e.target.value)} />
          <button title={tr("NewPassword_Save")} aria-label={tr("Shell_SaveUnits")} disabled={!unsaved || busy || data?.isReadOnly} className="ds-icon-button h-7 w-7" onClick={save}>
            <Save className="h-4 w-4" />
          </button>
          <button title={tr("Shell_Reset")} aria-label={tr("Shell_ResetUnits")} disabled={!unsaved || busy} className="ds-icon-button h-7 w-7" onClick={() => setSelected(Object.fromEntries(rows.map((t) => [t.unitType, t.unit])))}>
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>
        {error && <div className="mb-1 text-[11px] text-danger">{error}</div>}
        <div className="max-h-[420px] overflow-auto">
          {filterUnitTypes(rows, search).map((t) => (
            <div key={t.unitType} className="border-b border-border/60 last:border-0">
              <button className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left hover:bg-accent" onClick={() => setExpanded((e) => (e === t.unitType ? null : t.unitType))}>
                <span>{t.unitType}</span>
                <span className={cn("font-semibold", selected[t.unitType] !== t.unit && "text-warning")}>{selected[t.unitType]}</span>
              </button>
              {expanded === t.unitType && (
                <div className="mb-1 rounded-md bg-muted/60 py-1">
                  {t.units.map((u) => (
                    <button
                      key={u}
                      className={cn("block w-full rounded px-6 py-0.5 text-center hover:bg-accent", selected[t.unitType] === u && "bg-primary text-primary-foreground hover:bg-primary")}
                      onClick={() => setSelected((s) => ({ ...s, [t.unitType]: u }))}
                    >
                      {u}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </IconPopup>
  );
}

// MainViewModel.LoadIconVisibility roles (ApplicationRoles).
defineShellIcons([
  { key: "configuration", order: ICON_ORDER.configuration, group: "admin", render: () => <SaveConfigurationIcon /> },
  { key: "diagnostics", order: ICON_ORDER.diagnostics, group: "admin", permission: "System.ViewDiagnosticsIcon", render: () => <DiagnosticsIcon /> },
  { key: "tagHistory", order: ICON_ORDER.tagHistory, group: "charts", permission: "System.ViewTagHistoryIcon", render: () => <TagHistoryIcon /> },
  { key: "units", order: ICON_ORDER.units, group: "admin", permission: "System.ViewUnitsConfiguratorIcon", render: () => <UnitsIcon /> },
  { key: "alarms", order: ICON_ORDER.alarms, group: "alarms", permission: "System.ViewAlarmsIcon", render: () => <AlarmIndicator /> },
  { key: "plotCollections", order: ICON_ORDER.plotCollections, group: "charts", permission: "System.ViewPlotCollectionsIcon", render: () => <PlotCollectionsIcon /> },
]);
