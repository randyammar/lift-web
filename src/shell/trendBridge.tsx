import { useCallback } from "react";
import { useWindowActions } from "./windows";
import { TrendWindow } from "./tools/ChartWindows";

/** Double-clicking an EnsoLabel opens EnsoTrendStandalone with its tag (EnsoLabel_MouseDoubleClick). */
export function useOpenTrend() {
  const windows = useWindowActions();
  return useCallback(
    (tags: string[], title?: string) => {
      windows.open(title ?? "Nybl Trend", () => <TrendWindow initialTags={tags} />, { width: 800, height: 500 });
    },
    [windows],
  );
}
