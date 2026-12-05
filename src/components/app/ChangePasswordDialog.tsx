import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@ds/components/dialog";
import { Button } from "@ds/components/button";
import { apiPost } from "@/lib/api";

const PASSWORD_RULE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{6,14}$/;

export function ChangePasswordDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation();
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const reset = () => {
    setOldPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setError("");
    setSuccess("");
  };

  const handleOpenChange = (o: boolean) => {
    if (!o) reset();
    onOpenChange(o);
  };

  const handleSave = async () => {
    setError("");
    setSuccess("");

    if (!oldPassword) {
      setError(t("SystemMessages_PasswordCannotBeEmpty"));
      return;
    }
    if (!PASSWORD_RULE.test(newPassword)) {
      setError(t("CreatePassword_Instruction"));
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(t("SystemMessages_PasswordsDoNotMatch"));
      return;
    }

    setIsSaving(true);
    try {
      await apiPost("/api/auth/change-password", { oldPassword, newPassword });
      setSuccess(t("SystemMessages_PasswordChangedSuccessfully"));
      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (e: any) {
      setError(e?.message || t("SystemMessages_PasswordChangeFailed"));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{t("NewPassword_Title")}</DialogTitle>
        </DialogHeader>

        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">{t("LoginPage_Password")}</label>
            <input
              type="password"
              value={oldPassword}
              onChange={(e) => setOldPassword(e.target.value)}
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">{t("NewPassword_NewPassword")}</label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">{t("NewPassword_ReenterNewPassword")}</label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
            />
          </div>
          <p className="text-xs text-muted-foreground">{t("CreatePassword_Instruction")}</p>
          {error && <p className="text-xs text-destructive">{error}</p>}
          {success && <p className="text-xs text-[hsl(var(--status-pass))]">{success}</p>}
        </div>

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => handleOpenChange(false)}>
            {t("Cancel")}
          </Button>
          <Button size="sm" onClick={handleSave} disabled={isSaving}>
            {t("NewPassword_Save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
