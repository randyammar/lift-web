import type { CSSProperties, ReactNode } from "react";
import { cn } from "@ds/utils/cn";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./table";

export type SimpleTableColumn = {
  header?: ReactNode;
  /** Share of the width (like a grid "fr"); hidden columns are left out and the rest share the width. Default 1. */
  weight?: number;
  /** Leaves the column out entirely (header and cells). */
  hidden?: boolean;
  /** Header tooltip. */
  title?: string;
  headerClassName?: string;
  headerStyle?: CSSProperties;
  cellClassName?: string;
};

export type SimpleTableRow = { key: string; cells: ReactNode[]; className?: string };

/**
 * A compact read-out table on the design-system Table: one header row whose rule runs the full width, columns sized
 * by proportion (table-fixed), and rows of arbitrary cells (labels, live values, dropdowns). Used for the lift
 * views' parameter / constraint tables instead of hand-built grids, so headers and columns always line up.
 */
export function SimpleTable({
  columns,
  rows,
  className,
  testId,
}: {
  columns: SimpleTableColumn[];
  rows: SimpleTableRow[];
  className?: string;
  testId?: string;
}) {
  const visible = columns.map((c, i) => ({ c, i })).filter(({ c }) => !c.hidden);
  const total = visible.reduce((sum, { c }) => sum + (c.weight ?? 1), 0);
  return (
    <div data-testid={testId}>
      <Table className={cn("table-fixed text-[12px] text-foreground", className)}>
        <colgroup>
          {visible.map(({ c, i }) => (
            <col key={i} style={{ width: `${((c.weight ?? 1) / total) * 100}%` }} />
          ))}
        </colgroup>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            {visible.map(({ c, i }) => (
              <TableHead
                key={i}
                title={c.title}
                style={c.headerStyle}
                className={cn("h-8 px-1.5 align-bottom pb-1 text-[12px] font-semibold leading-tight text-foreground", c.headerClassName)}
              >
                {c.header ?? ""}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.key} className={r.className}>
              {visible.map(({ c, i }) => (
                <TableCell key={i} className={cn("px-1.5 py-0.5", c.cellClassName)}>
                  {r.cells[i] ?? null}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
