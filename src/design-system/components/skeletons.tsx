import type { ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Skeleton } from "@ds/components/skeleton";

const CONTENT_TRANSITION = { duration: 0.35, ease: [0.22, 1, 0.36, 1] as const };
const SKELETON_TRANSITION = { duration: 0.2 };

/** Animated crossfade between a shape-matched skeleton and the real content, so loading never
 *  pops — reused across dashboard widgets and the Inspections screens alike. */
export function FadeSwap({
  loading,
  skeleton,
  children,
  className = '',
}: {
  loading: boolean;
  skeleton: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <AnimatePresence mode="wait" initial={false}>
      {loading ? (
        <motion.div key="skeleton" className={className} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={SKELETON_TRANSITION}>
          {skeleton}
        </motion.div>
      ) : (
        <motion.div key="content" className={className} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={CONTENT_TRANSITION}>
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Small inline placeholder for a header "right" stat value (e.g. a bold number/label). */
export function SkeletonInline({ width = "w-16" }: { width?: string }) {
  return <Skeleton className={`h-5 ${width} rounded`} />;
}

/** Chevron–label–chevron placeholder for a MonthPager-style footer. */
export function SkeletonFooterPager() {
  return (
    <div className="flex items-center gap-4">
      <Skeleton className="h-5 w-5 rounded" />
      <Skeleton className="h-4 w-28 rounded" />
      <Skeleton className="h-5 w-5 rounded" />
    </div>
  );
}

/** Bar/line-chart-shaped placeholder — varying-height bars on a baseline, not a flat block. */
export function SkeletonChart() {
  const heights = [55, 80, 40, 95, 65, 30, 70];
  return (
    <div className="flex h-full w-full items-end gap-3 px-2 pb-6">
      {heights.map((h, i) => (
        <Skeleton key={i} className="flex-1 rounded-t-md" style={{ height: `${h}%` }} />
      ))}
    </div>
  );
}

/** Total line + segmented bar + N legend rows — matches breakdown-list widgets
 *  (DefectsByType/DefectsByComponent's Top-5 view, TowerDetails' Top 5 Defects by Type). */
export function SkeletonBreakdownList({ rows = 5 }: { rows?: number }) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <Skeleton className="h-4 w-28 rounded" />
        <Skeleton className="h-5 w-12 rounded" />
      </div>
      <Skeleton className="mb-4 h-3 w-full rounded-full" />
      <ul className="space-y-2.5">
        {Array.from({ length: rows }).map((_, i) => (
          <li key={i} className="flex items-center justify-between">
            <span className="flex min-w-0 flex-1 items-center gap-2">
              <Skeleton className="h-2.5 w-2.5 shrink-0 rounded-full" />
              <Skeleton className="h-4 rounded" style={{ width: `${55 - i * 6}%` }} />
            </span>
            <Skeleton className="h-4 w-10 rounded" />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Header row + N body rows — matches table-shaped views (widget tables, TowerList, All Components grid). */
export function SkeletonTable({ rows = 4, columns = 2 }: { rows?: number; columns?: number }) {
  return (
    <div className="overflow-hidden rounded-lg border border-border">
      <div className="flex items-center gap-4 bg-muted/60 px-3 py-2.5">
        {Array.from({ length: columns }).map((_, i) => (
          <Skeleton key={i} className={`h-3 rounded ${i === 0 ? "flex-1" : "w-16"}`} />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="flex items-center gap-4 border-t border-border px-3 py-2.5">
          {Array.from({ length: columns }).map((_, c) => (
            <Skeleton key={c} className={`h-4 rounded ${c === 0 ? "flex-1" : "w-16"}`} />
          ))}
        </div>
      ))}
    </div>
  );
}

/** N stacked rows (title line + meta line) — matches list widgets (MaintenancePriority). */
export function SkeletonListRows({ rows = 5 }: { rows?: number }) {
  return (
    <ul className="divide-y divide-border">
      {Array.from({ length: rows }).map((_, i) => (
        <li key={i} className="px-4 py-3">
          <Skeleton className="mb-2 h-4 rounded" style={{ width: `${65 - i * 5}%` }} />
          <div className="flex items-center justify-between">
            <Skeleton className="h-3.5 w-24 rounded" />
            <Skeleton className="h-3.5 w-12 rounded" />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Bespoke shape for CurrentInspectionsSummaryWidget: totals line, pass/fail + severity tiles,
 *  bottom summary row — mirrors that widget's actual multi-part layout instead of one block. */
export function SkeletonStatTiles() {
  return (
    <div className="flex h-full flex-col">
      <div className="mb-4 flex items-center gap-4">
        <Skeleton className="h-4 w-24 rounded" />
        <Skeleton className="h-4 w-32 rounded" />
      </div>
      <div className="flex items-stretch gap-3">
        <div className="flex flex-1 items-center justify-around rounded-lg border border-border p-3">
          <div className="flex flex-col items-center gap-1">
            <Skeleton className="h-7 w-7 rounded-full" />
            <Skeleton className="h-5 w-6 rounded" />
            <Skeleton className="h-2.5 w-8 rounded" />
          </div>
          <div className="flex flex-col items-center gap-1">
            <Skeleton className="h-7 w-7 rounded-full" />
            <Skeleton className="h-5 w-6 rounded" />
            <Skeleton className="h-2.5 w-8 rounded" />
          </div>
        </div>
        <div className="flex flex-[1.2] flex-col justify-center gap-1.5 rounded-lg border border-border p-2">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-6 w-full rounded-md" />
          ))}
        </div>
      </div>
      <div className="mt-auto flex items-center justify-between border-t border-border/50 pt-3">
        <Skeleton className="h-4 w-28 rounded" />
        <Skeleton className="h-4 w-16 rounded" />
      </div>
    </div>
  );
}

/** Grid of icon+label cards — matches thumbnail/folder grids (image gallery, inspection gallery panel). */
export function SkeletonCardGrid({ items = 6, cols = "grid-cols-2 sm:grid-cols-3 md:grid-cols-4" }: { items?: number; cols?: string }) {
  return (
    <div className={`grid gap-3 ${cols}`}>
      {Array.from({ length: items }).map((_, i) => (
        <div key={i} className="flex flex-col items-center gap-1.5 rounded-md border border-border p-2">
          <Skeleton className="h-16 w-16 rounded-lg" />
          <Skeleton className="h-3 w-full rounded" />
        </div>
      ))}
    </div>
  );
}

/** Rounded map area with a couple of scattered pin-shaped placeholders and a corner control. */
export function SkeletonMap() {
  return (
    <div className="relative h-full w-full overflow-hidden rounded-md border border-border bg-muted/30">
      <Skeleton className="absolute left-[28%] top-[35%] h-6 w-6 rounded-full" />
      <Skeleton className="absolute left-[55%] top-[55%] h-6 w-6 rounded-full" />
      <Skeleton className="absolute left-[70%] top-[30%] h-6 w-6 rounded-full" />
      <Skeleton className="absolute end-2 top-2 h-8 w-[110px] rounded-md" />
    </div>
  );
}

/** N label/value rows — matches key-fact panels (TowerDetails' left info column). */
export function SkeletonInfoRows({ rows = 6 }: { rows?: number }) {
  return (
    <div className="space-y-2.5">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center justify-between gap-2">
          <Skeleton className="h-3.5 w-24 rounded" />
          <Skeleton className="h-3.5 w-20 rounded" />
        </div>
      ))}
    </div>
  );
}

/** N small square tiles in a row — matches severity/status icon-tile rows. */
export function SkeletonTiles({ count = 3 }: { count?: number }) {
  return (
    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}>
      {Array.from({ length: count }).map((_, i) => (
        <Skeleton key={i} className="h-14 rounded-md" />
      ))}
    </div>
  );
}

/** Whole-view placeholder while a lazy view loads: toolbar, a row of tiles and a table-shaped body. */
export function SkeletonView({ label = "Loading..." }: { label?: string }) {
  return (
    <div className="flex h-full w-full flex-col gap-4 p-4" role="status" aria-label={label}>
      <span className="sr-only">{label}</span>
      <div className="flex items-center gap-3">
        <Skeleton className="h-8 w-48 rounded-md" />
        <Skeleton className="h-8 w-28 rounded-md" />
        <div className="flex-1" />
        <Skeleton className="h-8 w-8 rounded-md" />
        <Skeleton className="h-8 w-8 rounded-md" />
      </div>
      <SkeletonTiles count={4} />
      <div className="min-h-0 flex-1">
        <SkeletonTable rows={8} columns={5} />
      </div>
    </div>
  );
}
