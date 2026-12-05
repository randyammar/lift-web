import { tokenColor, useTokens, type TokenName } from "@ds/theme/tokens";
import { useMemo, useState } from "react";
import { EChart as ReactECharts } from "@ds/charts/EChart";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiGet, apiPost, apiSend } from "@/lib/api";
import { ErrorOverlayScreen } from "@/components/enso/ErrorOverlayScreen";
import { AlertDialog } from "@ds/components/dialogs";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@ds/components/dialog";
import { Button } from "@ds/components/button";
import { useSelectedAssets } from "@/shell/selection";
import {
  ADD_TITLE,
  GAS_ICON,
  GAS_LIQUID_RATIO_UNIT,
  GAS_VOLUME_UNIT,
  LIQUID_VOLUME_RATE_UNIT,
  OIL_ICON,
  WATER_ICON,
  WELL_ICON,
  chartData,
  deleteQuestion,
  editTitle,
  formatTestDate,
  newTestDates,
  niceReadableTime,
  parseDraft,
  toLocalInput,
  type Draft,
  type WellTest,
  type WellTestsResponse,
} from "./model";
import { useTranslation } from "react-i18next";

const INPUT = "ds-input h-7";
const SHADOW = "shadow-sm";

/** One of the Path icons beside a rate, stretched uniformly into 14 x 14. */
function Icon({ icon, size = 14 }: { icon: { path: string; box: readonly number[]; token: TokenName }; size?: number }) {
  return (
    <svg width={size} height={size} viewBox={`0 0 ${icon.box[0]} ${icon.box[1]}`} className="mr-[3px] mt-px shrink-0" aria-hidden>
      <path d={icon.path} fill={tokenColor(icon.token)} fillRule="evenodd" />
    </svg>
  );
}

const Label = ({ children }: { children: string }) => <span className="text-muted-foreground">{children}</span>;

/** A selectable read-only value (NormalSelectableText). */
const Value = ({ children, className, style }: { children: React.ReactNode; className?: string; style?: React.CSSProperties }) => (
  <span className={`select-text pl-1 ${className ?? ""}`} style={style}>
    {children}
  </span>
);

/** The chart surface: oil and water on the left axis, gas on the right, panned and zoomed with the mouse. */
function RatesChart({ tests }: { tests: WellTest[] }) {
  const data = useMemo(() => chartData(tests), [tests]);
  const { resolve, version } = useTokens();
  const option = useMemo(() => {
    const series = (name: string, color: string, icon: { path: string }, points: [number, number][], yAxisIndex: number) => ({
      name,
      type: "line",
      yAxisIndex,
      data: points,
      lineStyle: { color, width: 2 },
      itemStyle: { color },
      symbol: `path://${icon.path}`,
      symbolSize: 14,
    });
    return {
      animation: false,
      legend: { bottom: 4, left: "center", orient: "horizontal" },
      tooltip: { trigger: "axis" },
      grid: { left: 70, right: 70, top: 30, bottom: 45 },
      dataZoom: [{ type: "inside", xAxisIndex: 0 }],
      xAxis: {
        type: "time",
        min: data.range?.min,
        max: data.range?.max,
        position: "top",
        axisLabel: { hideOverlap: true, formatter: (v: number) => formatTestDate(new Date(v).toISOString()).split(",")[0] },
        splitLine: { show: true },
      },
      yAxis: [
        {
          type: "value",
          name: "Oil & Water Rate",
          nameLocation: "middle",
          nameGap: 55,
          min: 0,
          axisLabel: { formatter: (v: number) => `${v} ${LIQUID_VOLUME_RATE_UNIT}` },
        },
        {
          type: "value",
          name: "Gas Rate",
          nameLocation: "middle",
          nameGap: 55,
          min: 0,
          position: "right",
          axisLabel: { color: resolve(GAS_ICON.token), formatter: (v: number) => `${v} ${GAS_VOLUME_UNIT}` },
          splitLine: { show: false },
        },
      ],
      series: [
        series("Oil Rate", resolve(OIL_ICON.token), OIL_ICON, data.oil, 0),
        series("Water Rate", resolve(WATER_ICON.token), WATER_ICON, data.water, 0),
        series("Gas Rate", resolve(GAS_ICON.token), GAS_ICON, data.gas, 1),
      ],
    };
  }, [data, version]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={`bg-card ${SHADOW}`} data-testid="well-test-chart">
      <ReactECharts option={option} style={{ height: 275 }} notMerge />
    </div>
  );
}

/** One result in the log: the WPF grid's cells, placed by (row, column) so the alignment matches. */
function ResultCard({ t, enabled, canEdit, onEdit, onDelete }: { t: WellTest; enabled: boolean; canEdit: boolean; onEdit: () => void; onDelete: () => void }) {
  const { t: tr } = useTranslation();
  const at = (row: number, column: number, extra = "") => ({ style: { gridRow: row + 2, gridColumn: column + 1 }, className: `items-center ${extra}` });
  const slash = (hidden = false) => <b className={`mx-0.5 ${hidden ? "invisible" : ""}`}>/</b>;
  return (
    <div className={`col-span-full mx-2.5 mb-[5px] mt-2.5 grid bg-card p-2.5 ${SHADOW}`} style={{ gridTemplateColumns: "subgrid" }} data-testid="well-test-card">
      <div className="col-span-full flex min-h-[18px] items-start justify-between" style={{ gridRow: 1 }}>
        <div>
          {t.isLatest && (
            <div className="my-2.5 inline-block -rotate-[5deg] border-2 border-info p-px">
              <div className="border border-info px-[15px] py-[5px] font-semibold text-info">{tr("WellTest_LATESTTESTRESULT")}</div>
            </div>
          )}
        </div>
        {canEdit && (
          <div className="flex items-start">
            <button type="button" title={tr("WellTest_EditTestResult")} aria-label={tr("WellTest_EditTestResult")} disabled={!enabled} className="mr-2.5 disabled:opacity-40" onClick={onEdit}>
              <img src="/lift/welltest/edit.png" alt="" width={18} height={18} />
            </button>
            <button type="button" title={tr("WellTest_DeleteTestReslut")} aria-label={tr("WellTest_DeleteTestResult")} disabled={!enabled} className="disabled:opacity-40" onClick={onDelete}>
              <img src="/lift/welltest/remove.png" alt="" width={18} height={18} />
            </button>
          </div>
        )}
      </div>
      <>
        <span {...at(0, 0)}><Label>{tr("WellTest_WellTestID")}</Label></span>
        <Value {...at(0, 1, "mr-[25px]")}>{t.id}</Value>
        <span {...at(0, 2, "flex items-start")}>
          <Icon icon={WELL_ICON} size={16} />
          <Label>{tr("WellTest_WellName")}</Label>
        </span>
        <Value {...at(0, 3, "mr-[25px]")}>{t.wellName}</Value>

        <span {...at(1, 0)}><Label>{tr("WellTest_TestStartTime")}</Label></span>
        <span {...at(1, 1, "mr-[25px] flex gap-[3px]")}>
          <Value>{formatTestDate(t.testStartDate)}</Value>
          <Value>({niceReadableTime(t.testStartDate)})</Value>
        </span>
        <span {...at(2, 0)}><Label>{tr("WellTest_TestEndTime")}</Label></span>
        <span {...at(2, 1, "mr-[25px] flex gap-[3px]")}>
          <Value>{formatTestDate(t.testEndDate)}</Value>
          <Value>({niceReadableTime(t.testEndDate)})</Value>
        </span>
        <span {...at(3, 0)}><Label>{tr("WellTest_ValidatedBy")}</Label></span>
        <Value {...at(3, 1, "mr-[25px]")}>{t.validatedBy}</Value>

        <span {...at(1, 2, "flex items-start")}>
          <Icon icon={OIL_ICON} />
          <Label>{tr("WellTest_OilRate")}</Label>
        </span>
        <Value {...at(1, 3, "mr-2.5")}>{t.oilRate}</Value>
        <span {...at(1, 4, "mr-[25px]")}><Label>{LIQUID_VOLUME_RATE_UNIT}</Label></span>
        <span {...at(2, 2, "flex items-start")}>
          <Icon icon={WATER_ICON} />
          <Label>{tr("WellTest_WaterRate")}</Label>
        </span>
        <Value {...at(2, 3, "mr-2.5")}>{t.waterRate}</Value>
        <span {...at(2, 4, "mr-[25px]")}><Label>{LIQUID_VOLUME_RATE_UNIT}</Label></span>
        <span {...at(3, 2, "flex items-start")}>
          <Icon icon={GAS_ICON} />
          <Label>{tr("WellTest_GasRate")}</Label>
        </span>
        <Value {...at(3, 3, "mr-2.5")}>{t.gasRate}</Value>
        <span {...at(3, 4, "mr-[25px]")}><Label>{GAS_VOLUME_UNIT}</Label></span>

        <span {...at(1, 5, "flex items-start")}>
          <Icon icon={OIL_ICON} />
          {slash(true)}
          <Icon icon={WATER_ICON} />
          <Label>{tr("WellTest_TotalLiquidRate")}</Label>
        </span>
        <Value {...at(1, 6, "mr-2.5")}>{t.totalLiquidRate}</Value>
        <span {...at(1, 7, "mr-[25px]")}><Label>{LIQUID_VOLUME_RATE_UNIT}</Label></span>
        <span {...at(2, 5, "flex items-start")}>
          <Icon icon={WATER_ICON} />
          {slash()}
          <Icon icon={OIL_ICON} />
          <Label>{tr("WellTest_WaterOilRatio")}</Label>
        </span>
        <Value {...at(2, 6, "mr-2.5")}>{t.waterRatioText}</Value>
        <span {...at(3, 5, "flex items-start")}>
          <Icon icon={GAS_ICON} />
          {slash()}
          <Icon icon={OIL_ICON} />
          <Label>{tr("WellTest_GasOilRatio")}</Label>
        </span>
        <Value {...at(3, 6, "mr-2.5")}>{t.gasOilRatioText}</Value>
        <span {...at(3, 7, "mr-[25px]")}><Label>{GAS_LIQUID_RATIO_UNIT}</Label></span>

        <span {...at(2, 8, "flex items-start")}>
          <Icon icon={WATER_ICON} />
          {slash()}
          <Icon icon={OIL_ICON} />
          <Icon icon={WATER_ICON} />
          <Label>{tr("WellTest_WaterCut")}</Label>
        </span>
        <Value {...at(2, 9, "mr-2.5")}>{t.waterCutText}</Value>
        <span {...at(3, 8, "flex items-start")}>
          <Icon icon={GAS_ICON} />
          {slash()}
          <Icon icon={OIL_ICON} />
          <Icon icon={WATER_ICON} />
          <Label>{tr("WellTest_GasLiquidRatio")}</Label>
        </span>
        <Value {...at(3, 9, "mr-2.5")}>{t.gasLiquidRatioText}</Value>
        <span {...at(3, 10)}><Label>{GAS_LIQUID_RATIO_UNIT}</Label></span>
      </>
    </div>
  );
}

/**
 * Enso.WellTest.UI.WellTestsMainView ("Well Tests"): the selected well's latest 500 test results as a chart and a
 * log, with an editor for adding and changing a result.
 */
export default function WellTestView() {
  const { t: tr } = useTranslation();
  const qc = useQueryClient();
  const selected = useSelectedAssets();
  const well = selected[0] ?? "";
  const { data, isFetching } = useQuery<WellTestsResponse>({
    queryKey: ["well-tests", well],
    queryFn: () => apiGet(`/api/well-tests/${encodeURIComponent(well)}`),
    enabled: !!well,
  });
  // A failed load leaves the log empty (the view model clears it).
  const tests = data?.tests ?? [];
  const canEdit = !!data; // WPF: no role or read-only check on this view

  const [draft, setDraft] = useState<Draft | null>(null);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [alert, setAlert] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<WellTest | null>(null);
  const editing = draft !== null;

  const openAdd = () => {
    const { start, end } = newTestDates();
    setTitle(ADD_TITLE);
    setDraft({ id: null, start: toLocalInput(start), end: toLocalInput(end), validatedBy: "", oilRate: "0", waterRate: "0", gasRate: "0" });
  };
  const openEdit = (t: WellTest) => {
    setTitle(editTitle(t.id));
    setDraft({ id: t.id, start: toLocalInput(new Date(t.testStartDate)), end: toLocalInput(new Date(t.testEndDate)), validatedBy: t.validatedBy ?? "", oilRate: String(t.oilRate), waterRate: String(t.waterRate), gasRate: String(t.gasRate) });
  };

  const refresh = () => qc.invalidateQueries({ queryKey: ["well-tests", well] });

  /** SaveWellTestCommandExecute. */
  const save = async () => {
    if (!draft) return;
    const parsed = parseDraft(draft);
    if ("error" in parsed) return setAlert(parsed.error);
    setBusy(true);
    try {
      await apiPost("/api/well-tests", { well, ...parsed.value });
      setDraft(null);
    } catch (e) {
      setAlert(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
      await refresh();
    }
  };

  /** DeleteWellTestCommandExecute after RadWindow.Confirm. */
  const confirmDelete = async () => {
    const t = toDelete;
    if (!t) return;
    setBusy(true);
    try {
      await apiSend("DELETE", `/api/well-tests/${encodeURIComponent(well)}/${t.id}`);
    } catch (e) {
      setAlert(e instanceof Error ? e.message : String(e));
    } finally {
      setToDelete(null);
      setBusy(false);
      await refresh();
    }
  };

  const set = (patch: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...patch } : d));

  return (
    <div className="relative h-full min-h-[420px] overflow-auto bg-muted px-[15px] pb-[15px] pt-[25px] text-foreground" data-testid="well-tests-view">
      <div className="mb-2.5 flex items-end border-b border-border py-[5px]">
        <span className="mr-[5px] font-semibold">{tr("WellTest_WELLTESTRESULTSLOG")}</span>
        <span>({well})</span>
        <button type="button" disabled={editing || !canEdit} className="ml-auto flex cursor-pointer items-center text-info disabled:cursor-default disabled:opacity-40" onClick={openAdd}>
          <img src="/lift/welltest/add.png" alt="" width={18} height={18} className="mr-[5px]" />
          {tr("WellTest_AddTestResult")}
        </button>
      </div>

      {editing && draft && (
        <div className={`mb-[15px] bg-card ${SHADOW}`} data-testid="well-test-editor">
          <div className="mx-2.5 border-b border-border py-2.5 font-semibold">{title}</div>
          <div className="grid grid-cols-2">
            <fieldset className="m-2.5 ml-2.5 mr-0 border border-border p-[5px]">
              <legend className="border border-border bg-muted px-2.5 py-[5px]">{tr("WellTest_WellTestInformation")}</legend>
              <div className="grid grid-cols-[auto_1fr] items-center gap-x-2.5 gap-y-2.5 py-[5px]">
                <label htmlFor="wt-start">{tr("WellTest_TestStartTime")}</label>
                <input id="wt-start" type="datetime-local" className={INPUT} value={draft.start} onChange={(e) => set({ start: e.target.value })} />
                <label htmlFor="wt-end">{tr("WellTest_TestEndTime")}</label>
                <input id="wt-end" type="datetime-local" className={INPUT} min={draft.start} value={draft.end} onChange={(e) => set({ end: e.target.value })} />
                <label htmlFor="wt-validated">{tr("WellTest_ValidatedBy")}</label>
                <input id="wt-validated" className={INPUT} value={draft.validatedBy} onFocus={(e) => e.currentTarget.select()} onChange={(e) => set({ validatedBy: e.target.value })} />
              </div>
            </fieldset>
            <fieldset className="m-2.5 border border-border p-[5px]">
              <legend className="border border-border bg-muted px-2.5 py-[5px]">{tr("WellTest_WellTestResult")}</legend>
              <div className="grid grid-cols-[auto_1fr_auto] items-center gap-x-2.5 gap-y-2.5 py-[5px]">
                <span className="flex items-start">
                  <Icon icon={OIL_ICON} />
                  <label htmlFor="wt-oil">{tr("WellTest_OilRate")}</label>
                </span>
                <input id="wt-oil" inputMode="decimal" className={`${INPUT} text-right`} value={draft.oilRate} onFocus={(e) => e.currentTarget.select()} onChange={(e) => set({ oilRate: e.target.value })} />
                <Label>{LIQUID_VOLUME_RATE_UNIT}</Label>
                <span className="flex items-start">
                  <Icon icon={WATER_ICON} />
                  <label htmlFor="wt-water">{tr("WellTest_WaterRate")}</label>
                </span>
                <input id="wt-water" inputMode="decimal" className={`${INPUT} text-right`} value={draft.waterRate} onFocus={(e) => e.currentTarget.select()} onChange={(e) => set({ waterRate: e.target.value })} />
                <Label>{LIQUID_VOLUME_RATE_UNIT}</Label>
                <span className="flex items-start">
                  <Icon icon={GAS_ICON} />
                  <label htmlFor="wt-gas">{tr("WellTest_GasRate")}</label>
                </span>
                <input id="wt-gas" inputMode="decimal" className={`${INPUT} text-right`} value={draft.gasRate} onFocus={(e) => e.currentTarget.select()} onChange={(e) => set({ gasRate: e.target.value })} />
                <Label>{GAS_VOLUME_UNIT}</Label>
              </div>
            </fieldset>
          </div>
          <div className="flex justify-end px-2.5 pb-2.5">
            <button type="button" title={tr("WellTest_CancelAddEditWellTestResult")} className="mr-2.5 flex min-w-[80px] items-center justify-center border border-border bg-muted px-2.5 py-[5px]" onClick={() => setDraft(null)}>
              <img src="/lift/welltest/cancel.png" alt="" width={18} height={18} className="mr-[5px]" />
              {tr("Cancel")}
            </button>
            <button
              type="button"
              title={tr("WellTest_SaveWellTestResult")}
              disabled={busy || !draft.validatedBy}
              className="flex min-w-[80px] items-center justify-center border border-border bg-muted px-2.5 py-[5px] disabled:opacity-40"
              onClick={save}
            >
              <img src="/lift/welltest/save.png" alt="" width={18} height={18} className="mr-[5px]" />
              {tr("NewPassword_Save")}
            </button>
          </div>
        </div>
      )}

      {!editing && <RatesChart tests={tests} />}

      <div
        className={`mt-2.5 grid grid-cols-[auto_auto_auto_auto_auto_auto_auto_auto_auto_auto_1fr] border border-border bg-muted ${editing ? "pointer-events-none opacity-60" : ""}`}
        data-testid="well-test-log"
      >
        {tests.map((t) => (
          <ResultCard key={t.id} t={t} enabled={!editing} canEdit={canEdit} onEdit={() => openEdit(t)} onDelete={() => setToDelete(t)} />
        ))}
        {tests.length === 0 && <div className="col-span-full p-2.5 text-muted-foreground">{isFetching ? "Loading..." : "No well test results."}</div>}
      </div>

      {(busy || (isFetching && !data)) && <div className="absolute inset-0 z-30 flex items-center justify-center bg-card/60">{tr("Loading")}</div>}
      {!well && <ErrorOverlayScreen message="No well selected." />}

      <Dialog open={!!toDelete} onOpenChange={(o) => !o && !busy && setToDelete(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="sr-only">{tr("WellTest_DeleteWellTest")}</DialogTitle>
            <DialogDescription className="text-foreground">{toDelete ? deleteQuestion(toDelete) : ""}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setToDelete(null)} disabled={busy}>
              {tr("Cancel")}
            </Button>
            <Button onClick={confirmDelete} disabled={busy}>
              {tr("Common_OK")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <AlertDialog message={alert} onClose={() => setAlert(null)} />
    </div>
  );
}
