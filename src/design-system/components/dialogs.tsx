import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@ds/components/dialog";
import { Button } from "@ds/components/button";
import { useTranslation } from "react-i18next";

/** Prompt: header, label, a text box, OK / Cancel. */
export function PromptDialog({
  open,
  header,
  label,
  onOk,
  onCancel,
  busy,
  error,
  initialValue = "",
  placeholder,
}: {
  open: boolean;
  header: string;
  label: string;
  /** Watermark of the text box. */
  placeholder?: string;
  /** DefaultPromptResultValue. */
  initialValue?: string;
  onOk: (text: string) => void;
  onCancel: () => void;
  busy?: boolean;
  error?: string | null;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState("");
  useEffect(() => {
    if (open) setText(initialValue);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Dialog open={open} onOpenChange={(o) => !o && !busy && onCancel()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="break-all">{header}</DialogTitle>
          <DialogDescription>{label}</DialogDescription>
        </DialogHeader>
        <textarea
          aria-label={label.replace(/:$/, "") || header}
          className="min-h-[70px] w-full rounded-md border border-input bg-background p-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          maxLength={2000}
          placeholder={placeholder}
          value={text}
          onChange={(e) => setText(e.target.value)}
          autoFocus
        />
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onCancel} disabled={busy}>
            {t("Cancel")}
          </Button>
          <Button onClick={() => onOk(text)} disabled={busy} loading={busy}>
            {busy ? t("Common_Working") : t("Common_OK")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Alert with one OK button. */
export function AlertDialog({ message, onClose }: { message: string | null; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Dialog open={!!message} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="sr-only">{t("Common_Alert")}</DialogTitle>
          <DialogDescription className="whitespace-pre-line text-foreground">{message}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button onClick={onClose}>{t("Common_OK")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Confirm: header, content, OK and Cancel (captions configurable). */
export function ConfirmDialog({
  open,
  header,
  content,
  okText = "OK",
  cancelText = "Cancel",
  onConfirm,
  onCancel,
}: {
  open: boolean;
  header: string;
  content: string;
  okText?: string;
  cancelText?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{header}</DialogTitle>
          <DialogDescription className="whitespace-pre-line text-foreground">{content}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            {cancelText}
          </Button>
          <Button onClick={onConfirm}>{okText}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
