import { useMemo, useState } from "react";
import { Navigate, useLocation, useParams, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { AppWindow, LayoutGrid, LogOut, Map as MapIcon, Save, X, type LucideIcon } from "lucide-react";
import { getSessionId } from "@/lib/api";
import { DownloadManagerProvider } from "@/lib/DownloadManagerContext";
import { SessionMonitor } from "@/components/app/SessionMonitor";
import { UserSettings } from "@/components/app/UserSettings";
import { DownloadButton } from "@/components/app/DownloadButton";
import { BrandMark } from "@/components/app/Brand";
import { EnsoShellActionsProvider, type EnsoShellActions } from "@/enso/context";
import { beaconAssetPayload, beaconHistoryPayload } from "@/features/shellTools/model";
import { controlConfigs, useAlarmPushRefresh, useLiveStatus, useModules } from "@/enso/hooks";
import { hasUnsavedViewConfigs, saveConfigEdits, useConfigEditsVersion } from "@/enso/configEdits";
import { Button } from "@ds/components/button";
import { ThemeToggle } from "@ds/components/theme-controls";
import { StatusDot } from "@ds/components/display";
import { Tooltip } from "@ds/components/tooltip";
import { cn } from "@ds/utils/cn";
import { IconBadge, IconPopup, ShellIcon } from "./IconBar";
import { APP_ROOT, useShellNavigation } from "./navigation";
import { sameGuid } from "./modules";
import { shellIcons } from "./shellIcons";
import { useLogout } from "./session";
import { allViews, viewByKey } from "./viewRegistry";
import { ViewContent, ViewFrame, ViewLoading } from "./ViewFrame";
import { useWindowActions, useWindowsStore, WindowsLayer, WindowsProvider } from "./windows";
import { useOpenTrend } from "./trendBridge";
import { WellDiagnosticsWindow } from "@/features/wellDiagnostics/WellDiagnosticsWindow";
import { useTranslation } from "react-i18next";
import { tx } from "@/lib/i18n";

const GROUP_LABELS = { charts: "Charts and history", admin: "Configuration and diagnostics", alarms: "Alarms" } as const;

/** Height of the app header; the frames sit below it. */
const HEADER = "3.5rem";

/**
 * Enso.UI.ApplicationBase.MainWindow on the web: an app header (brand, module navigation, the tool icons the user's
 * roles allow, windows, downloads, theme, connection and user), the default modules' first views in the background
 * frame (for LIFT: the GIS map with the Lift overview on top), other views in the foreground frame, and child windows
 * floating above.
 */
export function AppShell() {
  if (!getSessionId()) return <Navigate to="/login" replace />;
  return (
    <DownloadManagerProvider>
      <WindowsProvider>
        <ShellBody />
      </WindowsProvider>
    </DownloadManagerProvider>
  );
}

function ShellBody() {
  const { t } = useTranslation();
  useAlarmPushRefresh();
  const openTrend = useOpenTrend();
  const nav = useShellNavigation();
  const windows = useWindowActions();
  const actions = useMemo<EnsoShellActions>(
    () => ({
      openTrend,
      // LoadAssetPropertiesViewCommand / LoadAssetTrendsViewCommand: "" = the selected well.
      openAssetProperties: (asset) => nav.openView("asset-properties", { asset }),
      openAssetTrends: (asset) => nav.openView("asset-trends", { asset }),
      // ViewAssetActiveAlarmsCommandHandler: the triggered alarms of the asset.
      openAssetAlarms: (asset) => nav.openView("beacons", beaconAssetPayload(asset)),
      // ViewTagActiveAlarmsCommandHandler: the History tab searching that tag.
      openTagAlarms: (tag) => nav.openView("beacons", { tab: "history", asset: tag }),
      openTagHistory: (tags) => nav.openView("tag-history", { tags: tags.join(", ") }),
      openBeaconHistory: (range) => nav.openView("beacons", beaconHistoryPayload(range)),
      openTextWindow: (title, text) =>
        void windows.open(title, () => <pre className="h-full overflow-auto whitespace-pre-wrap bg-card p-3 font-mono text-[12px] text-card-foreground">{text}</pre>, { width: 700, height: 450 }),
      openWellDiagnostics: ({ assetName, timestamp, displayName, hasCustomRange }) => {
        const p = (n: number) => String(n).padStart(2, "0");
        const at = `${p(timestamp.getMonth() + 1)}/${p(timestamp.getDate())}/${timestamp.getFullYear()} ${p(timestamp.getHours())}:${p(timestamp.getMinutes())}:${p(timestamp.getSeconds())}`;
        void windows.open(
          hasCustomRange ? `Diagnostics for ${assetName} - ${at}` : `Diagnostics for ${assetName} - ${displayName ?? ""}`,
          () => <WellDiagnosticsWindow assetName={assetName} timestamp={timestamp} displayName={displayName} hasCustomRange={hasCustomRange} />,
          { width: 800, height: 500 },
        );
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [openTrend, nav.openView, windows],
  );
  return (
    <EnsoShellActionsProvider value={actions}>
      <SessionMonitor />
      <div className="fixed inset-0 overflow-hidden bg-background">
        <AppHeader />
        <main className="absolute inset-x-0 bottom-0" style={{ top: HEADER }}>
          <BackgroundFrame />
          <ForegroundFrame />
          <div className="pointer-events-none absolute bottom-1 right-2 z-[150] text-[10px] text-muted-foreground/80 print:hidden">{t("Shell_CopyrightNyblLLCAllRightsReserved")}</div>
        </main>
        <WindowsLayer />
      </div>
    </EnsoShellActionsProvider>
  );
}

function BackgroundFrame() {
  const { data, isLoading } = useModules();
  const views = useMemo(() => {
    if (!data) return [];
    // ModulesLoadedEventHandler: every IsDefault module's first view, in the user's module order.
    return data.modules
      .filter((m) => m.isDefault)
      .map((m) => allViews().find((v) => v.background && sameGuid(v.module, m.guid) && (v.index ?? 0) === 0))
      .filter((v): v is NonNullable<typeof v> => !!v);
  }, [data]);

  if (isLoading) return <ViewLoading />;
  return (
    <div className="absolute inset-0">
      {views.map((v) => (
        <div key={v.key} className="pointer-events-none absolute inset-0">
          <ViewContent view={v} payload={{}} />
        </div>
      ))}
    </div>
  );
}

function useForegroundKey() {
  const location = useLocation();
  const match = /^\/app\/v\/([^/]+)/.exec(location.pathname);
  return match ? decodeURIComponent(match[1]) : null;
}

function ForegroundFrame() {
  const key = useForegroundKey();
  if (!key) return null;
  return <ForegroundRoute viewKey={key} />;
}

function ForegroundRoute({ viewKey }: { viewKey: string }) {
  const [params] = useSearchParams();
  const payload = useMemo(() => Object.fromEntries(params.entries()), [params]);
  const view = viewByKey(viewKey);
  if (!view) return <Navigate to={APP_ROOT} replace />;
  return (
    <motion.div
      key={viewKey}
      initial={{ opacity: 0, y: 10, scale: 0.995 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      className="absolute inset-2 z-[200] sm:inset-3"
    >
      <ViewFrame view={view} payload={payload} />
    </motion.div>
  );
}

// ---------------------------------------------------------------------------------------------------

function AppHeader() {
  const { t } = useTranslation();
  const { data } = useModules();
  const permissions = data?.permissions ?? {};
  return (
    <header
      className="absolute inset-x-0 top-0 z-[300] flex items-center gap-2 border-b border-border/70 bg-card/85 px-3 shadow-sm backdrop-blur-lg supports-[backdrop-filter]:bg-card/75 print:hidden"
      style={{ height: HEADER }}
    >
      <div className="flex shrink-0 items-center gap-2.5 pr-2">
        <BrandMark className="h-8 w-8" />
        <span className="hidden whitespace-nowrap text-[15px] font-semibold tracking-tight text-foreground sm:inline">
          {t("Auth_Nybl")} <span className="text-primary">{t("Nav_ProductName")}</span>
        </span>
      </div>
      <span className="mx-1 hidden h-6 w-px bg-border md:block" />
      <ModulesNav />
      <div className="flex-1" />
      <div className="flex shrink-0 items-center gap-1.5">
        {(["charts", "admin", "alarms"] as const).map((group) => {
          const icons = shellIcons().filter((i) => (i.group ?? "admin") === group && (!i.permission || permissions[i.permission]));
          if (!icons.length) return null;
          return (
            <div key={group} role="group" aria-label={GROUP_LABELS[group]} className="flex items-center gap-0.5 rounded-xl border border-border/60 bg-muted/40 p-0.5">
              {icons.map((i) => (
                <div key={i.key} className="contents">
                  {i.render()}
                </div>
              ))}
            </div>
          );
        })}
        <span className="mx-1 h-6 w-px bg-border" />
        <WindowsMenu />
        <DownloadButton />
        <ThemeToggle className="h-9 w-9 rounded-lg" />
        <ConnectionStatus />
        <UserSettings />
        <ExitControl />
      </div>
    </header>
  );
}

/**
 * EnsoMainMenu as header navigation: "Overview" (the background frame — closes the foreground view) and the module
 * views with IsLoadedIntoMenu of the modules this user has, in their order.
 */
function ModulesNav() {
  const { t } = useTranslation();
  const { data } = useModules();
  const nav = useShellNavigation();
  const current = useForegroundKey();
  const items = useMemo(
    () =>
      (data?.modules ?? []).flatMap((m) =>
        allViews().filter((v) => v.inMenu && sameGuid(v.module, m.guid)),
      ),
    [data],
  );
  return (
    <nav aria-label={t("Shell_Modules")} className="flex min-w-0 items-center gap-0.5 overflow-x-auto">
      <NavPill label={t("Shell_Overview")} icon={MapIcon} active={current === null} onClick={nav.closeForeground} />
      {items.map((v) => (
        <NavPill key={v.key} label={tx(v.displayName.trim())} title={tx(v.displayName)} icon={v.navIcon ?? LayoutGrid} active={current === v.key} onClick={() => nav.openView(v.key)} />
      ))}
    </nav>
  );
}

function NavPill({ label, title, icon: Icon, active, onClick }: { label: string; title?: string; icon: LucideIcon; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      title={title ?? label}
      aria-current={active ? "page" : undefined}
      onClick={onClick}
      className="relative flex h-9 shrink-0 items-center gap-2 rounded-lg px-3 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {active && <motion.span layoutId="nav-active-pill" className="absolute inset-0 rounded-lg bg-primary/10" transition={{ type: "spring", stiffness: 400, damping: 32 }} />}
      <Icon className={cn("relative h-4 w-4", active ? "text-primary" : "text-muted-foreground")} />
      <span className={cn("relative whitespace-nowrap", active ? "font-semibold text-primary" : "text-muted-foreground hover:text-foreground")}>{label}</span>
    </button>
  );
}

/** ChildWindowViewer: open child windows, restore / close, clear all. */
function WindowsMenu() {
  const { t } = useTranslation();
  const windows = useWindowsStore((s) => s.windows);
  const w = useWindowActions();
  const count = windows.length;
  return (
    <IconPopup icon={<AppWindow />} title={t("Shell_Windows")} width={320} disabled={count === 0} badge={count > 0 ? <IconBadge>{count}</IconBadge> : null}>
      {(close) => (
        <div className="space-y-0.5">
          <div className="flex justify-end pb-1">
            <Button
              variant="link"
              size="xs"
              className="h-6 px-1"
              onClick={() => {
                w.closeAll();
                close();
              }}
            >
              {t("Shell_ClearAll")}
            </Button>
          </div>
          {windows.map((win) => (
            <div key={win.id} className="group flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-accent">
              <AppWindow className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <button
                className="flex-1 truncate text-left"
                title={t("Shell_Restore")}
                onClick={() => {
                  w.restore(win.id);
                  close();
                }}
              >
                {tx(win.title)}
                {win.minimized && <span className="ml-1 text-[11px] text-muted-foreground">{t("Shell_Minimized")}</span>}
              </button>
              <button className="ds-icon-button invisible h-6 w-6 group-hover:visible" title={t("Common_Close")} onClick={() => w.close(win.id)}>
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </IconPopup>
  );
}

/** ExitControl: "Exiting Nybl lift.ai - continue?" Yes / No — Yes signs out. */
function ExitControl() {
  const { t } = useTranslation();
  const logout = useLogout();
  // ExitControl.IsBaseControlCacheUnsaved: unsaved configurator changes are offered for saving before leaving.
  useConfigEditsVersion();
  const unsaved = hasUnsavedViewConfigs();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const save = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      await saveConfigEdits((names) => names.forEach((n) => controlConfigs.clear(n)));
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : t("Shell_FailedToSaveConfigurations"));
    } finally {
      setSaving(false);
    }
  };
  return (
    <IconPopup icon={<LogOut />} title={t("Shell_ExitApplication")} width={300}>
      {(close) => (
        <div className="px-1">
          {unsaved && (
            <div className="mt-1 flex items-center gap-2 rounded-md border border-warning/40 bg-warning/10 px-2 py-1.5 text-foreground animate-in fade-in-0">
              <span className="flex-1">{t("Shell_UnsavedConfigurations")}</span>
              <Button variant="ghost" size="icon-sm" title={t("Shell_SaveConfigurations")} aria-label={t("Shell_SaveConfigurations")} loading={saving} onClick={() => void save()}>
                <Save className="h-4 w-4" />
              </Button>
            </div>
          )}
          {saveError && <p className="pt-1 text-danger">{saveError}</p>}
          <p className="py-2 text-foreground">{t("Shell_ExitingNyblLiftAiContinue")}</p>
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="outline" size="sm" onClick={close}>
              {t("Shell_No")}
            </Button>
            <Button variant="destructive" size="sm" onClick={() => void logout()}>
              {t("Shell_Yes")}
            </Button>
          </div>
        </div>
      )}
    </IconPopup>
  );
}

/** NetworkStatusIndicator: the live stream's state. */
function ConnectionStatus() {
  const { t } = useTranslation();
  const nav = useShellNavigation();
  const status = useLiveStatus();
  const label =
    status === "open" ? t("Shell_Connected") : status === "reconnecting" ? t("Shell_ReconnectingToServer") : status === "connecting" ? t("Shell_Connecting") : t("Shell_NotConnected");
  const dot = <StatusDot token={status === "open" ? "success" : status === "idle" ? "neutral" : "warning"} pulse={status === "connecting" || status === "reconnecting"} size={9} />;
  // NetworkStatusIndicator: without a connection the indicator says so and opens Diagnostics on click.
  if (status !== "open")
    return (
      <Tooltip content={t("Shell_NoConnectionDetected")} side="bottom">
        <button type="button" className="inline-flex h-9 w-7 items-center justify-center rounded-md hover:bg-accent" aria-label={t("Shell_NetworkStatus", { status: label })} onClick={() => nav.openView("diagnostics")}>
          {dot}
        </button>
      </Tooltip>
    );
  return (
    <Tooltip content={t("Shell_NetworkStatus", { status: label })} side="bottom">
      <span className="inline-flex h-9 w-7 items-center justify-center" aria-label={t("Shell_NetworkStatus", { status: label })} role="status">
        {dot}
      </span>
    </Tooltip>
  );
}

/** For routes: /app/v/:key handled inside AppShell (the background stays mounted). */
export function useViewKey() {
  return useParams().key;
}

export { ShellIcon };
