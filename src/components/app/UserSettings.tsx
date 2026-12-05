import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { KeyRound, LogOut, Moon, Sun } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@ds/components/dropdown-menu";
import { useTranslation } from "react-i18next";
import { apiGet, getUsername } from "@/lib/api";
import { useTheme } from "@ds/theme/theme";
import { useScale } from "@ds/theme/scale";
import { AccentSwatches } from "@ds/components/theme-controls";
import { Segmented } from "@ds/components/display";
import { Tooltip } from "@ds/components/tooltip";
import { useLanguages } from "@/lib/useLanguages";
import { useLogout } from "@/shell/session";
import { ChangePasswordDialog } from "./ChangePasswordDialog";

/**
 * WPF LIFT shows "User: {UserID}" at the bottom right of the main window. On the web the user's avatar in the header
 * opens a small menu: profile, change password (the UserService calls SEC/Pepsi web already use), appearance
 * (light / dark, accent, text size — web-only) and logout.
 */
export function UserSettings() {
  const { t } = useTranslation();
  const { theme, setTheme } = useTheme();
  const { scale, setScale } = useScale();
  const { languages, current, setLanguage } = useLanguages();
  const logout = useLogout();
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const username = getUsername() || "—";

  const { data: profile } = useQuery({
    queryKey: ["auth", "profile"],
    queryFn: () => apiGet("/api/auth/profile"),
    staleTime: 5 * 60 * 1000,
  });
  const fullName = profile?.firstName ? `${profile.firstName} ${profile.lastName ?? ""}`.trim() : username;

  return (
    <DropdownMenu>
      <Tooltip content={t("UserSettings_UserTooltip", { name: username })} side="bottom">
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={t("UserSettings")}
            className="ml-1 flex h-9 items-center gap-2 rounded-full py-1 pl-1 pr-2.5 transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/15 text-[12px] font-semibold uppercase text-primary">{username.slice(0, 1)}</span>
            <span className="hidden max-w-[140px] truncate text-[13px] font-medium text-foreground lg:inline">{username}</span>
          </button>
        </DropdownMenuTrigger>
      </Tooltip>
      <DropdownMenuContent className="z-[960] w-72" align="end" side="bottom">
        <DropdownMenuLabel className="font-normal">
          <div className="flex flex-col space-y-1">
            <p className="text-sm font-medium leading-none">{fullName}</p>
            {profile?.email && <p className="truncate text-xs text-muted-foreground">{profile.email}</p>}
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 px-2 py-2 text-xs">
          <span className="text-muted-foreground">{t("Username")}:</span>
          <span className="truncate font-medium">{profile?.username ?? username}</span>
          <span className="text-muted-foreground">{t("FirstName")}:</span>
          <span className="truncate font-medium">{profile?.firstName || "—"}</span>
          <span className="text-muted-foreground">{t("LastName")}:</span>
          <span className="truncate font-medium">{profile?.lastName || "—"}</span>
          <span className="text-muted-foreground">{t("Email")}:</span>
          <span className="truncate font-medium">{profile?.email || "—"}</span>
          <span className="text-muted-foreground">{t("Role")}:</span>
          <span className="truncate font-medium">{profile?.role || "—"}</span>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => setChangePasswordOpen(true)}>
          <KeyRound className="me-2 h-4 w-4" />
          <span>{t("NewPassword_Title")}</span>
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
          {theme === "dark" ? <Sun className="me-2 h-4 w-4" /> : <Moon className="me-2 h-4 w-4" />}
          <span>
            {t("Theme")}: {theme === "dark" ? t("ThemeLight") : t("ThemeDark")}
          </span>
        </DropdownMenuItem>
        <div className="flex items-center justify-between px-2 py-1.5 text-xs">
          <span className="text-muted-foreground">{t("Common_Accent")}</span>
          <AccentSwatches />
        </div>
        <div className="flex items-center justify-between px-2 py-1.5 text-xs">
          <span className="text-muted-foreground">{t("Common_TextSize")}</span>
          <Segmented size="xs" value={scale} onChange={setScale} options={[{ value: "100", label: "100%" }, { value: "125", label: "125%" }]} />
        </div>
        {/* Only offered when the build has more than one language (a folder under src/locales). */}
        {languages.length > 1 &&
          (languages.length <= 3 ? (
            <div className="flex items-center justify-between px-2 py-1.5 text-xs">
              <span className="text-muted-foreground">{t("Language")}</span>
              <Segmented
                size="xs"
                value={current}
                onChange={(code) => void setLanguage(code)}
                options={languages.map((l) => ({ value: l.code, label: l.nativeName, title: l.name }))}
              />
            </div>
          ) : (
            <>
              <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">{t("Language")}</DropdownMenuLabel>
              <DropdownMenuRadioGroup value={current} onValueChange={(code) => void setLanguage(code)}>
                {languages.map((l) => (
                  <DropdownMenuRadioItem key={l.code} value={l.code} onSelect={(e) => e.preventDefault()}>
                    {l.nativeName}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </>
          ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => void logout()}>
          <LogOut className="me-2 h-4 w-4" />
          <span>{t("Logout")}</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
      <ChangePasswordDialog open={changePasswordOpen} onOpenChange={setChangePasswordOpen} />
    </DropdownMenu>
  );
}
