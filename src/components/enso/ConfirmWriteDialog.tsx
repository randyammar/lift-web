import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@ds/components/dialog";
import { Button } from "@ds/components/button";
import { useTranslation } from "react-i18next";

export type PendingWrite = {
  title: string;
  /** What changes, e.g. "WELL-A remarks". */
  target: string;
  from: string;
  to: string;
  run: () => Promise<void>;
};

/**
 * The explicit confirmation every write to field data goes through (security guidance §4): shows the
 * target and old → new value, runs the write, and reports the gateway's refusal instead of closing.
 */
export function ConfirmWriteDialog({ pending, onClose }: { pending: PendingWrite | null; onClose: () => void }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const close = () => {
    if (busy) return;
    setError(null);
    onClose();
  };
  return (
    <Dialog open={!!pending} onOpenChange={(open) => !open && close()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{pending?.title}</DialogTitle>
          <DialogDescription>{t("Common_WritesToLiveSystem", { target: pending?.target })}</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          <span className="text-muted-foreground">{t("Common_From")}</span>
          <span className="whitespace-pre-wrap break-words">{pending?.from || "(empty)"}</span>
          <span className="text-muted-foreground">{t("Common_To")}</span>
          <span className="whitespace-pre-wrap break-words font-semibold">{pending?.to || "(empty)"}</span>
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={close} disabled={busy}>
            {t("Cancel")}
          </Button>
          <Button
            disabled={busy}
            onClick={async () => {
              if (!pending) return;
              setBusy(true);
              setError(null);
              try {
                await pending.run();
                setBusy(false);
                onClose();
              } catch (e) {
                setBusy(false);
                setError(e instanceof Error ? e.message : String(e));
              }
            }}
          >
            {busy ? "Writing..." : "Confirm"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
