import { useMemo } from "react";
import { useMappings, useTagDescriptions, useTagValues } from "@/enso/hooks";
import { replaceDeviceNameInTag } from "@/enso/tagHelper";
import { formatNumber } from "@/enso/dotnetFormat";
import { DataGrid, type DataGridColumn } from "@ds/components/data-grid";
import { useColumnChooser } from "@ds/components/column-chooser";
import { LaunchButton } from "@/components/enso/LaunchButton";
import { useShellNavigation } from "@/shell/navigation";
import type { Asset } from "@/enso/types";
import { AssetTypes, useAssetsByType } from "../../common/assets";
import { OVERVIEW_VARS, OVERVIEW_VARS_GUID } from "../overviewVariables";
import { parseTagList } from "./columns";
import { useTranslation } from "react-i18next";

type Row = { asset: Asset; tags: Record<string, string> };

/**
 * Enso.Sole.Lift.Overview.UI.ValiantDashboard.OperatorsView ("Operators Summary"): every OPERATOR asset the
 * user can see, with the "Operator Columns" mapping's tags retargeted to each operator (N0, headed by the
 * point's description and unit). The details button or selecting a row opens that operator's Wells Summary.
 */
export default function OperatorsView() {
  const { t } = useTranslation();
  const { data: mappings } = useMappings(OVERVIEW_VARS_GUID);
  const { data: operators } = useAssetsByType(AssetTypes.OPERATOR); // OverlayViewModel.LoadOperators
  const nav = useShellNavigation();

  const columns = useMemo(() => parseTagList(mappings?.find((m) => m.variableName === OVERVIEW_VARS.OperatorColumns)?.defaultValue), [mappings]);
  const rows: Row[] = useMemo(
    () =>
      (operators ?? []).map((o) => ({
        asset: o,
        tags: Object.fromEntries(columns.map((c) => [c.key, replaceDeviceNameInTag(c.tag, o.name)])),
      })),
    [operators, columns],
  );
  const values = useTagValues(rows.flatMap((r) => Object.values(r.tags)));
  // GenerateColumns runs after LoadOperators, so each header is the description of the last operator's point.
  const last = rows[rows.length - 1];
  const { data: descriptions } = useTagDescriptions(last ? Object.values(last.tags) : []);

  const openWells = (r: Row) => nav.openView("overview-valiant-wells", { Operator: r.asset.name });

  const gridColumns: DataGridColumn<Row>[] = [
    {
      key: "details",
      header: t("Overview_OperatorDetails"),
      sortable: false,
      filterable: false,
      value: () => "",
      render: (r) => (
        <div className="flex justify-center">
          <LaunchButton title={t("Overview_ViewOperatorWells")} icon="summary.png" className="ml-0.5 mr-2.5" onClick={() => openWells(r)} />
        </div>
      ),
    },
    {
      key: "OperatorName",
      header: t("Overview_OperatorName"),
      value: (r) => r.asset.name,
    },
    ...columns.map<DataGridColumn<Row>>((c) => {
      const d = last ? descriptions[last.tags[c.key]] : null;
      return {
        key: c.key,
        header: d?.description ?? "",
        subHeader: d?.unit?.trim() ? `(${d.unit})` : undefined,
        value: (r) => {
          const v = values[r.tags[c.key]]?.v;
          return typeof v === "number" ? v : 0;
        },
        format: (v) => formatNumber(Number(v) || 0, "N0") ?? "",
      };
    }),
  ];
  const chooser = useColumnChooser(gridColumns, { inline: true });

  return (
    <div className="relative h-full pt-2.5" data-testid="valiant-operators">
      <DataGrid search toolbarEnd={chooser.chooser}
        rows={rows}
        columns={chooser.columns}
        rowKey={(r) => r.asset.name}
        selectable
        // gridView_SelectionChanged: selecting an operator opens its wells, then the selection is cleared.
        onSelectionChange={(sel) => sel.length === 1 && openWells(sel[0])}
        className="h-full border-0"
        testId="valiant-operators-grid"
      />
    </div>
  );
}
