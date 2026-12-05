import type { ViewProps } from "@/shell/viewRegistry";
import { StatusMessageView } from "../overview/prediction/StatusMessageView";
import { useTranslation } from "react-i18next";

/** Module view 2 (StatusMessageView) for the well in the payload; WPF reads it from DataCenter["…ReportArguments"]. */
export default function StatusMessagesView({ payload }: ViewProps) {
  const { t } = useTranslation();
  return payload.Well ? <StatusMessageView well={payload.Well} kind="monitoring" /> : <div className="p-2">{t("EspMonitoring_NoCalculationStatusMessage")}</div>;
}
