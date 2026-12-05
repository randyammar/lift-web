import { useCallback } from "react";
import { useTranslation } from "react-i18next";

/**
 * Translates a string that is either a key (from lk()) or plain text the app composed or the server sent
 * ("Diagnostics - Alarms", a well name). Text that is not a key is shown as it is.
 */
export function useTx() {
  const { t } = useTranslation();
  return useCallback((text: string, options?: Record<string, unknown>) => t(text, { defaultValue: text, ...options }), [t]);
}
