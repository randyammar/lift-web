import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { API_BASE } from "@/lib/api";

// The WPF splash screen (SoleLiftBootstrapper): logo, tagline, a progress bar and the current start-up step.
// The gateway reports the same steps as the WPF bootstrapper while POST /api/auth/login is running; this polls
// them, and the texts are the same SystemInit_* resources (translated here, so they follow the language).
export function useLoginProgress(attemptId: string, active: boolean) {
  const [state, setState] = useState({ progress: 0, key: "SystemInit_InitializingApplication" });
  const latest = useRef(state);

  useEffect(() => {
    if (!active) return;
    latest.current = { progress: 0, key: "SystemInit_InitializingApplication" };
    setState(latest.current);
    let stopped = false;
    const poll = async () => {
      try {
        const res = await fetch(`${API_BASE}/api/auth/login-progress/${attemptId}`);
        if (!res.ok || stopped) return;
        const s: { progress: number; key?: string | null } = await res.json();
        // never go backwards (a late poll must not undo the last step)
        if (s.key && s.progress >= latest.current.progress) {
          latest.current = { progress: s.progress, key: s.key };
          setState(latest.current);
        }
      } catch {
        /* the login request itself reports real failures */
      }
    };
    const id = setInterval(poll, 300);
    return () => {
      stopped = true;
      clearInterval(id);
    };
  }, [active, attemptId]);

  return state;
}

export function LoginSplash({ progress, textKey }: { progress: number; textKey: string }) {
  const { t } = useTranslation();
  return (
    <div className="w-full max-w-sm space-y-6 text-center" role="status" aria-live="polite" data-testid="login-splash">
      <img src="/lift/brand/nybl.png" alt={t("Auth_Nybl")} className="mx-auto h-16 object-contain" />
      <div>
        <h2 className="text-2xl font-bold tracking-tight">{t("Nav_ProductName")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t("SystemInit_Tagline")}</p>
      </div>
      <div>
        <div
          className="h-2.5 overflow-hidden rounded-full border border-border bg-card"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
        >
          <div className="h-full rounded-full bg-primary transition-[width] duration-500 ease-out" style={{ width: `${Math.max(progress, 0.03) * 100}%` }} />
        </div>
        <p className="mt-3 text-sm text-muted-foreground">{t(textKey)}</p>
      </div>
    </div>
  );
}
