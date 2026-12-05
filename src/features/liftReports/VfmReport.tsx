import { useEffect, useState } from "react";
import { apiPost } from "@/lib/api";
import { AlertDialog } from "@ds/components/dialogs";
import { Busy } from "./GeneratedFiles";
import { downloadJobFile, downloadJobZip, useReportJob } from "./jobs";
import { DateField, GroupBox, RadButton } from "./WellsFilter";
import { consolidatedSearchEnabled, lastWeek, VFM_FOLDER, type ReportJob, type VfmKind, type WellRef } from "./model";
import { useTranslation } from "react-i18next";

/**
 * The VFM accuracy reports (Nybl.Module.Lift.Reports.UI.VFM): Settings Accuracy and Outputs Accuracy (a time range
 * and the checked ESP wells, one workbook per well) and Consolidated Accuracy (a time range, every ESP well, the
 * outputs workbook and optionally the coefficients one). The gateway runs the report's own view model; the files
 * it writes into "Settings Accuracy" / "Outputs Accuracy" / "Consolidated Accuracy" are downloaded (a .zip when
 * there are several), and the view model's summary is shown as its alert does.
 */
export function VfmReport({ kind, wells }: { kind: VfmKind; wells: WellRef[] }) {
  const { t } = useTranslation();
  const consolidated = kind === "consolidated";
  // InitializeTimestamps: Now - 7 days .. Now (time of day kept until a date is picked).
  const [range, setRange] = useState(() => lastWeek(new Date()));
  const [checked, setChecked] = useState<string[]>([]);
  const [coefficients, setCoefficients] = useState(false);
  const [started, setStarted] = useState<ReportJob | null>(null);
  const job = useReportJob(started);
  const [alert, setAlert] = useState<string | null>(null);

  // When the job ends: its files are downloaded and its summary shown (RadWindow.Alert).
  useEffect(() => {
    if (!job || job.status === "running") return;
    if (job.status === "error") {
      setAlert(job.message ?? "Unable to generate the report.");
      return;
    }
    const zipName = `${VFM_FOLDER[kind]}.zip`;
    if (job.files.length > 1) void downloadJobZip(job, zipName);
    else if (job.files.length === 1) void downloadJobFile(job, 0);
    const saved = job.files.length > 1 ? zipName : job.files[0]?.name;
    setAlert([job.message ?? "Excel export finished.", saved ? `Downloaded: ${saved}` : null].filter(Boolean).join("\n\n"));
  }, [job, kind]);

  const allSelected = wells.length > 0 && checked.length === wells.length;
  const enabled = consolidated ? consolidatedSearchEnabled(range.from, range.to) : checked.length > 0;
  const busy = job?.status === "running";

  const generate = async () => {
    try {
      const res = (await apiPost(`/api/lift-reports/vfm/${kind}`, {
        wells: consolidated ? [] : checked,
        from: range.from.toISOString(),
        to: range.to.toISOString(),
        coefficients,
      })) as ReportJob;
      setStarted(res);
    } catch (e) {
      setAlert(e instanceof Error ? e.message : "Unable to generate the report.");
    }
  };

  return (
    <div className="relative text-[12px] text-foreground" data-testid={`vfm-report-${kind}`}>
      {consolidated ? (
        <>
          <GroupBox header={t("LiftReports_ReportType")}>
            <div className="mx-2.5 my-[5px] flex flex-col">
              <ToggleCheck label={t("LiftReports_VFMOutputs")} checked disabled onChange={() => undefined} />
              <ToggleCheck label={t("LiftReports_VFMCoefficients")} checked={coefficients} onChange={setCoefficients} />
            </div>
          </GroupBox>
          <GroupBox header={t("LiftReports_TimeRange")}>
            <TimeRange range={range} onChange={setRange} />
          </GroupBox>
        </>
      ) : (
        <div className="grid grid-cols-[1fr_1fr_auto]">
          <GroupBox header={t("LiftReports_TimeRange")}>
            <TimeRange range={range} onChange={setRange} dateOnly />
          </GroupBox>
          <GroupBox header={t("LiftReports_SelectWells")} className="mx-[5px]">
            <label className="mx-[5px] flex items-center gap-1">
              <input type="checkbox" className="accent-primary" checked={allSelected} onChange={(e) => setChecked(e.target.checked ? wells.map((w) => w.name) : [])} /> {t("LiftReports_SelectAll")}
            </label>
            <div className="m-[5px] h-[200px] overflow-auto border border-border" data-testid="vfm-wells">
              {wells.map((w) => (
                <label key={w.name} className="flex items-center gap-1 px-1 py-0.5 hover:bg-muted">
                  <input
                    type="checkbox"
                    checked={checked.includes(w.name)}
                    onChange={(e) => setChecked((c) => (e.target.checked ? [...c, w.name] : c.filter((x) => x !== w.name)))}
                  />
                  {w.name}
                </label>
              ))}
            </div>
          </GroupBox>
        </div>
      )}
      <div className="flex justify-end">
        <RadButton className="mr-2.5 mt-2.5 min-w-[100px] whitespace-nowrap" disabled={!enabled || busy} onClick={generate}>
          {t("LiftReports_GenerateReport")}
        </RadButton>
      </div>
      {busy && <Busy />}
      <AlertDialog message={alert} onClose={() => setAlert(null)} />
    </div>
  );
}

function TimeRange({ range, onChange, dateOnly: datesOnly }: { range: { from: Date; to: Date }; onChange: (r: { from: Date; to: Date }) => void; dateOnly?: boolean }) {
  const { t } = useTranslation();
  return (
    <div className="grid grid-cols-[auto_1fr] items-center gap-x-1">
      <span className="mt-2.5 text-muted-foreground">{t("Common_From2")} </span>
      <DateField label={t("Common_From")} dateOnly={datesOnly} value={range.from} onChange={(from) => onChange({ ...range, from })} className="mt-2.5 min-w-[160px]" />
      <span className="mt-2.5 text-muted-foreground">{t("Common_To3")} </span>
      <DateField label={t("Common_To")} dateOnly={datesOnly} value={range.to} onChange={(to) => onChange({ ...range, to })} className="mt-2.5" />
    </div>
  );
}

/** RadToggleButton with the ToggleButtonCheckBoxStyle: a check box drawn as a button. */
function ToggleCheck({ label, checked, disabled, onChange }: { label: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className={`mt-[5px] flex items-center gap-1 ${disabled ? "text-muted-foreground" : ""}`}>
      <input type="checkbox" className="accent-primary" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} /> {label}
    </label>
  );
}
