import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, Columns3 } from "lucide-react";
import { cn } from "@ds/utils/cn";
import type { DataGridColumn } from "./data-grid";
import { Popover, PopoverContent, PopoverTrigger } from "./tooltip";

/**
 * Grid column chooser: toggle each column's visibility. Returns the columns with the user's choice applied
 * and the button — by default pinned to the top-right corner of a `relative` container above the grid; `inline`
 * leaves it in the flow (e.g. at the end of a toolbar). `title` is its tooltip.
 */
export function useColumnChooser<R>(columns: DataGridColumn<R>[], options: { title?: string; inline?: boolean } = {}) {
  const { t } = useTranslation();
  const [hidden, setHidden] = useState<Record<string, boolean>>({});
  const title = options.title ?? t("DataGrid_ColumnChooser");
  const visible = columns.map((c) => ({
    ...c,
    hidden: hidden[c.key] ?? c.hidden,
  }));
  const chooser = (
    <Popover>
      <PopoverTrigger asChild>
        <button
          title={title}
          aria-label={title}
          className={cn(
            "inline-flex h-7 w-7 items-center justify-center rounded-md border border-border bg-card text-muted-foreground shadow-sm transition-colors hover:text-primary",
            !options.inline && "absolute right-1.5 top-1.5 z-[3]",
          )}
        >
          <Columns3 className="h-4 w-4" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="flex max-h-[60vh] w-[220px] flex-col gap-0.5 overflow-auto p-1.5" data-testid="column-chooser">
        <div className="px-2 pb-1 pt-0.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{t("DataGrid_Columns")}</div>
        {visible.map((c) => (
          <button
            key={c.key}
            aria-pressed={!c.hidden}
            className={cn(
              "flex items-center gap-2 rounded-md px-2 py-1 text-left text-[12.5px] transition-colors hover:bg-accent",
              c.hidden ? "text-muted-foreground" : "text-foreground",
            )}
            onClick={() => setHidden((h) => ({ ...h, [c.key]: !c.hidden }))}
          >
            <span className={cn("flex h-4 w-4 items-center justify-center rounded border", c.hidden ? "border-input" : "border-primary bg-primary text-primary-foreground")}>
              {!c.hidden && <Check className="h-3 w-3" strokeWidth={3} />}
            </span>
            {c.header}
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
  return { columns: visible, chooser };
}
