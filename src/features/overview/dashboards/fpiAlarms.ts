export type FpiWell = { wellName: string; alarmTimeStamp?: string };
export type FpiLevel = { counts: number[]; wells: FpiWell[][] };

/** DashboardViewModelV2.UpdateSelectedFieldFpiAlarmsOverTimeData: the 30-string "FPI Alarm Count By …" array. */
export function parseFpiAlarmsByMonth(value: unknown): { months: number[]; levels: FpiLevel[] } | null {
  if (!Array.isArray(value) || value.length < 30) return null;
  const s = value.map((x) => String(x ?? ""));
  const months = s.slice(0, 6).map((m) => parseInt(m, 10) || 0);
  const levels: FpiLevel[] = [];
  for (let level = 0; level < 4; level++) {
    const counts: number[] = [];
    const wells: FpiWell[][] = [];
    for (let j = 0; j < 6; j++) {
      const pieces = s[6 + level * 6 + j].split(";");
      const count = parseInt(pieces[0], 10) || 0;
      counts.push(count);
      const list: FpiWell[] = [];
      for (let k = 1; k <= count; k++) list.push({ wellName: pieces[k] ?? "" });
      for (let l = 0; l < list.length; l++) list[l].alarmTimeStamp = pieces[count + 1 + l];
      wells.push(list);
    }
    levels.push({ counts, wells });
  }
  return { months, levels };
}
