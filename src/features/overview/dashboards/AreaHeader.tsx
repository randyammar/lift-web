import type { Asset } from "@/enso/types";
import { MapPinned } from "lucide-react";
import { SingleSelect } from "@ds/components/single-select";
import { BrandMark } from "@/components/app/Brand";
import { Trans, useTranslation } from "react-i18next";

/** The dashboards' header: Nybl logo, "Displaying {AssetType} STATISTICS for" and the Areas combo box. */
export function AreaHeader({ areas, selected, onSelect, loading }: { areas: Asset[]; selected: Asset | null; onSelect: (name: string) => void; loading: boolean }) {
  const { t } = useTranslation();
  return (
    <div className="relative flex h-[48px] items-center gap-3 pl-14">
      <BrandMark className="h-9 w-9" />
      <div className="flex items-center gap-2">
        <span className="text-[14px] text-muted-foreground">
          <Trans i18nKey="Overview_DisplayingStatisticsFor" values={{ type: selected?.assetType ?? "" }} components={{ b: <span className="font-semibold text-foreground" /> }} />
        </span>
        <MapPinned className="h-4 w-4 text-primary" />
        <div className="min-w-[220px]">
          <SingleSelect
            label={t("Overview_Area")}
            value={selected?.name ?? ""}
            onChange={onSelect}
            options={areas.map((a) => ({ value: a.name, label: a.displayName ?? a.name }))}
            placeholder={loading ? "Loading..." : ""}
            className="h-9 bg-card text-[13px]"
          />
        </div>
      </div>
    </div>
  );
}

/** LoadSelectedArea: keep the current pick, else the overlay's selected field, else the first area. */
export function pickArea(areas: Asset[], current: string | null, selectedField: string): string | null {
  if (!areas.length) return current;
  if (current && areas.some((a) => a.name === current)) return current;
  return areas.some((a) => a.name === selectedField) ? selectedField : areas[0].name;
}
