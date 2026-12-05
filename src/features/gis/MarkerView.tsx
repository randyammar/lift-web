import { useTagValues } from "@/enso/hooks";
import { EnsoLabel } from "@/enso/EnsoLabel";
import { toNumber } from "@/enso/charts/chartKit";
import { cn } from "@ds/utils/cn";
import { tokenColor, type TokenName } from "@ds/theme/tokens";
import { FACILITY_STATUS, FIELD_STATUS, kindOf, RIG_STATUS, statusFill, WELL_STATUS, webImagePath } from "./markerKinds";
import type { GisMarker } from "./types";
import { useTranslation } from "react-i18next";
import { tx } from "@/lib/i18n";

/** The live status colour / tooltip of a marker (ProductionAlarm, Alarm, RigStatus…). */
export function useMarkerStatus(marker: GisMarker): { brush: string | null; token?: TokenName; tooltip: string | null } {
  const kind = kindOf(marker.markerType);
  const tag = kind.statusProperty ? marker.properties[kind.statusProperty]?.tag ?? null : null;
  const values = useTagValues(tag ? [tag] : []);
  if (!tag) return { brush: null, tooltip: null };
  const raw = values[tag]?.v;
  if (raw === undefined) return { brush: null, tooltip: null };
  const n = typeof raw === "boolean" ? (raw ? 1 : 0) : toNumber(raw);
  if (kind.family === "well") {
    const s = n === null ? undefined : WELL_STATUS[Math.trunc(n)];
    return s ? { brush: statusFill(s.token), token: s.token, tooltip: tx(s.tooltip) } : { brush: null, tooltip: "Unknown status for well." };
  }
  const scheme = kind.family === "facility" ? FACILITY_STATUS : kind.family === "field" ? FIELD_STATUS : kind.family === "rig" ? RIG_STATUS : null;
  const s = scheme && n !== null ? scheme[Math.trunc(n)] : undefined;
  if (!s) return { brush: null, tooltip: null };
  return { brush: statusFill(s.token), token: s.token, tooltip: tx(s.tooltip) };
}

/**
 * The marker element (EspWellComponent and friends): the asset icon (32px) above its display name in a
 * label tinted with the status colour; selected markers are ringed in the accent colour.
 */
export function MarkerView({ marker, selected }: { marker: GisMarker; selected: boolean }) {
  const kind = kindOf(marker.markerType);
  const status = useMarkerStatus(marker);
  const name = marker.asset?.displayName ?? marker.displayName ?? marker.name;

  if (kind.family === "image") {
    const src = webImagePath(marker.properties.ImageSource?.value) ?? kind.icon!;
    const scale = Number(marker.properties.ImageScale?.value) || 1;
    return <img src={src} alt={name} title={name} style={{ width: 32 * scale, height: 32 * scale }} className="cursor-pointer object-contain" draggable={false} />;
  }

  // The icon is drawn as a mask filled with the status colour (theme text colour without a status), and the name
  // label takes the status colour as its background — the same colours as the map legend.
  const iconColor = status.token ? tokenColor(status.token) : tokenColor("foreground");
  return (
    <div
      title={status.tooltip ?? name}
      data-status={status.token ?? ""}
      className={cn(
        "flex cursor-pointer flex-col items-center rounded-lg p-[3px] transition-transform hover:scale-110",
        selected ? "bg-primary/15 ring-2 ring-primary" : "ring-0",
      )}
    >
      <span
        aria-hidden
        className="block h-8 w-8 drop-shadow-md"
        style={{
          background: iconColor,
          WebkitMaskImage: `url(${kind.icon})`,
          maskImage: `url(${kind.icon})`,
          WebkitMaskSize: "contain",
          maskSize: "contain",
          WebkitMaskRepeat: "no-repeat",
          maskRepeat: "no-repeat",
          WebkitMaskPosition: "center",
          maskPosition: "center",
        }}
      />
      <div
        className={cn(
          "mt-0.5 whitespace-nowrap rounded-md px-1.5 py-px text-center text-[10px] font-semibold leading-tight shadow-sm",
          status.token ? "text-primary-foreground drop-shadow-sm" : "border border-border/80 bg-card text-foreground",
        )}
        style={status.token ? { background: tokenColor(status.token, 0.92) } : undefined}
      >
        {name}
      </div>
    </div>
  );
}

/**
 * ShowWellInfo: ESPWellDetailsComponent (asset type 7) / SRPWellDetailsComponent (5). Both have their
 * "Equipment" block commented out in WPF, so only "Production" shows: the ESP card binds the marker's
 * current / optimized production tags (Monitoring / Optimization module permitting); the SRP card shows
 * the two rates WPF hard-codes in its XAML.
 */
export function WellDetailsCard({ marker, monitoringAvailable, optimizationAvailable }: { marker: GisMarker; monitoringAvailable: boolean; optimizationAvailable: boolean }) {
  const { t } = useTranslation();
  const type = marker.asset?.assetTypeId;
  if (type !== 7 && type !== 5) return null;
  const isEsp = type === 7;
  const oil = marker.properties.CurrentProduction?.tag ?? null;
  const optimized = marker.properties.OptimizedProduction?.tag ?? null;
  if (isEsp && !monitoringAvailable) return <div className="w-[210px] rounded-lg border border-border bg-popover/95 p-1.5 shadow-lg" />;
  return (
    <div className="w-[210px] rounded-lg border border-border bg-popover/95 p-1.5 text-[11px] text-popover-foreground shadow-lg backdrop-blur animate-in fade-in-0 slide-in-from-top-1 duration-200" data-testid="well-details-card">
      <div className="mb-1 border-b border-border px-0.5 pb-1 font-semibold text-primary">{t("Gis_Production")}</div>
      <div className="grid grid-cols-[1.3fr_1fr] gap-x-1">
        <span className="p-0.5">{t("Gis_CurrentOilRate")}</span>
        {isEsp ? oil ? <EnsoLabel tag={oil} fontSize={11} className="!min-h-0" /> : <span /> : <span className="whitespace-pre p-0.5">{t("Gis_N110000Bpd")}</span>}
        {(!isEsp || optimizationAvailable) && (
          <>
            <span className="p-0.5">{t("Gis_OptimizedOilRate")}</span>
            {isEsp ? optimized ? <EnsoLabel tag={optimized} fontSize={11} className="!min-h-0" /> : <span /> : <span className="whitespace-pre p-0.5">{t("Gis_N114539Bpd")}</span>}
          </>
        )}
      </div>
    </div>
  );
}
