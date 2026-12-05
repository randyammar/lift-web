import { useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { viewByKey, viewByModule } from "./viewRegistry";

export const APP_ROOT = "/app";

export function viewPath(key: string, payload?: Record<string, string | null | undefined>) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(payload ?? {})) if (v !== null && v !== undefined && v !== "") params.set(k, v);
  const query = params.toString();
  return `${APP_ROOT}/v/${key}${query ? "?" + query : ""}`;
}

/**
 * FrameContentManager / LoadModuleViewCommand for the web: views open in the foreground frame (a route),
 * closing it shows the background frame again, and back/forward are the browser's history.
 */
export function useShellNavigation() {
  const navigate = useNavigate();

  const openView = useCallback(
    (key: string, payload?: Record<string, string | null | undefined>) => {
      if (!viewByKey(key)) {
        console.warn(`[shell] no view registered for '${key}'`);
        return;
      }
      navigate(viewPath(key, payload));
    },
    [navigate],
  );

  /** LoadModuleViewCommand(Guid.Parse(moduleGuid), index, payload). */
  const loadModuleView = useCallback(
    (moduleGuid: string, index = 0, payload?: Record<string, string | null | undefined>) => {
      const view = viewByModule(moduleGuid, index);
      if (!view) {
        console.warn(`[shell] no view registered for module ${moduleGuid} #${index}`);
        return;
      }
      navigate(viewPath(view.key, payload));
    },
    [navigate],
  );

  /** IsForegroundFrameVisible = false. */
  const closeForeground = useCallback(() => navigate(APP_ROOT), [navigate]);

  return { openView, loadModuleView, closeForeground, back: () => navigate(-1), forward: () => navigate(1) };
}
