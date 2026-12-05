import { tokenColor } from "@ds/theme/tokens";
import { useQuery } from "@tanstack/react-query";
import { apiPost, downloadAuthedPost } from "@/lib/api";
import { downloadText } from "@/features/alarms/alarmsApi";
import { useTranslation } from "react-i18next";

type StatusValue = { name: string; value: string; isValid: boolean };
type StatusResult = {
  found: boolean;
  title?: string | null;
  inputValues?: StatusValue[];
  outputValues?: StatusValue[];
  otherMessages?: string[];
};

export type StatusMessageKind = "monitoring" | "optimization";
export const STATUS_POINT: Record<StatusMessageKind, string> = {
  monitoring: "MonitoringCalculationStatusMessage",
  optimization: "OptimizationCalculationStatusMessage",
};
export const statusWindowTitle = (well: string, kind: StatusMessageKind) =>
  `${well} | ${kind === "monitoring" ? "Monitoring" : "Optimization"} Calculation Status Messages`;

const RULE = "=============================================================";

/** DrawLabels' text copy (Export): title, then the sections between "=====" rules. */
export function statusText(r: StatusResult): string {
  const lines = [r.title ?? "", `${RULE}Input Values${RULE}`];
  for (const v of r.inputValues ?? []) lines.push(`${v.name}: ${v.value}`);
  lines.push(`${RULE}Output Values${RULE}`);
  for (const v of r.outputValues ?? []) lines.push(`${v.name}: ${v.value}`);
  lines.push(`${RULE}Other Messages${RULE}`);
  for (const m of r.otherMessages ?? []) lines.push(m);
  return lines.join("\r\n") + "\r\n";
}

/**
 * Enso.Sole.Lift.Overview.UI.Prediction.StatusMessageView: the well's calculation status (title, input and
 * output values — invalid ones on red — and other messages, which WPF adds to the Input Values box), Export
 * (text file) and Export All (every well's messages; a zip here, a folder on the desktop).
 */
export function StatusMessageView({ well, kind }: { well: string; kind: StatusMessageKind }) {
  const { t } = useTranslation();
  const dataPoint = STATUS_POINT[kind];
  const { data, isLoading } = useQuery<StatusResult>({
    queryKey: ["status-messages", well, dataPoint],
    queryFn: () =>
      apiPost("/api/status-messages", {
        well,
        dataPoint,
        kind,
      }) as Promise<StatusResult>,
    staleTime: 0,
  });

  const row = (v: StatusValue, i: number) => (
    <div key={i} className="m-[7px] grid grid-cols-[300px_1fr]">
      <span className="font-bold">{v.name}: </span>
      <span className="whitespace-pre-wrap break-words" style={{ background: v.isValid ? undefined : tokenColor("danger") }}>
        {v.value}
      </span>
    </div>
  );

  return (
    <div className="relative h-full overflow-auto bg-muted text-foreground" data-testid="status-messages">
      {data?.found ? (
        <div className="mx-[15px]">
          <div className="grid grid-cols-[auto_1fr] items-center">
            <span className="whitespace-pre-wrap font-bold">{data.title}</span>
            <div className="flex justify-end">
              <button
                className="m-[5px] border border-border bg-muted p-[5px] hover:bg-accent"
                title={t("Overview_ExportAsTextFile")}
                onClick={() => downloadText(`${well}.txt`, statusText(data), "text/plain")}
              >
                <span className="mx-2.5 text-foreground">{t("Common_Export")}</span>
              </button>
              <button
                className="m-[5px] border border-border bg-muted p-[5px] hover:bg-accent"
                title={t("Overview_ExportAllWellsMesages")}
                onClick={() => void downloadAuthedPost("/api/status-messages/export-all", { dataPoint, kind }, "Wells Messages.zip").catch(() => {})}
              >
                <span className="mx-2.5 text-foreground">{t("Overview_ExportAll")}</span>
              </button>
            </div>
          </div>
          <fieldset className="m-[5px] border border-border px-1">
            <legend className="px-1">{t("Overview_InputValues")}</legend>
            {(data.inputValues ?? []).map(row)}
            {(data.otherMessages ?? []).map((m, i) => (
              <div key={`m${i}`} className="whitespace-pre-wrap break-words">
                {m}
              </div>
            ))}
          </fieldset>
          <fieldset className="m-[5px] border border-border px-1">
            <legend className="px-1">{t("Overview_OutputValues")}</legend>
            {(data.outputValues ?? []).map(row)}
          </fieldset>
          <fieldset className="m-[5px] border border-border px-1">
            <legend className="px-1">{t("Overview_OtherMessages")}</legend>
          </fieldset>
        </div>
      ) : (
        <div>{!isLoading && "No calculation status message."}</div>
      )}
      {isLoading && <div className="absolute inset-0 flex items-center justify-center bg-card/60 font-semibold">{t("Loading")}</div>}
    </div>
  );
}
