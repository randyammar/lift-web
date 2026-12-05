import { X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useTagDescriptions, useTagValues } from "@/enso/hooks";
import { displayQuality } from "@/enso/quality";
import { alarmTime } from "@/features/alarms/alarmsApi";
import { AlarmsViewer } from "@/features/alarms/AlarmsViewer";

const time = (iso: string | null | undefined) => (iso ? alarmTime(iso) : "");
const show = (value: unknown) => (value === null || value === undefined ? "" : typeof value === "object" ? JSON.stringify(value) : String(value));

/**
 * Enso.UI.ApplicationBase.TagDetails.TagDetailsView ("Tag Details ({key})"): the point's description on the left,
 * its current quality / timestamp / value / display value on the right, and below them the Alarms Viewer filtered
 * to this tag (FilterByTagName) with its tabs and summary section collapsed.
 */
export function TagDetails({ tag, onClose }: { tag: string; onClose: () => void }) {
  const { t } = useTranslation();
  const { data: desc } = useTagDescriptions([tag]);
  const values = useTagValues([tag]);
  const d = desc[tag];
  const v = values[tag];
  const field = (label: string, value: unknown) => (
    <>
      <span className="justify-self-end whitespace-nowrap font-semibold text-muted-foreground">{label}</span>
      <input readOnly className="ds-input h-7 w-full text-xs" value={show(value)} aria-label={label} />
    </>
  );
  const title = t("TagDetails_Title", { tag });
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-scrim/30 animate-in fade-in-0 duration-200" onClick={onClose}>
      <div
        role="dialog"
        aria-label={title}
        className="flex h-[85vh] w-[min(1100px,95vw)] flex-col overflow-hidden rounded-lg border border-border bg-card text-[12px] text-foreground shadow-xl animate-in fade-in-0 zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-border px-4 py-2.5">
          <span className="font-semibold">{title}</span>
          <button className="ds-icon-button h-7 w-7" title={t("Common_Close")} aria-label={t("Common_Close")} onClick={onClose}>
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="grid max-h-[55%] shrink-0 grid-cols-[auto_minmax(0,1fr)_auto_minmax(0,1.4fr)] items-center gap-x-3 gap-y-2 overflow-auto p-4">
          {field(t("TagDetails_TagName"), d?.key ?? tag)}
          {field(t("TagDetails_ValueQuality"), displayQuality(v?.q))}
          {field(t("TagDetails_TagDisplayName"), d?.displayKey)}
          {field(t("TagDetails_ValueTimestamp"), v?.ts ? time(v.ts) : "")}
          {field(t("TagDetails_IOType"), d?.ioType)}
          {field(t("TagDetails_Value"), v?.v)}
          {field(t("TagDetails_DataType"), d?.dataType)}
          {field(t("TagDetails_DisplayValue"), v?.d)}
          {field(t("TagDetails_ValueFormat"), d?.format)}
          <span />
          <span />
          {field(t("TagDetails_UnitType"), d?.unitType)}
          <span />
          <span />
          {field(t("TagDetails_Unit"), d?.unit)}
          <span />
          <span />
          {field(t("TagDetails_Visibility"), (d as { visibility?: string } | undefined)?.visibility)}
          <span />
          <span />
          {field(t("TagDetails_RequiresWriteAuthentication"), d?.requiresWriteAuthentication)}
          <span />
          <span />
          {field(t("TagDetails_ConfiguredMinimumValue"), d?.min)}
          <span />
          <span />
          {field(t("TagDetails_ConfiguredMaximumValue"), d?.max)}
          <span />
          <span />
          {field(t("TagDetails_ConfiguredDimension"), d?.dimension)}
          <span />
          <span />
        </div>
        <div className="min-h-[220px] flex-1 border-t border-border" data-testid="tag-details-alarms">
          <AlarmsViewer tags={[tag]} showTabs={false} showSummary={false} />
        </div>
      </div>
    </div>
  );
}
