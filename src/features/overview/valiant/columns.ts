import type { Mapping } from "@/enso/types";

export type MappedColumn = {
  /** ColumnInfo.ColumnKey: the point part of the tag (tag.Split('.')[1]), or the mapping's key. */
  key: string;
  /** ColumnInfo.ColumnTag: the template tag, retargeted to each row's asset. */
  tag: string;
  /** ColumnInfo.ColumnVariableName (only for mapped variables such as "Alarm"). */
  variable?: string;
};

/**
 * The "tag;header,tag;header" lists of the Operator Columns / Additional Columns mappings
 * (OperatorsView.GetMappings, WellsSummaryViewModel.GetMappings). The header part is ignored: the column
 * is headed by the point's description.
 */
export function parseTagList(defaultValue: string | null | undefined): MappedColumn[] {
  const list: MappedColumn[] = [];
  if (!defaultValue?.trim()) return list;
  for (const entry of defaultValue.split(",")) {
    const tag = entry.split(";")[0];
    if (!tag?.trim()) continue;
    const key = tag.split(".")[1] ?? tag;
    if (list.some((c) => c.key === key)) continue; // Dictionary.Add would refuse a duplicate key
    list.push({ key, tag });
  }
  return list;
}

/** WellsSummaryViewModel.GetMappings: the Alarm mapping and the Additional Columns, in mapping order. */
export function wellsSummaryColumns(mappings: Mapping[] | undefined, alarmVariable: string, additionalVariable: string): MappedColumn[] {
  const list: MappedColumn[] = [];
  for (const m of mappings ?? []) {
    if (m.variableName === alarmVariable) {
      if (!m.tagName?.trim()) continue;
      const key = m.defaultValue?.trim() ? m.defaultValue : m.tagName;
      if (!list.some((c) => c.key === key)) list.push({ key, tag: m.tagName, variable: m.variableName });
    } else if (m.variableName === additionalVariable) {
      for (const c of parseTagList(m.defaultValue)) if (!list.some((x) => x.key === c.key)) list.push(c);
    }
  }
  return list;
}
