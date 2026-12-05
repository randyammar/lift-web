import { tokenColor } from "@ds/theme/tokens";
import { downloadText } from "@/features/alarms/alarmsApi";
import { formatDate } from "@/enso/dotnetFormat";
import { DataGrid, type DataGridColumn } from "@ds/components/data-grid";
import { ExportButton } from "@/components/enso/ExportButton";
import { selfCheckCsv, type SelfCheckErrorItem } from "./selfCheck";
import { useTranslation } from "react-i18next";

/**
 * Enso.Sole.Lift.ESP.Optimization.UI.SelfCheckErrorsView ("{well} | Optimization Self-Check Errors"): the
 * summary with its pass / fail dot, Export (CSV) and the errors grid.
 */
export function SelfCheckErrorsView({ well, rows, summary, passed }: { well: string; rows: SelfCheckErrorItem[]; summary: string; passed: boolean }) {
  const { t } = useTranslation();
  const columns: DataGridColumn<SelfCheckErrorItem>[] = [
    { key: "group", header: t("EspOptimization_CheckGroup"), align: "left", filterable: false, value: (r) => r.checkGroup },
    { key: "contributor", header: t("EspOptimization_Contributor"), align: "left", filterable: false, value: (r) => r.contributor },
    { key: "description", header: t("EspOptimization_ErrorDescription"), align: "left", filterable: false, value: (r) => r.description },
    { key: "code", header: t("EspOptimization_Code"), align: "left", filterable: false, value: (r) => r.code },
    { key: "value", header: t("EspOptimization_Value"), align: "left", filterable: false, value: (r) => r.value },
  ];
  const exportCsv = () => {
    if (!rows.length) return;
    downloadText(`${well}_OptimizationSelfCheckErrors_${formatDate(new Date(), "yyyyMMdd_HHmmss")}.csv`, selfCheckCsv(rows));
  };
  return (
    <div className="m-2.5 flex h-[calc(100%-20px)] flex-col bg-muted text-foreground" data-testid="self-check-errors">
      <div className="mb-1.5 flex items-start">
        <span className="mb-2 flex flex-1 items-start">
          <span className="mr-1.5 mt-[3px] inline-block h-2.5 w-2.5 rounded-full" style={{ background: passed ? tokenColor("success") : tokenColor("danger") }} />
          {summary}
        </span>
        <ExportButton icon="CsvFileIcon" title={t("EspOptimization_ExportDataToCSVFile")} onClick={exportCsv} />
      </div>
      <div className="mb-2 h-px bg-border" />
      <DataGrid search rows={rows} columns={columns} rowKey={(r) => `${r.code}|${r.description}`} className="mt-0.5 min-h-0 flex-1" />
    </div>
  );
}
