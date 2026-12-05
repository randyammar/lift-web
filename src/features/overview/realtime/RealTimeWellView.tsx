import { useEffect, useMemo, useState } from "react";
import { apiPost, downloadAuthedPost } from "@/lib/api";
import { useMappings, useTagDescriptions, useTagValues } from "@/enso/hooks";
import { useEnsoShellActions } from "@/enso/context";
import { getDeviceAndTagName, replaceDeviceNameInTag } from "@/enso/tagHelper";
import type { Asset, TagValue } from "@/enso/types";
import { DataGrid, type DataGridColumn } from "@ds/components/data-grid";
import { ExportButton } from "@/components/enso/ExportButton";
import { AlertDialog } from "@ds/components/dialogs";
import { AlarmsViewer } from "@/features/alarms/AlarmsViewer";
import { selection } from "@/shell/selection";
import { VectorIcon } from "@/shell/frameContext";
import { AssetTypes, isSupportedWell, useAssetRelationships, useAssets, type AssetRelationship } from "../../common/assets";
import { OVERVIEW_VARS, OVERVIEW_VARS_GUID } from "../overviewVariables";
import { AssetTree, withPathExpanded } from "../wellstatus/AssetTree";
import { buildTree, nodeWells, walk, type TreeNode } from "../wellstatus/wellStatusModel";
import { useTranslation } from "react-i18next";

type RtWell = {
  key: string;
  display: string;
  type: string;
  gatheringCenter: string;
  tags: Record<string, string>;
};

/** RealTimeViewColumnTags: ";"-separated template tags, trimmed. */
export function parseRealTimeTags(defaultValue: string | null | undefined): string[] {
  if (!defaultValue?.trim()) return [];
  return defaultValue.split(";").map((t) => t.trim());
}

/**
 * GetCorrespondingAsset: the configured tag's device, when it is one of the user's assets, maps to the well
 * itself (same asset type) or to the well's child of that device's type (e.g. its ESP or motor).
 */
export function correspondingAsset(assets: Asset[], relationships: AssetRelationship[], well: Asset, configuredDevice: string): Asset | null {
  const configured = assets.find((a) => a.name === configuredDevice);
  if (!configured) return null;
  if (configured.assetTypeId === well.assetTypeId) return well;
  for (const r of relationships) {
    if (r.parentAssetId !== well.id) continue;
    const child = assets.find((a) => a.id === r.childAssetId);
    if (child && child.assetTypeId === configured.assetTypeId) return child;
  }
  return null;
}

/**
 * Enso.Sole.Lift.Overview.UI.RealTimeView.RealTimeWellView ("RealTime Well Summary"): the region tree, the
 * selected node's wells with Type / Gathering Center and each RealTimeViewColumnTags point (its live
 * DisplayValue, "-" when the well has no such point), groupable, PDF / Excel export, and the triggered
 * alarms below.
 */
export default function RealTimeWellView() {
  const { t: tr } = useTranslation();
  const { data: assets } = useAssets();
  const { data: relationships } = useAssetRelationships();
  const { data: mappings } = useMappings(OVERVIEW_VARS_GUID);
  const actions = useEnsoShellActions();

  const cfg = useMemo(() => {
    const m = (name: string) => mappings?.find((x) => x.variableName === name);
    return {
      tags: parseRealTimeTags(m(OVERVIEW_VARS.RealTimeViewColumnTags)?.defaultValue),
      producingType: m(OVERVIEW_VARS.ProducingMethod)?.tagName ?? "",
      gathering: m(OVERVIEW_VARS.WellGatheringCenter)?.tagName ?? "",
    };
  }, [mappings]);

  const [tree, setTree] = useState<TreeNode<RtWell>[] | null>(null);
  const [selectedNode, setSelectedNode] = useState<TreeNode<RtWell> | null>(null);
  const [expanded, setExpanded] = useState<Set<TreeNode<RtWell>>>(new Set());
  const [busy, setBusy] = useState(true);

  // Initialize: GetMappings, LoadAssetTreeHierarchy (Type / Gathering Center read once), LoadSelectedAssetFromDataCenter.
  useEffect(() => {
    if (!assets || !relationships || !mappings) return;
    let cancelled = false;
    (async () => {
      setBusy(true);
      const wells = assets.filter((a) => isSupportedWell(a.assetTypeId));
      const fixed = wells
        .flatMap((w) => [replaceDeviceNameInTag(cfg.producingType, w.name), replaceDeviceNameInTag(cfg.gathering, w.name)])
        .filter((t) => t && t.includes("."));
      const values: Record<string, TagValue> = {};
      for (let i = 0; i < fixed.length; i += 5000) {
        const part = fixed.slice(i, i + 5000);
        const got = (await apiPost("/api/tags/values", { tags: part }).catch(() => [])) as TagValue[];
        for (const v of got) if (v.v !== undefined) values[v.t] = v;
      }
      if (cancelled) return;
      const str = (v: unknown) => (v === null || v === undefined ? null : Array.isArray(v) ? "System.String[]" : String(v));
      const nodes = buildTree<RtWell>(assets, relationships, (w) => {
        const tags: Record<string, string> = {};
        for (const full of cfg.tags) {
          const [device, point] = getDeviceAndTagName(full);
          const target = correspondingAsset(assets, relationships, w, device);
          tags[point] = replaceDeviceNameInTag(full, target?.name ?? w.name);
        }
        const producing = values[replaceDeviceNameInTag(cfg.producingType, w.name)];
        const gathering = values[replaceDeviceNameInTag(cfg.gathering, w.name)];
        return {
          key: w.name,
          display: w.displayName ?? w.name,
          type: (producing && str(producing.v)) ?? w.assetType ?? "",
          gatheringCenter: (gathering && str(gathering.v)) ?? "Unknown",
          tags,
        };
      });
      setTree(nodes);
      const first = nodes[0] ?? null;
      setSelectedNode(first);
      setExpanded(new Set(first ? [first] : []));
      const last = selection.get()[selection.get().length - 1];
      const lastAsset = last ? assets.find((a) => a.name === last) : undefined;
      let target: string | null = null;
      if (lastAsset?.assetTypeId === AssetTypes.FIELD) target = lastAsset.name;
      else if (lastAsset && isSupportedWell(lastAsset.assetTypeId)) {
        const rel = relationships.find((r) => r.childAssetId === lastAsset.id);
        const parent = rel ? assets.find((a) => a.id === rel.parentAssetId) : undefined;
        if (parent) {
          target = parent.name;
          if (!selection.get().includes(parent.name)) selection.set([...selection.get(), parent.name]);
        }
      }
      if (target) {
        // SelectField walks every node, so the last node of that name wins.
        let found: TreeNode<RtWell> | null = null;
        for (const n of walk(nodes)) if (n.asset.name === target) found = n;
        if (found) {
          setSelectedNode(found);
          setExpanded((e) => withPathExpanded(e, found!));
        }
      }
      setBusy(false);
    })().catch(() => setBusy(false));
    return () => {
      cancelled = true;
    };
  }, [assets, relationships, mappings, cfg]);

  const rows = useMemo(() => (selectedNode ? nodeWells(selectedNode).map((w, i) => ({ ...w, uid: `${w.key}#${i}` })) : []), [selectedNode]);
  const points = useMemo(() => cfg.tags.map((t) => getDeviceAndTagName(t)[1]).filter((p, i, a) => a.indexOf(p) === i), [cfg.tags]);
  const rowTags = useMemo(() => rows.flatMap((r) => Object.values(r.tags)), [rows]);
  const live = useTagValues(rowTags);
  const { data: known } = useTagDescriptions(rowTags);
  // OnAutoGeneratingColumn: "{point} ({unit})" from the first point found with that name.
  const headerTags = useMemo(
    () => points.map((p) => rows.map((r) => r.tags[p]).find(Boolean) ?? cfg.tags.find((t) => getDeviceAndTagName(t)[1] === p) ?? ""),
    [points, rows, cfg.tags],
  );
  const { data: headerDescriptions } = useTagDescriptions(headerTags);

  const display = (r: RtWell, p: string) => {
    const t = r.tags[p];
    if (!known[t]) return "-";
    return live[t]?.d ?? "";
  };
  const selectWell = (name: string) => {
    if (!selection.get().includes(name)) selection.set([...selection.get(), name]);
  };

  const columns: DataGridColumn<RtWell>[] = [
    {
      key: "ActionColumn",
      header: tr("Common_Actions"),
      sortable: false,
      filterable: false,
      groupable: false,
      value: () => "",
      render: (r) => (
        <div className="flex items-center">
          <button
            title={tr("Overview_ViewWellProperties")}
            className="invisible opacity-80 hover:opacity-100 hover:drop-shadow group-hover:visible"
            onClick={() => {
              selectWell(r.key);
              actions.openAssetProperties?.(r.key);
            }}
          >
            <VectorIcon name="DataCenterIcon" size={18} />
          </button>
          <button
            title={tr("Overview_ViewWellAlarms")}
            className="invisible ml-[3px] opacity-80 hover:opacity-100 hover:drop-shadow group-hover:visible"
            onClick={() => {
              selectWell(r.key);
              actions.openAssetAlarms?.(r.key);
            }}
          >
            <VectorIcon name="AlarmIcon" size={18} />
          </button>
        </div>
      ),
    },
    { key: "WellKey", header: tr("Overview_WellKey"), hidden: true, value: (r) => r.key },
    {
      key: "Well",
      header: tr("Overview_Well"),
      minWidth: 100,
      align: "left",
      value: (r) => r.display,
      render: (r) => <span className="font-bold">{r.display}</span>,
    },
    { key: "Type", header: tr("Overview_Type"), align: "left", value: (r) => r.type },
    {
      key: "GatheringCenter",
      header: tr("Overview_GatheringCenter"),
      align: "left",
      value: (r) => r.gatheringCenter,
    },
    ...points.map<DataGridColumn<RtWell>>((p, i) => {
      const d = headerDescriptions[headerTags[i]];
      return {
        key: `tag:${p}`,
        header: d ? (d.unit?.trim() ? `${p} (${d.unit})` : p) : p,
        align: "left",
        filterable: false,
        groupable: false,
        value: (r) => display(r, p),
        sortValue: (r) => {
          const v = live[r.tags[p]]?.v;
          return typeof v === "number" || typeof v === "string" ? v : null;
        },
      };
    }),
  ];

  const [view, setView] = useState<RtWell[]>([]);
  const [alert, setAlert] = useState<string | null>(null);
  const exportGrid = (format: "pdf" | "xlsx") => {
    const visible = columns.filter((c) => !c.hidden);
    const body = {
      fileName: "RealTime Well Summary",
      exportDefaultStyles: format === "pdf",
      columns: visible.map((c) => ({
        header: String(c.header),
        type: c.key === "ActionColumn" ? "none" : "string",
      })),
      rows: view.map((r) => visible.map((c) => (c.key === "ActionColumn" ? null : String(c.value(r) ?? "")))),
    };
    downloadAuthedPost(`/api/export/grid/${format}`, body, `RealTime Well Summary.${format}`).catch(() =>
      setAlert(format === "pdf" ? "Failed to generate PDF document" : "Failed to generate xlsx document"),
    );
  };

  return (
    <div className="grid h-full grid-rows-[1.5fr_5px_1fr] text-foreground" data-testid="realtime-summary">
      <div className="grid min-h-0 grid-cols-[0.175fr_5px_1fr] border-t border-border bg-card shadow-sm">
        <div className="my-px min-h-0 border-r-[0.5px] border-border bg-card">
          <AssetTree nodes={tree ?? []} selected={selectedNode} onSelect={setSelectedNode} expanded={expanded} onExpandedChange={setExpanded} busy={busy} />
        </div>
        <div />
        <div className="my-px flex min-h-0 flex-col">
          <DataGrid search
            rows={rows}
            columns={columns}
            rowKey={(r) => r.uid}
            groupPanel
            onViewChange={setView}
            className="min-h-0 flex-1 border-0"
            testId="realtime-grid"
          />
          <div className="flex justify-end gap-2.5 border-t border-border p-2.5">
            <ExportButton icon="ExcelFileIcon" title={tr("Overview_ExportRealTimeWellsSummaryAs")} onClick={() => exportGrid("xlsx")} />
            <ExportButton icon="PdfFileIcon" title={tr("Overview_ExportRealTimeWellsSummaryAs2")} onClick={() => exportGrid("pdf")} />
          </div>
        </div>
      </div>
      <div />
      <div className="min-h-0 border-t border-border bg-card shadow-sm">
        <AlarmsViewer showTabs={false} />
      </div>
      <AlertDialog message={alert} onClose={() => setAlert(null)} />
    </div>
  );
}
