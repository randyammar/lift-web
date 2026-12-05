import { useEffect, useRef, useState } from "react";
import { fetchBlob, triggerDownload } from "@/lib/api";
import { cn } from "@ds/utils/cn";
import { VectorIcon } from "@/shell/frameContext";
import { BASE, downloadJobZip } from "./jobs";
import type { ReportJob } from "./model";
import { useTranslation } from "react-i18next";

/**
 * The generated PDFs, shown like ReportDocumentViewer: one tab per file, Save / Print, the browser's viewer for
 * paging and zoom — and, for several files (WPF writes one per well into the chosen folder), all of them as a .zip.
 */
export function PdfFiles({ job, zipName, onClose }: { job: ReportJob; zipName: string; onClose?: () => void }) {
  const { t } = useTranslation();
  const [active, setActive] = useState(0);
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    let cancelled = false;
    let made: string | null = null;
    setUrl(null);
    setError(false);
    fetchBlob(`${BASE}/${job.id}/files/${active}`)
      .then((blob) => {
        if (cancelled || !blob) return;
        made = URL.createObjectURL(blob.type ? blob : new Blob([blob], { type: "application/pdf" }));
        setUrl(made);
      })
      .catch(() => !cancelled && setError(true));
    return () => {
      cancelled = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [job.id, active]);

  const file = job.files[active];
  return (
    <div className="flex h-full min-h-[480px] flex-col border border-border bg-card" data-testid="report-pdf">
      <div className="flex items-center gap-1 border-b border-border bg-muted px-1 py-0.5">
        <ToolButton icon="SaveIcon" title={t("NewPassword_Save")} disabled={!url} onClick={() => url && file && triggerDownload(url, file.name)} />
        <ToolButton icon="PrinterIcon" title={t("Common_Print")} disabled={!url} onClick={() => frame.current?.contentWindow?.print()} />
        {job.zip && <ToolButton icon="SaveAllIcon" title={t("LiftReports_SaveAllZip")} onClick={() => void downloadJobZip(job, zipName)} />}
        {job.files.length > 1 && (
          <div role="tablist" className="ml-2 flex min-w-0 flex-wrap">
            {job.files.map((f) => (
              <button
                key={f.index}
                role="tab"
                aria-selected={f.index === active}
                className={cn("border-b-2 px-2 py-1 text-[12px]", f.index === active ? "border-primary font-semibold" : "border-transparent text-muted-foreground")}
                onClick={() => setActive(f.index)}
              >
                {f.name}
              </button>
            ))}
          </div>
        )}
        {onClose && (
          <button className="ml-auto px-2 text-[12px] text-foreground hover:underline" onClick={onClose}>
            {t("Common_Close")}
          </button>
        )}
      </div>
      <div className="relative min-h-0 flex-1">
        {url && <iframe ref={frame} title={file?.name ?? "Report"} src={url} className="h-full w-full border-0" />}
        {!url && !error && <div className="absolute inset-0 flex items-center justify-center text-foreground">{t("Loading")}</div>}
        {error && <div className="absolute inset-0 flex items-center justify-center text-danger">{t("LiftReports_UnableToOpenTheReport")}</div>}
      </div>
    </div>
  );
}

function ToolButton({ icon, title, disabled, onClick }: { icon: string; title: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button title={title} aria-label={title} disabled={disabled} onClick={onClick} className="p-1 hover:bg-accent disabled:opacity-40">
      <VectorIcon name={icon} size={18} />
    </button>
  );
}

/** "Generating report" overlay (RadBusyIndicator, Windows8Touch). */
export function Busy({ text = "Loading..." }: { text?: string }) {
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-card/70" role="status">
      <div className="flex flex-col items-center gap-2 text-foreground">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        <span>{text}</span>
      </div>
    </div>
  );
}
