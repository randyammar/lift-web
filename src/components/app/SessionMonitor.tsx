import { useEffect } from "react";
import { apiGet, getSessionId } from "@/lib/api";

// Web equivalent of WPF MainViewModel.StartSessionMonitoring: keeps asking the gateway whether
// the Director still considers this session active. When the same account signs in elsewhere,
// the gateway answers 401 and api.ts's handler clears the session and redirects to /login with
// the "logged out" dialog. Any other failure (Director/gateway down) is ignored, as in WPF.
const POLL_MS = 5000;

export function SessionMonitor() {
  useEffect(() => {
    let inFlight = false;
    const check = () => {
      if (inFlight) return;
      inFlight = true;
      apiGet("/api/auth/session-status")
        .catch(() => {})
        .finally(() => {
          inFlight = false;
        });
    };

    const id = setInterval(check, POLL_MS);
    // Check straight away when the user comes back to the tab, instead of waiting for the next tick.
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);

    // All tabs of a browser share one stored session. When another tab signs out or signs in (maybe
    // as a different user), follow it — otherwise this tab would keep showing the previous user's
    // screens while its requests already go out as the new session.
    const onStorage = (e: StorageEvent) => {
      if (e.key !== "sessionId" && e.key !== null) return;
      if (!getSessionId()) location.href = "/login";
      else location.reload();
    };
    window.addEventListener("storage", onStorage);

    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  return null;
}
