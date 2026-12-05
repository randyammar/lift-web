import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { cn } from "@ds/utils/cn";
import { VectorIcon } from "@/shell/frameContext";
import { nodeWells, walk, type TreeNode } from "./wellStatusModel";
import { useTranslation } from "react-i18next";

/** Expands `node` (optionally) and every ancestor (SelectAssetRecursively / RadTreeView.GetItemByPath). */
export function withPathExpanded<W>(expanded: Set<TreeNode<W>>, node: TreeNode<W>, includeSelf = true): Set<TreeNode<W>> {
  const next = new Set(expanded);
  for (let c: TreeNode<W> | null = includeSelf ? node : node.parent; c; c = c.parent) next.add(c);
  return next;
}

/**
 * The WellStatusView / RealTimeWellView asset tree: a lined RadTreeView of the region nodes ("Display
 * Name (wells)") and the "Enter asset name to search..." box below it (Enter selects the first node, depth
 * first, whose lower-cased name or display name contains the text as typed).
 */
export function AssetTree<W>({
  nodes,
  selected,
  onSelect,
  expanded,
  onExpandedChange,
  busy,
}: {
  nodes: TreeNode<W>[];
  selected: TreeNode<W> | null;
  onSelect: (n: TreeNode<W>) => void;
  expanded: Set<TreeNode<W>>;
  onExpandedChange: (e: Set<TreeNode<W>>) => void;
  busy?: boolean;
}) {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const [focused, setFocused] = useState(false);

  const toggle = (n: TreeNode<W>) => {
    const next = new Set(expanded);
    if (next.has(n)) next.delete(n);
    else next.add(n);
    onExpandedChange(next);
  };
  const find = (text: string) => {
    for (const n of walk(nodes)) {
      if (n.asset.name.toLowerCase().includes(text) || (n.asset.displayName ?? "").toLowerCase().includes(text)) {
        onSelect(n);
        onExpandedChange(withPathExpanded(expanded, n, false));
        requestAnimationFrame(() => document.querySelector(`[data-tree-node="${CSS.escape(n.asset.name)}"]`)?.scrollIntoView({ block: "nearest" }));
        return;
      }
    }
  };

  const renderNode = (n: TreeNode<W>) => {
    const open = expanded.has(n);
    return (
      <li key={n.asset.id} role="treeitem" aria-expanded={n.children.length ? open : undefined} aria-selected={selected === n}>
        <div className="flex items-center" data-tree-node={n.asset.name}>
          {n.children.length ? (
            <button className="mr-0.5 text-muted-foreground" aria-label={open ? "Collapse" : "Expand"} onClick={() => toggle(n)}>
              {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            </button>
          ) : (
            <span className="mr-0.5 inline-block w-3.5 border-b border-dotted border-border" />
          )}
          <button
            className={cn("flex items-center whitespace-nowrap px-1 py-0.5", selected === n ? "bg-primary text-primary-foreground" : "hover:bg-accent")}
            onClick={() => onSelect(n)}
            onDoubleClick={() => toggle(n)}
          >
            <span>{n.asset.displayName ?? n.asset.name}</span>
            <span className="ml-[5px]">({nodeWells(n).length})</span>
          </button>
        </div>
        {open && n.children.length > 0 && <ul className="ml-[7px] border-l border-dotted border-border pl-2.5">{n.children.map(renderNode)}</ul>}
      </li>
    );
  };

  return (
    <div className="relative flex h-full min-h-0 flex-col">
      <ul className="m-2.5 mb-0 min-h-0 flex-1 overflow-auto text-[12px]" role="tree" data-testid="asset-tree">
        {nodes.map(renderNode)}
      </ul>
      <div className="relative m-[5px] h-[25px]">
        <input
          aria-label={t("Common_SearchAssets")}
          className="ds-input h-7 text-xs h-full w-full"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyDown={(e) => e.key === "Enter" && find(search)}
        />
        {!search && !focused && (
          <span className="pointer-events-none absolute left-[5px] top-1/2 -translate-y-1/2 italic text-muted-foreground">{t("Overview_EnterAssetNameToSearch")}</span>
        )}
        <VectorIcon name="FindIcon" size={16} className="pointer-events-none absolute right-[5px] top-1/2 -translate-y-1/2 opacity-80" />
      </div>
      {busy && <div className="absolute inset-0 flex items-center justify-center bg-card/60 font-semibold">{t("Loading")}</div>}
    </div>
  );
}
