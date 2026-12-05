import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Pencil, RotateCcw, Save } from "lucide-react";
import { apiGet, apiPost } from "@/lib/api";
import { cn } from "@ds/utils/cn";
import { AlertDialog, ConfirmDialog } from "@ds/components/dialogs";
import { useTranslation } from "react-i18next";

type InlineDetector = {
  id: number | null;
  detectorGuid?: string;
  typeDisplayName?: string | null;
  name?: string;
  description?: string | null;
  severity?: number;
  isEnabled?: boolean;
  timeBeforeReTrigger?: number;
  severities?: { level: number; name: string }[];
  canEdit?: boolean;
};

type Fields = { name: string; description: string; severity: number; timeBeforeReTrigger: number; isEnabled: boolean };

/** InlineDetectorSettingsEditorControl.AreSettingsChanged (Alarm Message is not compared — nor saved). */
export const inlineChanged = (a: Fields, b: Fields) => (Object.keys(a) as (keyof Fields)[]).some((k) => a[k] !== b[k]);

/**
 * Enso.UI.ApplicationBase.Alarms.InlineDetectorSettingsEditor (the Alarms viewer's row details): the alarm's detector
 * from the Alarm Director (GET_DETECTOR), read only until Edit (System.EditAlarmDetectorSettings); Save asks first and
 * sends SAVE_DETECTOR_CHANGES. The "Alarm Message" box binds to a property the settings DTO doesn't have, so it starts
 * empty and is never saved — as in WPF.
 */
export function InlineDetectorEditor({ detectorGuid, tag }: { detectorGuid: string; tag: string }) {
  const { t } = useTranslation();
  const { data, refetch } = useQuery<InlineDetector>({
    queryKey: ["alarms", "detector-settings", detectorGuid, tag],
    queryFn: () => apiGet(`/api/alarms/detector-settings?detector=${encodeURIComponent(detectorGuid)}&tag=${encodeURIComponent(tag)}`),
  });
  const [editing, setEditing] = useState(false);
  const [original, setOriginal] = useState<Fields | null>(null);
  const [fields, setFields] = useState<Fields | null>(null);
  const [alarmMessage, setAlarmMessage] = useState("");
  const [confirm, setConfirm] = useState<"save" | "cancel" | null>(null);
  const [alert, setAlert] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loaded = data && data.id !== null;
  const f: Fields | null = fields ?? (loaded ? { name: data.name ?? "", description: data.description ?? "", severity: data.severity ?? 0, timeBeforeReTrigger: data.timeBeforeReTrigger ?? 0, isEnabled: !!data.isEnabled } : null);
  const set = (patch: Partial<Fields>) => f && setFields({ ...f, ...patch });

  const edit = () => {
    if (!f) return;
    if (!data?.canEdit) return setAlert("You don't have the permission to edit detector settings");
    setOriginal(f);
    setEditing(true);
  };
  const cancel = () => {
    if (original && f && inlineChanged(original, f)) return setConfirm("cancel");
    if (original) setFields(original);
    setEditing(false);
  };
  const save = () => {
    if (!data?.canEdit || !f) return;
    if (original && !inlineChanged(original, f)) return setEditing(false);
    setConfirm("save");
  };
  const doSave = async () => {
    setConfirm(null);
    if (!f) return;
    setBusy(true);
    try {
      await apiPost("/api/alarms/detector-settings", { detectorGuid, tag, ...f });
      setEditing(false);
      setFields(null);
      await refetch();
    } catch (e) {
      setAlert(e instanceof Error ? e.message : "Failed to save detector changes");
      setEditing(false);
    } finally {
      setBusy(false);
    }
  };

  const label = "justify-self-end text-muted-foreground";
  const input = "h-[30px] border border-border bg-card p-[5px] text-foreground disabled:text-muted-foreground";
  return (
    <div className="relative m-2.5 bg-card p-2.5 shadow-sm" data-testid="inline-detector-editor">
      <div className="grid grid-cols-[auto_1fr] items-center gap-x-1 gap-y-2.5">
        <span className={label}>{t("Common_DetectorType2")} </span>
        <input aria-label={t("Common_DetectorType")} className={cn(input, "w-[400px]")} value={data?.typeDisplayName ?? ""} disabled />
        <span className={label}>{t("Common_DetectorName2")} </span>
        <input aria-label={t("Common_DetectorName")} className={cn(input, "w-[400px] font-semibold")} value={f?.name ?? ""} disabled={!editing} onChange={(e) => set({ name: e.target.value })} />
        <span className={label}>{t("Common_DetectorDescription2")} </span>
        <input aria-label={t("Common_DetectorDescription")} className={cn(input, "w-[680px]")} value={f?.description ?? ""} disabled={!editing} onChange={(e) => set({ description: e.target.value })} />
        <span className={label}>{t("Common_Severity2")} </span>
        <select aria-label={t("Common_Severity")} className={cn(input, "w-[160px] py-0")} value={f?.severity ?? 0} disabled={!editing} onChange={(e) => set({ severity: Number(e.target.value) })}>
          {(data?.severities ?? []).map((s) => (
            <option key={s.level} value={s.level}>
              {s.name}
            </option>
          ))}
        </select>
        <span className={label}>{t("Alarms_AlarmMessage2")} </span>
        <input aria-label={t("Alarms_AlarmMessage")} className={cn(input, "w-[680px]")} value={alarmMessage} disabled={!editing} onChange={(e) => setAlarmMessage(e.target.value)} />
        <span className={label}>{t("Alarms_TimeBeforeReTriggerANew")} </span>
        <input
          aria-label={t("Alarms_TimeBeforeReTriggerANew2")}
          type="number"
          min={0}
          className={cn(input, "w-[80px]")}
          value={f?.timeBeforeReTrigger ?? 0}
          disabled={!editing}
          onChange={(e) => set({ timeBeforeReTrigger: Math.max(0, Math.round(Number(e.target.value) || 0)) })}
        />
        <span className={label}>{t("Common_IsEnabled2")} </span>
        <input type="checkbox" aria-label={t("Common_IsEnabled")} className="accent-primary justify-self-start" checked={f?.isEnabled ?? false} disabled={!editing} onChange={(e) => set({ isEnabled: e.target.checked })} />
      </div>
      <div className="mt-2.5 flex justify-end gap-2.5 border-t border-border p-2.5">
        <button title={t("Common_Edit")} className="flex items-center border border-border px-2.5 py-[5px] text-foreground disabled:opacity-40" disabled={editing} onClick={edit}>
          <Pencil className="h-[18px] w-[18px]" />
          <span className="mx-2.5">{t("Common_Edit")}</span>
        </button>
        <button title={t("Cancel")} className="flex items-center border border-border px-2.5 py-[5px] text-foreground disabled:opacity-40" disabled={!editing} onClick={cancel}>
          <RotateCcw className="h-[18px] w-[18px]" />
          <span className="mx-2.5">{t("Cancel")}</span>
        </button>
        <button title={t("NewPassword_Save")} className="flex items-center border border-border px-2.5 py-[5px] text-foreground disabled:opacity-40" disabled={!editing || busy} onClick={save}>
          <Save className="h-[18px] w-[18px]" />
          <span className="mx-2.5">{t("NewPassword_Save")}</span>
        </button>
      </div>
      <ConfirmDialog open={confirm === "save"} header={t("Common_AreYouSureYouWantTo")} content="Are you sure you want to save the chnages?" onConfirm={doSave} onCancel={() => setConfirm(null)} />
      <ConfirmDialog
        open={confirm === "cancel"}
        header={t("Common_AreYouSureYouWantTo2")}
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
