import { tokenColor } from "@ds/theme/tokens";
import { formatDate } from "@/enso/dotnetFormat";
import type { Asset } from "@/enso/types";
import { AssetTypes, isSupportedWell, type AssetRelationship } from "../../common/assets";
import { WELL_STATUS } from "../../gis/markerKinds";
import { tx } from "@/lib/i18n";

/** SupportedRegionTypes: the tree's node types; the root is a REGION. */
export const REGION_TYPES: number[] = [AssetTypes.REGION, AssetTypes.FIELD, AssetTypes.OPERATOR, AssetTypes.GATHERING_CENTER];

export type WellRow = {
  name: string;
  displayName: string;
  producingMethod: string;
  gatheringCenter: string;
  /** -1 = UNKNOWN */
  oilRate: number;
  /** ProductionAlarm; -1 by default (UNKNOWN in StatusDataScheme) */
  status: number;
  /** null = DateTime.MinValue (the cell is collapsed) */
  timeStamp: Date | null;
};

export type TreeNode<W = WellRow> = {
  asset: Asset;
  children: TreeNode<W>[];
  parent: TreeNode<W> | null;
  directWells: W[];
};

/** AssetTreeNode.Wells: a leaf's own wells, otherwise every child's (a node with child nodes drops its direct wells). */
export function nodeWells<W>(node: TreeNode<W>): W[] {
  return node.children.length ? node.children.flatMap(nodeWells) : node.directWells;
}

/** AssetTreeNode.GetPath order for search: depth-first. */
export function* walk<W>(nodes: TreeNode<W>[]): Generator<TreeNode<W>> {
  for (const n of nodes) {
    yield n;
    yield* walk(n.children);
  }
}

export const producingMethod = (typeId: number) =>
  typeId === AssetTypes.ESP_WELL ? "ESP" : typeId === AssetTypes.SRP_WELL ? "SRP" : typeId === AssetTypes.NATURAL_FLOW_WELL ? "Natural Flow" : "";

/**
 * LoadAssetTreeHierarchy / AddChildAssetsRecursively: from each top-level relationship whose parent is a
 * REGION, region-type assets become nodes (once per parent) and supported wells become rows of their parent.
 */
export function buildTree<W>(assets: Asset[], relationships: AssetRelationship[], makeWell: (a: Asset) => W): TreeNode<W>[] {
  const byId = new Map(assets.map((a) => [a.id, a]));
  const roots: TreeNode<W>[] = [];
  const add = (asset: Asset, parent: TreeNode<W> | null, siblings: TreeNode<W>[], depth: number) => {
    if (depth > 50) return;
    if (REGION_TYPES.includes(asset.assetTypeId)) {
      if (siblings.some((t) => t.asset.name === asset.name)) return;
      const node: TreeNode<W> = {
        asset,
        children: [],
        parent,
        directWells: [],
      };
      for (const r of relationships) {
        if (r.parentAssetId !== asset.id) continue;
        const child = byId.get(r.childAssetId);
        if (child) add(child, node, node.children, depth + 1);
      }
      siblings.push(node);
    } else if (isSupportedWell(asset.assetTypeId) && parent) {
      // Added to parentNode.Wells: kept only while the parent has no child nodes yet.
      if (!parent.children.length) parent.directWells.push(makeWell(asset));
    }
  };
  for (const r of relationships) {
    if (r.parentRelationshipId !== 0) continue;
    const a = byId.get(r.parentAssetId);
    if (a && a.assetTypeId === AssetTypes.REGION) add(a, null, roots, 0);
  }
  return roots;
}

export const statusDisplay = (s: number) => tx(WELL_STATUS[s]?.label ?? "Gis_UNKNOWN");
export const statusDescription = (s: number) => tx(WELL_STATUS[s]?.tooltip ?? "");
/** StatusColor: the status token's colour, the text colour when unknown. */
export function statusColor(s: number): string {
  const t = WELL_STATUS[s]?.token;
  return t ? tokenColor(t) : tokenColor("foreground");
}
/** OilRateDisplay: "UNKNOWN" for -1, else "0.00". */
export const oilRateDisplay = (v: number) => (v === -1 ? "UNKNOWN" : v.toFixed(2));

/** Convert.ToInt32(double): round half to even. */
export function toInt32(v: unknown): number {
  if (typeof v === "boolean") return v ? 1 : 0;
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) return -1;
  const f = Math.floor(n);
  const diff = n - f;
  if (diff > 0.5) return f + 1;
  if (diff < 0.5) return f;
  return f % 2 === 0 ? f : f + 1;
}

/** GetSelectedTimeDisplay: "dddd, dd MMMM, hh:mm tt" (en-US). */
export const longTime = (d: Date) => formatDate(d, "dddd, dd MMMM, hh:mm tt");

/** The five time options (Now, 12 hours ago, Yesterday, 2 days ago, Custom). */
export function selectedTime(index: number, now: Date, custom: Date): Date {
  if (index === 1) return new Date(now.getTime() - 12 * 3600000);
  if (index === 2) return new Date(now.getTime() - 24 * 3600000);
  if (index === 3) return new Date(now.getTime() - 48 * 3600000);
  if (index === 4) return custom;
  return now;
}

export type Shift = {
  name: string;
  displayName: string;
  start: Date;
  end: Date;
};

/** BuildShiftsLift: the current shift (start → now) and NumberOfShifts - 1 previous ones; none if the start time doesn't parse. */
export function buildShifts(firstShiftStartTime: string | null | undefined, shiftHours: number, count: number, now = new Date()): Shift[] {
  const t = firstShiftStartTime ?? "";
  const hours = Number.parseInt(t.substring(0, 2), 10);
  const minutes = Number.parseInt(t.substring(2, 4), 10);
  if (t.length < 4 || Number.isNaN(hours) || Number.isNaN(minutes)) return [];
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const first = new Date(startOfDay.getTime() + hours * 3600000 + minutes * 60000);
  const step = shiftHours * 3600000;
  if (!(step > 0)) return [];
  let n = 1;
  let loop = first.getTime() + step;
  while (loop < now.getTime()) {
    n++;
    loop += step;
  }
  let start = new Date(first.getTime() + (n - 1) * step);
  const shifts: Shift[] = [{ name: "Current", displayName: "Current Shift", start, end: now }];
  for (let i = 1; i < count; i++) {
    const prev = new Date(start.getTime() - step);
    shifts.push({
      name: `PreviousShift${i}`,
      displayName: `Previous Shift ${i}`,
      start: prev,
      end: start,
    });
    start = prev;
  }
  return shifts;
}
