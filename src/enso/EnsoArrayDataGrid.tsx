import { useMemo } from "react";
import { DataGrid, type DataGridColumn } from "@ds/components/data-grid";
import { configName, useEnsoViewType, useScopedWell } from "./context";
import { useControlConfigs, useRetargetedTags, useTagDescriptions, useTagValues } from "./hooks";
import { formatNumber } from "./dotnetFormat";
import { configTags } from "./useEnsoControl";
import { splitTags } from "./tagHelper";

type Row = { i: number; cells: Record<string, number | "-"> };

/** EnsoArrayDataGrid.LoadData: one row per base-array element; a tag array shorter than the base shows "-". */
export function arrayGridRows(base: unknown, columns: { tag: string; value: unknown }[]): Row[] {
  if (!Array.isArray(base)) return [];
  return base.map((b, i) => {
    const cells: Record<string, number | "-"> = { __base: Number(b) };
    for (const c of columns) {
      const arr = Array.isArray(c.value) ? c.value : [];
      cells[c.tag] = i < arr.length ? Number(arr[i]) : "-";
    }
    return { i, cells };
  });
}

/**
 * Enso.BaseControls.Widgets.EnsoArrayDataGrid: the configured base column array and tag arrays as a read-only
 * grid ("0.00", headed by each point's DisplayKey, no sorting), live, on the scoped well.
 */
export function EnsoArrayDataGrid({ name, className }: { name: string; className?: string }) {
  const viewType = useEnsoViewType();
  const fullName = configName(viewType, name);
  const { data } = useControlConfigs([fullName]);
  const config = data[fullName] ?? null;
  const configured = useMemo(() => configTags(config), [config]);
  const baseConfigured = ((config?.baseColumnTags as { tagName?: string }[] | undefined) ?? [])[0]?.tagName ?? null;

  const well = useScopedWell();
  const all = useMemo(() => [...(baseConfigured ? [baseConfigured] : []), ...configured], [baseConfigured, configured]);
  const { map } = useRetargetedTags(well, all);
  const resolve = (t: string | null) => (t ? (well ? splitTags(map[t] ?? "")[0] ?? null : t) : null);
  const base = resolve(baseConfigured);
  const tags = configured.map((t) => resolve(t)).filter((t): t is string => !!t);

  const values = useTagValues([base, ...tags]);
  const { data: desc } = useTagDescriptions([base, ...tags]);
  const rows = arrayGridRows(base ? values[base]?.v : null, tags.map((t) => ({ tag: t, value: values[t]?.v })));
  const header = (t: string) => desc[t]?.displayKey?.trim() || t;
  const fmt = (v: unknown) => (v === "-" ? "-" : formatNumber(Number(v), "0.00") ?? "");

  const columns: DataGridColumn<Row>[] = [
    ...(base ? [{ key: "__base", header: header(base), sortable: false, value: (r: Row) => r.cells.__base, format: fmt }] : []),
    ...tags.map((t) => ({ key: t, header: header(t), sortable: false, value: (r: Row) => r.cells[t], format: fmt })),
  ];
  return (
    <div className={className} data-enso-arraydatagrid={name}>
      <DataGrid rows={rows} columns={columns} rowKey={(r) => String(r.i)} className="h-full" />
    </div>
  );
}
