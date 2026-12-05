import { useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { apiPost, clearSession, getSessionId } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { clearEnsoCaches } from "@/enso/hooks";
import { selection } from "./selection";

/** Signs out on the gateway (Director logout) and drops every per-session cache before going to /login. */
export function useLogout() {
  const navigate = useNavigate();
  return useCallback(async () => {
    try {
      await apiPost("/api/auth/logout", { sessionId: getSessionId() });
    } catch {
      // best-effort — always clear locally so the user can leave
    }
    clearSession();
    queryClient.clear();
    clearEnsoCaches();
    selection.clear();
    navigate("/login");
  }, [navigate]);
}
