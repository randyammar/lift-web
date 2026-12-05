import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Pencil, RotateCcw, Save } from "lucide-react";
import { apiGet, apiPost, apiSend } from "@/lib/api";
import { cn } from "@ds/utils/cn";
import { AlertDialog, ConfirmDialog } from "@ds/components/dialogs";
import { DataGrid, type DataGridColumn } from "@ds/components/data-grid";
import { detectorNameTaken, newDetectorDefaults, type DetectorForm, type NewDetector } from "./model";
import { useTranslation } from "react-i18next";

const FIELD = "h-[28px] border border-border bg-card px-[5px] text-foreground";

/**
 * ActivatedBeaconView's "CREATING A NEW DETECTOR" form: type, name, description, severity, message, enabled, the
 * limits the type uses, notification, and the data points to watch (Data Points Available → Added Data Points).
 * Create asks "Create the new detector?", Cancel asks before throwing the form away.
 */
export function NewDetectorForm({ existingNames, onCreated, onCancel }: { existingNames: string[]; onCreated: () => void; onCancel: () => void }) {
  const { t: tr } = useTranslation();
  const { data: form, error } = useQuery<DetectorForm>({ queryKey: ["beacons", "detector-form"], queryFn: () => apiGet("/api/beacons/detector-form") });
  const [detector, setDetector] = useState<NewDetector | null>(null);
  const current = detector ?? (form ? newDetectorDefaults(form) : null);
  const set = (patch: Partial<NewDetector>) => current && setDetector({ ...current, ...patch });
  const [availableSel, setAvailableSel] = useState<string[]>([]);
  const [addedSel, setAddedSel] = useState<string[]>([]);
  const [confirm, setConfirm] = useState<"create" | "cancel" | null>(null);
  const [alert, setAlert] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const type = form?.types.find((t) => t.name === current?.type);
  const available = useMemo(() => (form?.dataPoints ?? []).filter((p) => !current?.dataPoints.includes(p)), [form, current?.dataPoints]);

  if (error) return <div className="p-3 text-danger">{error instanceof Error ? error.message : "Failed to get detectors list"}</div>;
  if (!form || !current) return <div className="p-3 text-foreground">{tr("Loading")}</div>;

  const save = () => {
    if (detectorNameTaken(existingNames, current.name)) {
      setAlert("Detector name already exists!");
      return;
    }
    setConfirm("create");
  };
  const create = async () => {
    setConfirm(null);
    setBusy(true);
    try {
      await apiPost("/api/beacons/detectors", current);
      onCreated();
    } catch (e) {
      setAlert(e instanceof Error ? e.message : "Failed to cteate the new detector");
    } finally {
      setBusy(false);
    }
  };

  const row = (label: string, control: React.ReactNode, visible = true) =>
    visible ? (
      <>
        <span className="justify-self-end text-muted-foreground">{label}</span>
        <span>{control}</span>
      </>
    ) : null;

  return (
    <div className="relative flex h-full min-h-0 flex-col gap-2 overflow-auto p-2.5" data-testid="new-detector-form">
      <div className="font-semibold text-foreground">{tr("ShellTools_CREATINGANEWDETECTOR")}</div>
      <div className="grid grid-cols-[auto_1fr] items-center gap-x-2 gap-y-1">
        {row(
          "Detector Type: ",
          <select aria-label={tr("Common_DetectorType")} className={cn(FIELD, "w-[160px]")} value={current.type} onChange={(e) => set({ type: e.target.value })}>
            {form.types.map((t) => (
              <option key={t.id}>{t.name}</option>
            ))}
          </select>,
        )}
        {row("Detector Name: ", <input aria-label={tr("Common_DetectorName")} className={cn(FIELD, "w-[400px] font-semibold")} value={current.name} onChange={(e) => set({ name: e.target.value })} />)}
        {row("Detector Description: ", <input aria-label={tr("Common_DetectorDescription")} className={cn(FIELD, "w-[180px]")} value={current.description} onChange={(e) => set({ description: e.target.value })} />)}
        {row(
          "Severity: ",
          <select aria-label={tr("Common_Severity")} className={cn(FIELD, "w-[160px]")} value={current.severity} onChange={(e) => set({ severity: Number(e.target.value) })}>
            {form.severities.map((s) => (
              <option key={s.level} value={s.level}>
                {s.name}
              </option>
            ))}
          </select>,
        )}
        {row("Message: ", <input aria-label={tr("Common_Message")} className={cn(FIELD, "w-[180px]")} value={current.message} onChange={(e) => set({ message: e.target.value })} />)}
        {row("Is Enabled: ", <input type="checkbox" className="accent-primary" aria-label={tr("Common_IsEnabled")} checked={current.isEnabled} onChange={(e) => set({ isEnabled: e.target.checked })} />)}
        {row("Upper Limit: ", <input aria-label={tr("ShellTools_UpperLimit")} type="number" className={cn(FIELD, "w-[180px]")} value={current.upperLimit} onChange={(e) => set({ upperLimit: Number(e.target.value) || 0 })} />, type?.upperLimit !== false)}
        {row("Lower Limit: ", <input aria-label={tr("ShellTools_LowerLimit")} type="number" className={cn(FIELD, "w-[180px]")} value={current.lowerLimit} onChange={(e) => set({ lowerLimit: Number(e.target.value) || 0 })} />, type?.lowerLimit !== false)}
        {row(
          "Is Notification Required: ",
          <input type="checkbox" className="accent-primary" aria-label={tr("ShellTools_IsNotificationRequired")} checked={current.isNotificationRequired} onChange={(e) => set({ isNotificationRequired: e.target.checked })} />,
        )}
      </div>
      <div className="grid min-h-[300px] flex-1 grid-cols-[1fr_auto_1fr] gap-2">
        <DataPointsGrid title={tr("ShellTools_AddedDataPoints")} items={current.dataPoints} onSelect={setAddedSel} testId="added-data-points" />
        <MoveButtons
          onAdd={() => {
            set({ dataPoints: [...current.dataPoints, ...availableSel.filter((p) => !current.dataPoints.includes(p))] });
            setAvailableSel([]);
          }}
          onRemove={() => {
            set({ dataPoints: current.dataPoints.filter((p) => !addedSel.includes(p)) });
            setAddedSel([]);
          }}
          canAdd
          canRemove
        />
        <DataPointsGrid title={tr("ShellTools_DataPointsAvailable")} items={available} onSelect={setAvailableSel} testId="available-data-points" resetKey={current.dataPoints.length} />
      </div>
      <div className="flex justify-end gap-2">
        <button className="w-[100px] border border-border bg-muted py-1 disabled:opacity-40" disabled={busy || form.readOnly || !current.name.trim()} onClick={save}>
          {tr("NewPassword_Save")}
        </button>
        <button className="w-[100px] border border-border bg-muted py-1" disabled={busy} onClick={() => setConfirm("cancel")}>
          {tr("Cancel")}
        </button>
      </div>
      <ConfirmDialog open={confirm === "create"} header={tr("ShellTools_CreateTheNewDetector")} content="Create the new detector?" okText="Create" onConfirm={create} onCancel={() => setConfirm(null)} />
      <ConfirmDialog
        open={confirm === "cancel"}
        header={tr("ShellTools_AreYouSureYouWantTo")}
        content="Are you sure you want to cancel creating the new detector?"
        okText="Yes"
        onConfirm={() => {
          setConfirm(null);
          onCancel();
        }}
        onCancel={() => setConfirm(null)}
      />
      <AlertDialog message={alert} onClose={() => setAlert(null)} />
      {busy && <div className="absolute inset-0 flex items-center justify-center bg-card/60">{tr("ShellTools_Creating")}</div>}
    </div>
  );
}

/**
 * DetectorSettingsEditorControl's data point grids (RadGridView + RadGridViewItemsCountSummary): one "Data Point"
 * column, Extended selection, search, sorting, virtualised; the available list's "Is Added" column disables the
 * points already watched.
 */
function DataPointsGrid({
  title,
  items,
  added,
  onSelect,
  testId,
  resetKey,
}: {
  title: string;
  items: string[];
  added?: string[];
  onSelect: (s: string[]) => void;
  testId: string;
  resetKey?: unknown;
}) {
  const { t: tr } = useTranslation();
  type Row = { name: string; isAdded: boolean };
  const rows = useMemo<Row[]>(() => items.map((name) => ({ name, isAdded: !!added?.includes(name) })), [items, added]);
  const columns: DataGridColumn<Row>[] = [
    { key: "Data Point", header: tr("ShellTools_DataPoint"), align: "left", value: (r) => r.name },
    ...(added
      ? [
          {
            key: "Is Added",
            header: tr("ShellTools_IsAdded"),
            width: 80,
            value: (r: Row) => (r.isAdded ? "True" : "False"),
            render: (r: Row) => <input type="checkbox" className="accent-primary" checked={r.isAdded} readOnly tabIndex={-1} aria-label={`${r.name} is added`} />,
          },
        ]
      : []),
  ];
  return (
    <DataGrid
      rows={rows}
      columns={columns}
      rowKey={(r) => r.name}
      selectable
      onSelectionChange={(sel) => onSelect(sel.map((r) => r.name))}
      isRowDisabled={(r) => r.isAdded}
      selectionResetKey={resetKey}
      title={title}
      countSummary
      search={{ placeholder: tr("Common_Search") }}
      rowHeight={28}
      className="min-h-0"
      emptyText=""
      testId={testId}
    />
  );
}

/** The chevrons between the grids: add the available selection to the watch list, remove the added selection. */
function MoveButtons({ onAdd, onRemove, canAdd, canRemove, disabled }: { onAdd: () => void; onRemove: () => void; canAdd: boolean; canRemove: boolean; disabled?: boolean }) {
  const { t: tr } = useTranslation();
  const btn = "border border-border bg-muted p-1 text-foreground transition-colors hover:border-primary hover:text-primary disabled:opacity-40 disabled:hover:border-border disabled:hover:text-foreground";
  return (
    <div className="m-[5px] flex flex-col justify-center gap-[5px]">
      <button title={tr("ShellTools_AddDataPointSToDetector")} aria-label={tr("ShellTools_AddDataPointSToDetector")} disabled={disabled || !canAdd} className={btn} onClick={onAdd}>
        <ChevronLeft className="h-[18px] w-[18px]" />
      </button>
      <button title={tr("ShellTools_RemoveDataPointSFromDetector")} aria-label={tr("ShellTools_RemoveDataPointSFromDetector")} disabled={disabled || !canRemove} className={btn} onClick={onRemove}>
        <ChevronRight className="h-[18px] w-[18px]" />
      </button>
    </div>
  );
}

type DetectorSettings = {
  detectorGuid: string;
  typeName: string | null;
  name: string;
  description: string | null;
  severity: number;
  message: string | null;
  isEnabled: boolean;
  upperLimit: number;
  lowerLimit: number;
  isNotificationRequired: boolean;
  upperLimitVisible: boolean;
  lowerLimitVisible: boolean;
  dataPoints: { id: number; name: string }[];
  available: string[];
  severities: { level: number; name: string }[];
  canEdit: boolean;
};

export type DetectorFields = Pick<DetectorSettings, "name" | "description" | "severity" | "message" | "isEnabled" | "upperLimit" | "lowerLimit" | "isNotificationRequired">;
const fieldsOf = (s: DetectorSettings): DetectorFields => ({
  name: s.name,
  description: s.description,
  severity: s.severity,
  message: s.message,
  isEnabled: s.isEnabled,
  upperLimit: s.upperLimit,
  lowerLimit: s.lowerLimit,
  isNotificationRequired: s.isNotificationRequired,
});

/** AreSettingsChanged: any field, or data points waiting to be added / removed. */
export function settingsChanged(original: DetectorFields, current: DetectorFields, toAdd: string[], toRemove: string[]) {
  return (Object.keys(original) as (keyof DetectorFields)[]).some((k) => original[k] !== current[k]) || toAdd.length > 0 || toRemove.length > 0;
}

/**
 * Enso.UI.ApplicationBase.Alarms.DetectorSettingsEditor (the Detectors grid's row details): the detector's settings read
 * only until Edit (which needs System.EditAlarmDetectorSettings), the Added / Available data point lists with the
 * chevrons, Cancel (asks when something changed) and Save (name check, then "Are you sure you want to save the changes?").
 */
export function DetectorSettingsEditor({ guid, otherNames, onSaved }: { guid: string; otherNames: string[]; onSaved: () => void }) {
  const { t: tr } = useTranslation();
  const { data, error, refetch } = useQuery<DetectorSettings>({ queryKey: ["beacons", "detector-settings", guid], queryFn: () => apiGet(`/api/beacons/detectors/${guid}/settings`) });
  const [editing, setEditing] = useState(false);
  const [original, setOriginal] = useState<DetectorFields | null>(null);
  const [fields, setFields] = useState<DetectorFields | null>(null);
  // The watch list and the pending moves are not reverted by Cancel (DetectorSettingsEditorControl keeps them).
  const [added, setAdded] = useState<string[] | null>(null);
  const [toAdd, setToAdd] = useState<string[]>([]);
  const [toRemove, setToRemove] = useState<string[]>([]);
  const [addedSel, setAddedSel] = useState<string[]>([]);
  const [availableSel, setAvailableSel] = useState<string[]>([]);
  const [confirm, setConfirm] = useState<"save" | "cancel" | null>(null);
  const [alert, setAlert] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (error) return <div className="p-3 text-danger">{error instanceof Error ? error.message : "Failed to load the detector"}</div>;
  if (!data) return <div className="p-3">{tr("Loading")}</div>;
  const f = fields ?? fieldsOf(data);
  const watch = added ?? data.dataPoints.map((p) => p.name);
  const set = (patch: Partial<DetectorFields>) => setFields({ ...f, ...patch });

  const startEdit = () => {
    if (!data.canEdit) return setAlert("You don't have the permission to edit detector settings");
    setOriginal(f);
    setEditing(true);
  };
  const cancel = () => {
    if (original && settingsChanged(original, f, toAdd, toRemove)) return setConfirm("cancel");
    if (original) setFields(original);
    setEditing(false);
  };
  const save = () => {
    if (otherNames.map((n) => n.toLowerCase().trim()).includes(f.name.trim())) return setAlert("Detector name already exists!");
    if (!data.canEdit) return;
    if (original && !settingsChanged(original, f, toAdd, toRemove)) return setEditing(false);
    setConfirm("save");
  };
  const doSave = async () => {
    setConfirm(null);
    setBusy(true);
    try {
      await apiSend("PUT", `/api/beacons/detectors/${guid}`, { ...f, add: toAdd, remove: toRemove });
      setEditing(false);
      setFields(null);
      setAdded(null);
      setToAdd([]);
      setToRemove([]);
      await refetch();
      onSaved();
    } catch (e) {
      setAlert(e instanceof Error ? e.message : "Failed to save detector changes");
    } finally {
      setBusy(false);
    }
  };

  const label = "justify-self-end text-muted-foreground";
  const input = cn(FIELD, "w-[200px] p-[5px] disabled:bg-card disabled:text-muted-foreground");
  return (
    <div className="relative m-2.5 bg-card p-2.5 shadow-sm" data-testid="detector-settings">
      <div className="flex gap-2.5">
        <div className="mt-2.5 grid grid-cols-[auto_auto] content-start items-center gap-x-1 gap-y-2.5">
          <span className={label}>{tr("Common_DetectorType2")} </span>
          <input aria-label={tr("Common_DetectorType")} className={input} value={data.typeName ?? ""} disabled />
          <span className={label}>{tr("Common_DetectorName2")} </span>
          <input aria-label={tr("Common_DetectorName")} className={cn(input, "font-semibold")} value={f.name} disabled={!editing} onChange={(e) => set({ name: e.target.value })} />
          <span className={label}>{tr("Common_DetectorDescription2")} </span>
          <input aria-label={tr("Common_DetectorDescription")} className={input} value={f.description ?? ""} disabled={!editing} onChange={(e) => set({ description: e.target.value })} />
          <span className={label}>{tr("Common_Severity2")} </span>
          <select aria-label={tr("Common_Severity")} className={cn(FIELD, "w-[160px] disabled:bg-card")} value={f.severity} disabled={!editing} onChange={(e) => set({ severity: Number(e.target.value) })}>
            {data.severities.map((s) => (
              <option key={s.level} value={s.level}>
                {s.name}
              </option>
            ))}
          </select>
          <span className={label}>{tr("ShellTools_Message")} </span>
          <input aria-label={tr("Common_Message")} className={input} value={f.message ?? ""} disabled={!editing} onChange={(e) => set({ message: e.target.value })} />
          <span className={label}>{tr("Common_IsEnabled2")} </span>
          <input type="checkbox" aria-label={tr("Common_IsEnabled")} className="accent-primary justify-self-start" checked={f.isEnabled} disabled={!editing} onChange={(e) => set({ isEnabled: e.target.checked })} />
          {data.upperLimitVisible && (
            <>
              <span className={label}>{tr("ShellTools_UpperLimit2")} </span>
              <input aria-label={tr("ShellTools_UpperLimit")} className={input} value={f.upperLimit} disabled={!editing} onChange={(e) => set({ upperLimit: Number(e.target.value) || 0 })} />
            </>
          )}
          {data.lowerLimitVisible && (
            <>
              <span className={label}>{tr("ShellTools_LowerLimit2")} </span>
              <input aria-label={tr("ShellTools_LowerLimit")} className={input} value={f.lowerLimit} disabled={!editing} onChange={(e) => set({ lowerLimit: Number(e.target.value) || 0 })} />
            </>
          )}
          <span className={label}>{tr("ShellTools_IsNotificationRequired2")} </span>
          <input type="checkbox" aria-label={tr("ShellTools_IsNotificationRequired")} className="accent-primary justify-self-start" checked={f.isNotificationRequired} disabled={!editing} onChange={(e) => set({ isNotificationRequired: e.target.checked })} />
        </div>
        <div className="m-2.5 grid h-[430px] grid-cols-[350px_auto_350px]">
          <DataPointsGrid title={tr("ShellTools_AddedDataPoints")} items={watch} onSelect={setAddedSel} testId="detector-added-points" resetKey={watch.length} />
          <MoveButtons
            disabled={!editing}
            canAdd
            canRemove
            onAdd={() => {
              const fresh = availableSel.filter((p) => !watch.includes(p));
              setAdded([...watch, ...fresh]);
              setToAdd((a) => [...a, ...fresh]);
              setAvailableSel([]);
            }}
            onRemove={() => {
              if (!addedSel.length) return;
              setAdded(watch.filter((p) => !addedSel.includes(p)));
              setToRemove((r) => [...r, ...addedSel.filter((p) => data.dataPoints.some((d) => d.name === p))]);
              setToAdd((a) => a.filter((p) => !addedSel.includes(p)));
              setAddedSel([]);
            }}
          />
          <DataPointsGrid title={tr("ShellTools_DataPointsAvailable")} items={data.available} added={watch} onSelect={setAvailableSel} testId="detector-available-points" resetKey={watch.length} />
        </div>
      </div>
      <div className="flex justify-end gap-2.5 border-t border-border p-2.5">
        <button title={tr("Common_Edit")} className="flex items-center border border-border px-2.5 py-[5px] text-foreground disabled:opacity-40" disabled={editing} onClick={startEdit}>
          <Pencil className="h-[18px] w-[18px]" />
          <span className="mx-2.5">{tr("Common_Edit")}</span>
        </button>
        <button title={tr("Cancel")} className="flex items-center border border-border px-2.5 py-[5px] text-foreground disabled:opacity-40" disabled={!editing} onClick={cancel}>
          <RotateCcw className="h-[18px] w-[18px]" />
          <span className="mx-2.5">{tr("Cancel")}</span>
        </button>
        <button title={tr("NewPassword_Save")} className="flex items-center border border-border px-2.5 py-[5px] text-foreground disabled:opacity-40" disabled={!editing || !f.name || busy} onClick={save}>
          <Save className="h-[18px] w-[18px]" />
          <span className="mx-2.5">{tr("NewPassword_Save")}</span>
        </button>
      </div>
      <ConfirmDialog open={confirm === "save"} header={tr("Common_AreYouSureYouWantTo")} content="Are you sure you want to save the chnages?" onConfirm={doSave} onCancel={() => setConfirm(null)} />
      <ConfirmDialog
        open={confirm === "cancel"}
        header={tr("Common_AreYouSureYouWantTo2")}
        content="Are you sure you want to cancel the editing?"
        onConfirm={() => {
          setConfirm(null);
          if (original) setFields(original);
          setEditing(false);
        }}
        onCancel={() => setConfirm(null)}
      />
      <AlertDialog message={alert} onClose={() => setAlert(null)} />
    </div>
  );
}
