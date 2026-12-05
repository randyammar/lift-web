import { useEffect, useRef, useState } from "react";
import { apiPost, fetchBlob, triggerDownload } from "@/lib/api";
import { PromptDialog, AlertDialog } from "@ds/components/dialogs";
import { VectorIcon } from "@/shell/frameContext";
import type { ViewProps } from "@/shell/viewRegistry";
import { reportImages } from "./chartCapture";
import { useTranslation } from "react-i18next";

export type ModuleReportKind = "esp-monitoring" | "esp-optimization" | "srp-monitoring" | "pcp";

/**
 * A lift module's report view (ESP Summary Report, ESP Optimization Report, SRP / PCP summary reports): the
 * gateway runs the module's own report view model and the result is shown like Enso.UI.Components'
 * ReportDocumentViewer — Save, Print and "Add or Edit Comment" (appended to a copy of the report), with the
 * browser's PDF viewer for paging, zoom and rotation.
 */
export function ModuleReportView({ kind, payload }: { kind: ModuleReportKind } & ViewProps) {
  const { t: tr } = useTranslation();
  const well = payload.Well ?? "";
  const [reportId, setReportId] = useState<string | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "empty" | "error">("loading");
  const [comment, setComment] = useState("");
  const [prompt, setPrompt] = useState(false);
  const [alert, setAlert] = useState<string | null>(null);
  const frame = useRef<HTMLIFrameElement>(null);

  const show = (blob: Blob | null) => {
    setUrl((old) => {
      if (old) URL.revokeObjectURL(old);
      return blob ? URL.createObjectURL(blob) : null;
    });
    setState(blob ? "ready" : "empty");
  };

  useEffect(() => {
    if (!well) {
      setState("empty");
      return;
    }
    let cancelled = false;
    setState("loading");
    (async () => {
      const res = (await apiPost(`/api/reports/module/${kind}`, { well, images: reportImages.get(kind, well) })) as { id: string; empty: boolean };
      if (cancelled) return;
      setReportId(res.id);
      setComment("");
      show(res.empty ? null : await fetchBlob(`/api/reports/module/${res.id}/pdf`));
    })().catch(() => !cancelled && setState("error"));
    return () => {
      cancelled = true;
    };
  }, [kind, well]);

  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);

  const save = () => {
    if (!url) return;
    try {
      triggerDownload(url, `${kind}-${well}.pdf`);
    } catch {
      setAlert("Unable to save report");
    }
  };
  const applyComment = async (text: string) => {
    setPrompt(false);
    if (!reportId) return;
    setComment(text);
    show(await fetchBlob(`/api/reports/module/${reportId}/comment`, { comment: text }));
  };

  const ready = state === "ready";
  return (
    <div className="flex h-full flex-col border border-border bg-card" data-testid="module-report">
      <div className="flex items-center gap-1 border-b border-border bg-muted px-1 py-0.5">
        <ToolButton icon="SaveIcon" title={tr("NewPassword_Save")} disabled={!ready} onClick={save} />
        <ToolButton icon="PrinterIcon" title={tr("Common_Print")} disabled={!ready} onClick={() => frame.current?.contentWindow?.print()} />
        <ToolButton icon="WriteCommentIcon" title={tr("Reports_AddOrEditComment")} disabled={!ready} onClick={() => setPrompt(true)} />
      </div>
      <div className="relative min-h-0 flex-1">
        {ready && url && <iframe ref={frame} title={tr("Reports_Report")} src={url} className="h-full w-full border-0" />}
        {state === "loading" && <div className="absolute inset-0 flex items-center justify-center text-foreground">{tr("Reports_GeneratingReport")}</div>}
        {state === "error" && <div className="absolute inset-0 flex items-center justify-center text-foreground">{tr("Reports_FailedToGenerateReport")}</div>}
      </div>
      <PromptDialog open={prompt} header={tr("Common_Comment2")} label={tr("Common_Comment")} initialValue={comment} onOk={(t) => void applyComment(t)} onCancel={() => setPrompt(false)} />
      <AlertDialog message={alert} onClose={() => setAlert(null)} />
    </div>
  );
}

function ToolButton({ icon, title, disabled, onClick }: { icon: string; title: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button title={title} disabled={disabled} onClick={onClick} className="m-0.5 flex h-6 w-6 items-center justify-center rounded-sm hover:bg-accent disabled:opacity-40">
      <VectorIcon name={icon} size={18} />
    </button>
  );
}
