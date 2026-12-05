import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useTranslation } from "react-i18next";
import { ArrowDown, ArrowUp, ChevronDown, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, ChevronsUpDown, Filter, Minus, Plus, Search, X } from "lucide-react";
import { Button } from "@ds/components/button";
import { Presence } from "@ds/components/motion";
import { cn } from "@ds/utils/cn";

export type SortDirection = "asc" | "desc";

export type DataGridColumn<R> = {
  key: string;
  header: ReactNode;
  /** Second header line (the summary grid's "(unit)" row). */
  subHeader?: ReactNode;
  width?: number;
  minWidth?: number;
  align?: "left" | "center" | "right";
  /** The cell's bound value — used for sorting, filtering and the default text. */
  value: (row: R) => unknown;
  /** Custom cell content (a CellTemplate / CellTemplateSelector). */
  render?: (row: R) => ReactNode;
  /** DataFormatString for the default text. */
  format?: (value: unknown) => string;
  sortable?: boolean;
  filterable?: boolean;
  /** MouseDoubleClick on this column's cells. */
  onCellDoubleClick?: (row: R) => void;
  /** IsVisible = False (still exported, still offered by a column chooser). */
  hidden?: boolean;
  /** SortMemberPath: sort by this instead of `value`. */
  sortValue?: (row: R) => unknown;
  /** IsGroupable (default true): the header can be dragged to the group panel. */
  groupable?: boolean;
};

/**
 * Built-in search box. "client" (default) keeps the rows whose visible columns' text contains every word typed;
 * "server" leaves the rows as given and reports the (debounced) text through `onChange` — the caller queries.
 */
export type DataGridSearch<R> = {
  mode?: "client" | "server";
  placeholder?: string;
  /** Controlled text (server mode usually keeps it, e.g. in the query key). */
  value?: string;
  onChange?: (text: string) => void;
  /** Delay before `onChange` fires / the client filter applies while typing (default 300 ms). */
  debounceMs?: number;
  /** Client mode: a custom match instead of "the visible columns contain every word". */
  match?: (row: R, text: string) => boolean;
};

/**
 * Pagination instead of one long (virtualised) list. "client" (default) pages the searched / filtered / sorted rows
 * here; "server" shows `rows` as the current page and asks for others through `onPageChange` (`total` rows in all).
 */
export type DataGridPagination = {
  mode?: "client" | "server";
  pageSize: number;
  /** Choices for the page-size picker (shown when given). */
  pageSizes?: number[];
  /** Server mode: the 0-based page shown and the total row count. */
  page?: number;
  total?: number;
  onPageChange?: (page: number, pageSize: number) => void;
};

type Props<R> = {
  rows: R[];
  columns: DataGridColumn<R>[];
  rowKey: (row: R) => string;
  /** Initial / externally driven sort (RadGridView.SortDescriptors). Changing it re-applies it. */
  sort?: { key: string; direction: SortDirection } | null;
  /** Fired with the rows in their displayed order whenever sorting or filtering changes it (Sorted / Filtered). */
  onViewChange?: (rows: R[]) => void;
  /** SelectionMode="Extended". */
  selectable?: boolean;
  onSelectionChange?: (rows: R[]) => void;
  /** GridLinesVisibility="Horizontal" (default) or "Both". */
  gridLines?: "horizontal" | "both";
  className?: string;
  style?: CSSProperties;
  emptyText?: string;
  testId?: string;
  /** RadGridView.RowHeight (default 34). */
  rowHeight?: number;
  /** Extra classes for every body cell (a CellStyle). */
  cellClassName?: string;
  /** Pixel minimum width per column when none is given (lets star-sized grids scroll horizontally). */
  defaultMinWidth?: number;
  /** Extra classes per row (a RowStyle). */
  rowClassName?: (row: R) => string | undefined;
  /** RowDetailsTemplate, toggled by a GridViewToggleRowDetailsColumn in front of the columns. */
  rowDetails?: (row: R) => ReactNode;
  /** ShowGroupPanel: drag column headers into it to group rows (AutoExpandGroups). */
  groupPanel?: boolean;
  /** GroupDescriptors: the column keys the rows start out grouped by. */
  initialGroups?: string[];
  /** Filtered: whether any column filter is applied. */
  onFilterChange?: (applied: boolean) => void;
  /** Changing it clears every column filter (column.ClearFilters()). */
  filterResetKey?: unknown;
  /** "card" (default) = rounded bordered card; "plain" = no outer border (inside a Panel). */
  variant?: "card" | "plain";
  /** Title at the left of the toolbar row (e.g. "Data Center Data Points"). */
  title?: ReactNode;
  /** RadGridViewItemsCountSummary: "(Items Count: N, Selected: M)" in the toolbar row. */
  countSummary?: boolean;
  /** Search box in the toolbar row — `true` for client-side search with the defaults. */
  search?: boolean | DataGridSearch<R>;
  /** Pages instead of one long list (without it, long lists are virtualised). */
  pagination?: DataGridPagination;
  /** Extra toolbar content (after the title / count). */
  toolbar?: ReactNode;
  /** Toolbar content after the search box, at the far right (e.g. a column chooser). */
  toolbarEnd?: ReactNode;
  /** Busy overlay (e.g. while a server page loads). */
  loading?: boolean;
  /** Tooltip of the row-details toggle (GridViewToggleRowDetailsColumn.ToolTip). */
  rowDetailsTitle?: string;
  /** Changing it clears the selection (e.g. after the selected rows were moved elsewhere). */
  selectionResetKey?: unknown;
  /** Rows that can't be selected (shown disabled — a RowStyle with IsEnabled = False). */
  isRowDisabled?: (row: R) => boolean;
};

/** Above this many display rows the body is virtualised (only the rows in view are in the DOM). */
const VIRTUALIZE_FROM = 150;

const text = (v: unknown) => (v === null || v === undefined ? "" : String(v));

function compare(a: unknown, b: unknown): number {
  const blankA = a === null || a === undefined || a === "";
  const blankB = b === null || b === undefined || b === "";
  if (blankA || blankB) return blankA === blankB ? 0 : blankA ? -1 : 1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), "en", {
    numeric: true,
    sensitivity: "base",
  });
}

type Item<R> = { kind: "row"; row: R; key: string } | { kind: "details"; row: R; key: string } | { kind: "group"; id: string; level: number; label: ReactNode; value: string; closed: boolean };

/**
 * The app's data grid (RadGridView's features, SEC_web's look): click a header to sort (ascending → descending →
 * none), the funnel filters by distinct values, `selectable` rows select like SelectionMode "Extended" (click,
 * Ctrl+click, Shift+click), optional group panel and row details. Large lists are virtualised.
 */
export function DataGrid<R>({
  rows,
  columns,
  rowKey,
  sort: sortProp = null,
  onViewChange,
  selectable,
  onSelectionChange,
  gridLines = "horizontal",
  className,
  style,
  emptyText,
  testId,
  rowHeight = 34,
  cellClassName,
  defaultMinWidth,
  rowClassName,
  rowDetails,
  groupPanel,
  initialGroups,
  onFilterChange,
  filterResetKey,
  variant = "card",
  title,
  countSummary,
  search: searchProp,
  pagination,
  toolbar,
  toolbarEnd,
  loading,
  rowDetailsTitle,
  selectionResetKey,
  isRowDisabled,
}: Props<R>) {
  const { t } = useTranslation();
  const search: DataGridSearch<R> | null = searchProp === true ? {} : searchProp || null;
  const serverSearch = search?.mode === "server";
  const searchValue = search?.value;
  const [searchText, setSearchText] = useState(searchValue ?? "");
  const [appliedSearch, setAppliedSearch] = useState(searchValue ?? "");
  useEffect(() => {
    if (searchValue === undefined) return;
    setSearchText(searchValue);
    setAppliedSearch(searchValue);
  }, [searchValue]);
  const onSearchRef = useRef(search?.onChange);
  onSearchRef.current = search?.onChange;
  const debounceMs = search?.debounceMs ?? 300;
  useEffect(() => {
    if (searchText === appliedSearch) return;
    const t = window.setTimeout(() => {
      setAppliedSearch(searchText);
      onSearchRef.current?.(searchText);
    }, debounceMs);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchText]);
  const [groups, setGroups] = useState<string[]>(initialGroups ?? []);
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const visibleColumns = columns.filter((c) => !c.hidden);
  const [sort, setSort] = useState(sortProp);
  const sortPropKey = sortProp ? `${sortProp.key}:${sortProp.direction}` : "";
  useEffect(() => setSort(sortProp), [sortPropKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const [filters, setFilters] = useState<Record<string, Set<string>>>({});
  const firstReset = useRef(true);
  useEffect(() => {
    if (firstReset.current) {
      firstReset.current = false;
      return;
    }
    setFilters({});
  }, [filterResetKey]);
  const filterApplied = Object.keys(filters).length > 0;
  const onFilterChangeRef = useRef(onFilterChange);
  onFilterChangeRef.current = onFilterChange;
  useEffect(() => onFilterChangeRef.current?.(filterApplied), [filterApplied]);
  const [openFilter, setOpenFilter] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const anchor = useRef<string | null>(null);
  const firstSelectionReset = useRef(true);
  useEffect(() => {
    if (firstSelectionReset.current) {
      firstSelectionReset.current = false;
      return;
    }
    setSelected(new Set());
    anchor.current = null;
  }, [selectionResetKey]);
  const scrollRef = useRef<HTMLDivElement>(null);

  const view = useMemo(() => {
    const typed = serverSearch ? "" : appliedSearch.trim();
    const words = typed ? typed.toLowerCase().split(/\s+/) : null;
    const matches = (r: R) => {
      if (!words) return true;
      if (search?.match) return search.match(r, typed);
      const hay = visibleColumns.map((c) => (c.format ? c.format(c.value(r)) : text(c.value(r)))).join(" ").toLowerCase();
      return words.every((w) => hay.includes(w));
    };
    let list = rows.filter(
      (r) =>
        matches(r) &&
        Object.entries(filters).every(([key, allowed]) => {
          const col = columns.find((c) => c.key === key);
          return !col || allowed.has(text(col.value(r)));
        }),
    );
    if (sort) {
      const col = columns.find((c) => c.key === sort.key);
      if (col) {
        const factor = sort.direction === "asc" ? 1 : -1;
        const sv = col.sortValue ?? col.value;
        list = [...list].sort((a, b) => factor * compare(sv(a), sv(b)));
      }
    }
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, columns, filters, sort, appliedSearch, serverSearch]);

  // ---- pagination ----
  const serverPaging = pagination?.mode === "server";
  const pageSizeProp = pagination?.pageSize ?? 0;
  const [pageSize, setPageSize] = useState(pageSizeProp);
  useEffect(() => {
    if (pageSizeProp) setPageSize(pageSizeProp);
  }, [pageSizeProp]);
  const [clientPage, setClientPage] = useState(0);
  const total = pagination && serverPaging ? (pagination.total ?? rows.length) : view.length;
  const pageCount = pagination && pageSize > 0 ? Math.max(1, Math.ceil(total / pageSize)) : 1;
  const page = pagination ? Math.max(0, Math.min(serverPaging ? (pagination.page ?? 0) : clientPage, pageCount - 1)) : 0;
  // A new search / filter / sort starts again on the first page.
  const viewSignature = `${appliedSearch}|${Object.keys(filters).join(",")}|${sort?.key}:${sort?.direction}`;
  const firstSignature = useRef(true);
  useEffect(() => {
    if (firstSignature.current) {
      firstSignature.current = false;
      return;
    }
    setClientPage(0);
  }, [viewSignature]);
  const goTo = (p: number, size = pageSize) => {
    const next = Math.max(0, Math.min(p, Math.max(1, Math.ceil(total / size)) - 1));
    if (!serverPaging) setClientPage(next);
    pagination?.onPageChange?.(next, size);
    scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  };
  const pageRows = useMemo(
    () => (pagination && !serverPaging && pageSize > 0 ? view.slice(page * pageSize, page * pageSize + pageSize) : view),
    [view, pagination, serverPaging, pageSize, page],
  );

  const viewKey = view.map(rowKey).join("\n");
  const onViewChangeRef = useRef(onViewChange);
  onViewChangeRef.current = onViewChange;
  useEffect(() => {
    onViewChangeRef.current?.(view);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewKey]);

  // Drop selections whose rows went away.
  useEffect(() => {
    const keys = new Set(rows.map(rowKey));
    setSelected((s) => {
      const next = new Set([...s].filter((k) => keys.has(k)));
      return next.size === s.size ? s : next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows]);

  const onSelectionChangeRef = useRef(onSelectionChange);
  onSelectionChangeRef.current = onSelectionChange;
  const selectedKey = [...selected].sort().join("\n");
  useEffect(() => {
    onSelectionChangeRef.current?.(rows.filter((r) => selected.has(rowKey(r))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedKey]);

  const clickRow = (row: R, e: React.MouseEvent) => {
    if (!selectable || isRowDisabled?.(row)) return;
    const key = rowKey(row);
    if (e.shiftKey && anchor.current) {
      const keys = pageRows.map(rowKey);
      const [a, b] = [keys.indexOf(anchor.current), keys.indexOf(key)].sort((x, y) => x - y);
      if (a >= 0) {
        const range = pageRows.slice(a, b + 1).filter((x) => !isRowDisabled?.(x));
        setSelected(new Set(range.map(rowKey)));
        return;
      }
    }
    anchor.current = key;
    if (e.ctrlKey || e.metaKey) {
      setSelected((s) => {
        const next = new Set(s);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      });
    } else setSelected(new Set([key]));
  };

  const cycleSort = (key: string) =>
    setSort((s) => (!s || s.key !== key ? { key, direction: "asc" } : s.direction === "asc" ? { key, direction: "desc" } : null));

  // Flatten rows, row details and (flat GroupRenderMode) group headers into one list, so it can be virtualised.
  const items = useMemo(() => {
    const out: Item<R>[] = [];
    const pushRow = (r: R) => {
      const key = rowKey(r);
      out.push({ kind: "row", row: r, key });
      if (rowDetails && expanded.has(key)) out.push({ kind: "details", row: r, key });
    };
    const walk = (list: R[], level: number, path: string) => {
      const col = columns.find((c) => c.key === groups[level]);
      if (!col) {
        list.forEach(pushRow);
        return;
      }
      const buckets = new Map<string, R[]>();
      for (const r of list) {
        const k = col.format ? col.format(col.value(r)) : text(col.value(r));
        (buckets.get(k) ?? buckets.set(k, []).get(k)!).push(r);
      }
      for (const k of [...buckets.keys()].sort(compare)) {
        const id = `${path}/${k}`;
        const closed = collapsedGroups.has(id);
        out.push({ kind: "group", id, level, label: col.header, value: k, closed });
        if (!closed) walk(buckets.get(k)!, level + 1, id);
      }
    };
    walk(pageRows, 0, "");
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageRows, groups, collapsedGroups, expanded, columns, rowDetails]);

  const virtual = items.length > VIRTUALIZE_FROM;
  const virtualizer = useVirtualizer({
    count: virtual ? items.length : 0,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => rowHeight,
    overscan: 12,
    getItemKey: (i) => {
      const it = items[i];
      return it.kind === "group" ? `g:${it.id}` : `${it.kind}:${it.key}`;
    },
  });

  const colCount = groups.length + visibleColumns.length + (rowDetails ? 1 : 0);
  const cellBorder = "border-b border-border/60";

  const renderItem = (it: Item<R>, index?: number) => {
    const measure = virtual ? { "data-index": index, ref: virtualizer.measureElement } : {};
    if (it.kind === "group") {
      return (
        <tr key={`g:${it.id}`} className="bg-muted/60" data-group={it.value} {...measure}>
          {Array.from({ length: it.level }, (_, i) => (
            <td key={i} className={cn("w-5", cellBorder)} />
          ))}
          <td colSpan={colCount - it.level} className={cn("px-2 py-1.5 text-left text-[12px] font-semibold text-foreground", cellBorder)}>
            <button
              className="mr-1 inline-flex h-5 w-5 items-center justify-center rounded text-muted-foreground hover:bg-accent"
              aria-expanded={!it.closed}
              onClick={() =>
                setCollapsedGroups((s) => {
                  const next = new Set(s);
                  if (next.has(it.id)) next.delete(it.id);
                  else next.add(it.id);
                  return next;
                })
              }
            >
              {it.closed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
            <span className="text-muted-foreground">{it.label}:</span> {it.value}
          </td>
        </tr>
      );
    }
    if (it.kind === "details") {
      return (
        <tr key={`d:${it.key}`} {...measure}>
          <td colSpan={colCount} className={cn("bg-muted/30 p-0", cellBorder)}>
            {rowDetails!(it.row)}
          </td>
        </tr>
      );
    }
    const r = it.row;
    const key = it.key;
    const isSelected = selected.has(key);
    const open = expanded.has(key);
    return (
      <tr
        key={key}
        className={cn(
          "group transition-colors",
          selectable && "cursor-default",
          isSelected ? "bg-primary/15 text-foreground shadow-[inset_3px_0_0_hsl(var(--primary))]" : "hover:bg-muted/50",
          rowClassName?.(r),
          isRowDisabled?.(r) && "text-muted-foreground opacity-60",
        )}
        aria-disabled={isRowDisabled?.(r) || undefined}
        aria-selected={selectable ? isSelected : undefined}
        onClick={(e) => clickRow(r, e)}
        // A right-click selects the row it lands on (unless it is already part of the selection), as RadGridView does.
        onContextMenu={() => {
          if (!selectable || selected.has(key) || isRowDisabled?.(r)) return;
          anchor.current = key;
          setSelected(new Set([key]));
        }}
        data-row={key}
        {...measure}
      >
        {groups.map((g) => (
          <td key={`g-${g}`} className={cn("w-5", cellBorder)} />
        ))}
        {rowDetails && (
          <td className={cn("w-[30px] text-center align-middle", cellBorder)}>
            <button
              title={rowDetailsTitle ?? t("DataGrid_Settings")}
              aria-label={rowDetailsTitle ?? t("DataGrid_Settings")}
              aria-expanded={open}
              className="inline-flex h-5 w-5 items-center justify-center rounded border border-border bg-background text-muted-foreground hover:border-primary hover:text-primary"
              onClick={(e) => {
                e.stopPropagation();
                setExpanded((s) => {
                  const next = new Set(s);
                  if (next.has(key)) next.delete(key);
                  else next.add(key);
                  return next;
                });
              }}
            >
              {open ? <Minus className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
            </button>
          </td>
        )}
        {visibleColumns.map((c) => {
          const v = c.value(r);
          return (
            <td
              key={c.key}
              className={cn(
                "px-2 py-1 align-middle",
                cellBorder,
                gridLines === "both" && "border-r",
                c.align === "left" ? "text-left" : c.align === "right" ? "text-right tabular-nums" : "text-center",
                cellClassName,
              )}
              style={{ width: c.width, height: rowHeight }}
              onDoubleClick={c.onCellDoubleClick ? () => c.onCellDoubleClick!(r) : undefined}
            >
              {c.render ? c.render(r) : c.format ? c.format(v) : text(v)}
            </td>
          );
        })}
      </tr>
    );
  };

  const virtualItems = virtual ? virtualizer.getVirtualItems() : [];
  const padTop = virtual && virtualItems.length ? virtualItems[0].start : 0;
  const padBottom = virtual && virtualItems.length ? virtualizer.getTotalSize() - virtualItems[virtualItems.length - 1].end : 0;

  // Toolbar / pager / busy overlay wrap the scrolling body; without them the body is the root (as before).
  const wrapped = !!(title || countSummary || search || toolbar || toolbarEnd || pagination || loading !== undefined);
  const shownFrom = total === 0 ? 0 : page * pageSize + 1;
  const shownTo = Math.min(total, page * pageSize + (serverPaging ? rows.length : pageRows.length));

  const body = (
    <div
      ref={scrollRef}
      className={cn(
        "relative flex min-h-0 flex-col overflow-auto bg-card text-[12.5px] text-card-foreground",
        wrapped ? "flex-1" : [variant === "card" && "rounded-lg border border-border shadow-sm", className],
      )}
      style={wrapped ? undefined : style}
      data-testid={wrapped ? undefined : testId}
    >
      {groupPanel && (
        <div
          className="sticky left-0 top-0 z-[2] flex min-h-[38px] shrink-0 flex-wrap items-center gap-1.5 border-b border-border bg-card px-2 py-1 text-xs text-muted-foreground"
          data-testid="group-panel"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            const key = e.dataTransfer.getData("text/x-enso-column");
            if (key && !groups.includes(key)) setGroups((g) => [...g, key]);
          }}
        >
          {groups.length === 0 && <span className="rounded-md border border-dashed border-border px-2 py-1">{t("DataGrid_GroupPanelHint")}</span>}
          {groups.map((g) => {
            const col = columns.find((c) => c.key === g);
            return (
              <span key={g} className="flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 font-medium text-primary">
                {col?.header}
                <button title={t("DataGrid_Remove")} className="ml-0.5 rounded-full p-0.5 hover:bg-primary/20" onClick={() => setGroups((x) => x.filter((k) => k !== g))}>
                  <X className="h-3 w-3" />
                </button>
              </span>
            );
          })}
        </div>
      )}
      <table className="w-full border-separate border-spacing-0">
        <thead className={cn("sticky z-[1] bg-muted", groupPanel ? "top-[38px]" : "top-0")}>
          <tr>
            {groups.map((g) => (
              <th key={`g-${g}`} className="w-5 border-b border-border bg-muted" />
            ))}
            {rowDetails && <th className="w-[30px] border-b border-border bg-muted" />}
            {visibleColumns.map((c) => {
              const sortable = c.sortable !== false;
              const filtered = !!filters[c.key];
              const sorted = sort?.key === c.key ? sort.direction : null;
              return (
                <th
                  key={c.key}
                  className={cn(
                    "relative select-none border-b border-border bg-muted px-2 py-2 align-middle text-[12px] font-semibold text-foreground",
                    gridLines === "both" && "border-r",
                    sortable && "cursor-pointer hover:text-primary",
                  )}
                  style={{
                    width: c.width,
                    minWidth: c.minWidth ?? c.width ?? defaultMinWidth,
                  }}
                  aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : undefined}
                  onClick={() => sortable && cycleSort(c.key)}
                  draggable={!!groupPanel && c.groupable !== false}
                  onDragStart={(e) => e.dataTransfer.setData("text/x-enso-column", c.key)}
                >
                  <div className="flex items-center justify-center gap-1 text-center">
                    <div className="flex flex-col items-center leading-tight">
                      <span>{c.header}</span>
                      {c.subHeader && <span className="text-[11px] font-medium text-muted-foreground">{c.subHeader}</span>}
                    </div>
                    {sortable &&
                      (sorted === "asc" ? (
                        <ArrowUp className="h-3 w-3 shrink-0 text-primary" />
                      ) : sorted === "desc" ? (
                        <ArrowDown className="h-3 w-3 shrink-0 text-primary" />
                      ) : (
                        <ChevronsUpDown className="h-3 w-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-40 [th:hover_&]:opacity-40" />
                      ))}
                    {c.filterable !== false && (
                      <button
                        title={t("DataGrid_ShowColumnFilter")}
                        className={cn("ml-auto shrink-0 rounded p-0.5 hover:bg-accent", filtered ? "text-primary" : "text-muted-foreground/60 hover:text-muted-foreground")}
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenFilter((f) => (f === c.key ? null : c.key));
                        }}
                      >
                        <Filter className="h-3 w-3" fill={filtered ? "currentColor" : "none"} />
                      </button>
                    )}
                  </div>
                  <Presence show={openFilter === c.key} from="top" className="absolute left-0 top-full z-20">
                    <DistinctFilter
                      values={Array.from(new Set(rows.map((r) => text(c.value(r))))).sort((a, b) => compare(a, b))}
                      format={c.format}
                      selected={filters[c.key]}
                      onApply={(set) => {
                        setFilters((f) => {
                          const next = { ...f };
                          if (set) next[c.key] = set;
                          else delete next[c.key];
                          return next;
                        });
                        setOpenFilter(null);
                      }}
                      onClose={() => setOpenFilter(null)}
                    />
                  </Presence>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {virtual ? (
            <>
              {padTop > 0 && (
                <tr aria-hidden>
                  <td colSpan={colCount} style={{ height: padTop, padding: 0 }} />
                </tr>
              )}
              {virtualItems.map((vi) => (
                <Fragment key={vi.key}>{renderItem(items[vi.index], vi.index)}</Fragment>
              ))}
              {padBottom > 0 && (
                <tr aria-hidden>
                  <td colSpan={colCount} style={{ height: padBottom, padding: 0 }} />
                </tr>
              )}
            </>
          ) : (
            items.map((it) => renderItem(it))
          )}
        </tbody>
      </table>
      {pageRows.length === 0 && !loading && <div className="flex flex-1 items-center justify-center p-6 text-xs text-muted-foreground">{emptyText ?? t("DataGrid_NoItemsToDisplay")}</div>}
    </div>
  );

  if (!wrapped) return body;
  return (
    <div
      className={cn("relative flex min-h-0 flex-col bg-card text-[12.5px] text-card-foreground", variant === "card" && "overflow-hidden rounded-lg border border-border shadow-sm", className)}
      style={style}
      data-testid={testId}
    >
      {(title || countSummary || search || toolbar || toolbarEnd) && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border px-2 py-1.5">
          {title && <span className="font-semibold text-foreground">{title}</span>}
          {countSummary && (
            <span className="text-xs text-muted-foreground" data-testid={testId ? `${testId}-count` : undefined}>
              ({t("DataGrid_ItemsCount")} <b className="font-semibold text-foreground">{total.toLocaleString()}</b>, {t("DataGrid_Selected")} <b className="font-semibold text-foreground">{selected.size}</b>)
            </span>
          )}
          {toolbar}
          {search && (
            <label className="relative ml-auto w-full max-w-[320px]">
              <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                type="search"
                aria-label={search.placeholder ?? t("Common_Search")}
                placeholder={search.placeholder ?? t("Common_Search")}
                className="ds-input h-7 w-full pl-7 text-xs"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
              />
            </label>
          )}
          {toolbarEnd && <div className={cn("flex items-center gap-1", !search && "ml-auto")}>{toolbarEnd}</div>}
        </div>
      )}
      {body}
      {pagination && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-border px-2 py-1.5 text-xs text-muted-foreground" data-testid={testId ? `${testId}-pager` : undefined}>
          <span className="tabular-nums">{t("DataGrid_Range", { from: shownFrom.toLocaleString(), to: shownTo.toLocaleString(), total: total.toLocaleString() })}</span>
          {pagination.pageSizes && (
            <select
              aria-label={t("DataGrid_RowsPerPage")}
              className="ds-input h-7 w-auto py-0 text-xs"
              value={pageSize}
              onChange={(e) => {
                const size = Number(e.target.value);
                setPageSize(size);
                goTo(0, size);
              }}
            >
              {pagination.pageSizes.map((n) => (
                <option key={n} value={n}>
                  {t("DataGrid_PerPage", { count: n })}
                </option>
              ))}
            </select>
          )}
          <span className="ml-auto flex items-center gap-0.5">
            <Button variant="ghost" size="icon-sm" title={t("DataGrid_FirstPage")} aria-label={t("DataGrid_FirstPage")} disabled={page === 0} onClick={() => goTo(0)}>
              <ChevronsLeft className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="icon-sm" title={t("DataGrid_PreviousPage")} aria-label={t("DataGrid_PreviousPage")} disabled={page === 0} onClick={() => goTo(page - 1)}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="px-1 tabular-nums">{t("DataGrid_PageOf", { page: page + 1, pages: pageCount })}</span>
            <Button variant="ghost" size="icon-sm" title={t("DataGrid_NextPage")} aria-label={t("DataGrid_NextPage")} disabled={page + 1 >= pageCount} onClick={() => goTo(page + 1)}>
              <ChevronRight className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="icon-sm" title={t("DataGrid_LastPage")} aria-label={t("DataGrid_LastPage")} disabled={page + 1 >= pageCount} onClick={() => goTo(pageCount - 1)}>
              <ChevronsRight className="h-4 w-4" />
            </Button>
          </span>
        </div>
      )}
      <Presence show={!!loading} className="absolute inset-0 z-[3] flex items-center justify-center bg-card/50 backdrop-blur-[1px]">
        <span className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" role="status" aria-label={t("Common_Loading")} />
      </Presence>
    </div>
  );
}

function DistinctFilter({
  values,
  format,
  selected,
  onApply,
  onClose,
}: {
  values: string[];
  format?: (v: unknown) => string;
  selected?: Set<string>;
  onApply: (set: Set<string> | null) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [checked, setChecked] = useState<Set<string>>(() => new Set(selected ?? values));
  const [search, setSearch] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const away = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [onClose]);
  const all = checked.size === values.length;
  const shown = search ? values.filter((v) => (format ? format(v) : v).toLowerCase().includes(search.toLowerCase())) : values;
  return (
    <div
      ref={ref}
      className="mt-1 w-[240px] rounded-lg border border-border bg-popover p-2 text-left text-[12px] font-normal text-popover-foreground shadow-xl"
      onClick={(e) => e.stopPropagation()}
      draggable={false}
      onDragStart={(e) => e.preventDefault()}
    >
      {values.length > 8 && (
        <input
          className="ds-input mb-1.5 h-7 w-full text-xs"
          placeholder={t("Common_Search")}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          autoFocus
        />
      )}
      <label className="flex cursor-pointer items-center gap-2 rounded px-1 py-1 font-medium hover:bg-accent">
        <input type="checkbox" className="accent-primary" checked={all} onChange={() => setChecked(all ? new Set() : new Set(values))} />
        <span>{t("DataGrid_SelectAll")}</span>
      </label>
      <div className="my-1 max-h-[220px] overflow-auto border-y border-border py-1">
        {shown.map((v) => (
          <label key={v} className="flex cursor-pointer items-center gap-2 rounded px-1 py-0.5 hover:bg-accent">
            <input
              type="checkbox"
              className="accent-primary"
              checked={checked.has(v)}
              onChange={() =>
                setChecked((s) => {
                  const next = new Set(s);
                  if (next.has(v)) next.delete(v);
                  else next.add(v);
                  return next;
                })
              }
            />
            <span className="truncate">{v === "" ? t("DataGrid_Empty") : format ? format(v) : v}</span>
          </label>
        ))}
      </div>
      <div className="flex justify-end gap-2 pt-1">
        <Button variant="ghost" size="xs" onClick={() => onApply(null)}>
          {t("DataGrid_ClearFilter")}
        </Button>
        <Button size="xs" onClick={() => onApply(all ? null : checked)}>
          {t("DataGrid_Filter")}
        </Button>
      </div>
    </div>
  );
}
