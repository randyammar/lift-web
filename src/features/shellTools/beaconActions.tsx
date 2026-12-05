import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { apiPost, fetchBlob } from "@/lib/api";
import { cn } from "@ds/utils/cn";
import { EnsoTrend } from "@/enso/charts/EnsoTrend";
import { useEnsoShellActions } from "@/enso/context";
import { useShellNavigation } from "@/shell/navigation";
import { selection } from "@/shell/selection";
import { useWindowActions } from "@/shell/windows";
import type { Beacon, BeaconEventAction } from "./model";
import { useTranslation } from "react-i18next";

/** The classes LIFT's detectors name in their BeaconEventActions (TypeUtil.CreateInstance(ClassName, AssemblyName)). */
export const EVENT_ACTION_CLASSES = {
  trend: "Enso.BaseControls.TrendAction.ShowEnsoTrendAction",
  dashboard: "Enso.Sole.Lift.Overview.UI.ValiantDashboard.ShowDashboardAction",
  wellDiagnostics: "Nybl.Module.WellDiagnostics.UI.ShowWellDiagnosticsAction",
  feedback: "Enso.Module.AnomalousRMP.UI.AnomalyDetection.Actions.ShowBeaconSeverityFeedbackAction",
} as const;

/** DateTime.ToShortDateString() + ToShortTimeString() (en-US). */
export function shortDateTime(d: Date) {
  const h = d.getHours() % 12 || 12;
  return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()} ${h}:${String(d.getMinutes()).padStart(2, "0")} ${d.getHours() < 12 ? "AM" : "PM"}`;
}

/** ShowEnsoTrendAction.SetCustomInfo: the device's EventProperties tags ("a,b" → "WELL.a,WELL.b"), a month either side of the beacon. */
export function trendActionArgs(beacon: Pick<Beacon, "tagName" | "timestamp">, eventProperties: string | null) {
  const asset = beacon.tagName.split(".")[0];
  const tags = (eventProperties ?? "").split(",").map((t) => `${asset}.${t}`);
  const at = new Date(beacon.timestamp);
  const from = new Date(at);
  from.setMonth(from.getMonth() - 1);
  const to = new Date(at);
  to.setMonth(to.getMonth() + 1);
  return { asset, tags, from, to, title: `Trend for ${asset} over ${shortDateTime(from)} - ${shortDateTime(to)}` };
}

export type EventActionPanel = { expanded: boolean; content: { kind: "default" } | { kind: "feedback"; beacon: Beacon } };

/**
 * ActivatedBeaconViewModel2.OnEventActionSelected for the web: the action's view either opens on its own (trend /
 * diagnostics child window, Valiant dashboard — the expander then collapses to its default text) or shows in the
 * expander (the FPI feedback form). Classes the client can't create do nothing, as TypeUtil.CreateInstance returns null.
 */
export function useEventActions() {
  const windows = useWindowActions();
  const nav = useShellNavigation();
  const shell = useEnsoShellActions();
  const [panel, setPanel] = useState<EventActionPanel>({ expanded: false, content: { kind: "default" } });
  const collapse = () => setPanel({ expanded: false, content: { kind: "default" } });

  const run = useCallback(
    (action: BeaconEventAction, beacon: Beacon) => {
      switch (action.className) {
        case EVENT_ACTION_CLASSES.trend: {
          const t = trendActionArgs(beacon, action.eventProperties);
          collapse();
          windows.open(
            t.title,
            () => (
              <div className="h-full bg-card p-[5px]" style={{ colorScheme: "light" }}>
                <EnsoTrend tag={t.tags.join(", ")} standalone axisScaleMode="MultipleByUnitType" timeSlice={-1} initialRange={{ from: t.from, to: t.to }} />
              </div>
            ),
            { width: 800, height: 500 },
          );
          return;
        }
        case EVENT_ACTION_CLASSES.dashboard: {
          // ShowDashboardAction.SelectWell + LoadModuleViewCommand(Valiant dashboard, 0).
          const well = beacon.tagName.split(".")[0];
          if (!selection.get().includes(well)) selection.set([...selection.get(), well]);
          collapse();
          nav.openView("valiant-dashboard");
          return;
        }
        case EVENT_ACTION_CLASSES.wellDiagnostics:
          collapse();
          shell.openWellDiagnostics?.({ assetName: beacon.tagName.split(".")[0], timestamp: new Date(beacon.timestamp), displayName: beacon.displayName, hasCustomRange: false });
          return;
        case EVENT_ACTION_CLASSES.feedback:
          setPanel({ expanded: true, content: { kind: "feedback", beacon } });
          return;
        default:
          return;
      }
    },
    [windows, nav, shell],
  );
  return { panel, setPanel, run };
}

const iconUrls = new Map<string, Promise<string | null>>();

/** The action's IconPath (a WPF pack URI), served by the gateway from the module's resources. */
function useActionIcon(path: string | null) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!path) return;
    let cancelled = false;
    if (!iconUrls.has(path))
      iconUrls.set(
        path,
        fetchBlob(`/api/beacons/action-icon?path=${encodeURIComponent(path)}`)
          .then((b) => (b ? URL.createObjectURL(b) : null))
          .catch(() => null),
      );
    void iconUrls.get(path)!.then((u) => !cancelled && setUrl(u));
    return () => {
      cancelled = true;
    };
  }, [path]);
  return url;
}

function ActionButton({ action, onClick }: { action: BeaconEventAction; onClick: () => void }) {
  const icon = useActionIcon(action.iconPath);
  return (
    <button
      type="button"
      title={action.tooltip ?? undefined}
      aria-label={action.tooltip ?? action.className ?? "Event action"}
      className="invisible m-[3px] h-[24px] min-w-[24px] border border-border bg-card p-0.5 group-hover:visible"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      {icon ? <img src={icon} alt="" width={18} height={18} className="h-[18px] w-[18px] object-contain" /> : null}
    </button>
  );
}

/** The Actions column's ItemsControl over EventActions (shown while the row is hovered). */
export function EventActionButtons({ beacon, onRun }: { beacon: Beacon; onRun: (a: BeaconEventAction, b: Beacon) => void }) {
  return (
    <>
      {(beacon.eventActions ?? []).map((a, i) => (
        <ActionButton key={`${a.className}-${i}`} action={a} onClick={() => onRun(a, beacon)} />
      ))}
    </>
  );
}

/** The RadExpander (ExpandDirection="Left") beside the grid: SelectedEventAction.Content. */
export function EventActionExpander({ panel, onToggle, history }: { panel: EventActionPanel; onToggle: () => void; history?: Record<string, unknown> }) {
  const { t: tr } = useTranslation();
  return (
    <div className="flex h-full shrink-0" data-testid="event-action-expander">
      <button type="button" title={panel.expanded ? "Collapse" : "Expand"} aria-expanded={panel.expanded} className="flex w-[22px] items-start justify-center border-l border-border pt-2 hover:bg-muted" onClick={onToggle}>
        {panel.expanded ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
      </button>
      {panel.expanded && (
        <div className="w-[300px] overflow-auto border-[0.5px] border-border p-[5px]">
          {panel.content.kind === "feedback" ? (
            <FeedbackView key={panel.content.beacon.id} beacon={panel.content.beacon} history={history} />
          ) : (
            <div className="flex h-full flex-col items-center justify-center p-[5px] text-center font-semibold">
              <span>{tr("ShellTools_NoEventActionHasBeenSelected")}</span>
              <span>{tr("ShellTools_PleaseSelectAnActionToView")}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** DateTime.ToString() (en-US "G"). */
const dotnetTime = (iso: string) => {
  const d = new Date(iso);
  const h = d.getHours() % 12 || 12;
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()} ${h}:${p(d.getMinutes())}:${p(d.getSeconds())} ${d.getHours() < 12 ? "AM" : "PM"}`;
};

/** Enso.Module.AnomalousRMP's FeedbackView: "Was this alarm valid?", a comment, Submit (nothing is shown afterwards). */
function FeedbackView({ beacon, history }: { beacon: Beacon; history?: Record<string, unknown> }) {
  const { t: tr } = useTranslation();
  const [valid, setValid] = useState(false);
  const [comment, setComment] = useState("");
  const submit = () => void apiPost("/api/beacons/feedback", { beaconId: beacon.id, tagName: beacon.tagName, wasActualFailure: valid, comment, history }).catch(() => undefined);
  return (
    <div className="p-[5px]" data-testid="feedback-view">
      <div className="text-[13px] font-bold text-muted-foreground">{tr("ShellTools_AlarmFeedback")}</div>
      <div className="mt-2.5 border-b border-primary text-[12px] font-bold text-muted-foreground">
        <div>{beacon.tagName}</div>
        <div className="mt-0.5 pb-[5px]">{dotnetTime(beacon.timestamp)}</div>
      </div>
      <label className="mt-[15px] flex items-center gap-0.5">
        <input type="checkbox" className="accent-primary" checked={valid} onChange={(e) => setValid(e.target.checked)} />
        <span className="ml-0.5">{tr("ShellTools_WasThisAlarmValid")}</span>
      </label>
      <div className="mt-2.5">
        <div>{tr("ShellTools_PleaseEnterCommentsIfAny")}</div>
        <input aria-label={tr("ShellTools_PleaseEnterCommentsIfAny")} className={cn("mt-[5px] h-5 w-full border border-border px-1")} value={comment} onChange={(e) => setComment(e.target.value)} />
      </div>
      <button type="button" className="mt-2.5 h-[30px] w-full border border-border bg-muted hover:bg-accent" onClick={submit}>
        {tr("ShellTools_Submit")}
      </button>
    </div>
  );
}
