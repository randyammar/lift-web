import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiPost } from "@/lib/api";
import type { Asset } from "@/enso/types";
import { AssetTypes, useAssetRelationships, useAssets } from "../common/assets";

const isEspOrSrp = (a: Asset) => a.assetTypeId === AssetTypes.ESP_WELL || a.assetTypeId === AssetTypes.SRP_WELL;

async function childrenOf(id: number): Promise<Asset[]> {
  const map: Record<string, Asset[]> = await apiPost("/api/assets/children", { parentIds: [id] });
  return map[String(id)] ?? [];
}

/** DashboardViewModelV2 / KOCDashboardViewmodel.GetAreasData: the root region (first top-level relationship) and its child fields / regions. */
export function useDashboardAreas() {
  const { data: assets } = useAssets();
  const { data: relationships } = useAssetRelationships();
  const root = useMemo(() => {
    if (!assets || !relationships) return null;
    const top = relationships.find((r) => r.parentRelationshipId === 0);
    return top ? (assets.find((a) => a.assetTypeId === AssetTypes.REGION && a.id === top.parentAssetId) ?? null) : null;
  }, [assets, relationships]);
  const { data: rootChildren, isLoading } = useQuery<Asset[]>({
    queryKey: ["assets", "children", root?.id],
    queryFn: () => childrenOf(root!.id),
    enabled: !!root,
    staleTime: 10 * 60 * 1000,
  });
  const areas = useMemo(
    () => (root ? [root, ...(rootChildren ?? []).filter((a) => a.assetTypeId === AssetTypes.FIELD || a.assetTypeId === AssetTypes.REGION)] : []),
    [root, rootChildren],
  );
  return { areas, loading: !assets || !relationships || (!!root && isLoading) };
}

/** DashboardViewModelV2.LoadWellsList: an area's direct ESP / SRP well children. */
export function useAreaWells(area: Asset | null) {
  return useQuery<Asset[]>({
    queryKey: ["assets", "children", area?.id],
    queryFn: () => childrenOf(area!.id),
    enabled: !!area,
    staleTime: 10 * 60 * 1000,
    select: (list) => list.filter(isEspOrSrp),
  });
}

/**
 * LoadSelectedFieldFromDataCenter + LoadWells (summary, KOC grid): a FIELD's ESP / SRP children,
 * otherwise (a region, or nothing) every ESP well then every SRP well.
 */
export function useFieldOrAllWells(fieldName: string | null | undefined) {
  const { data: assets } = useAssets();
  const field = assets?.find((a) => a.name === fieldName && a.assetTypeId === AssetTypes.FIELD) ?? null;
  const { data: children } = useAreaWells(field);
  const wells = useMemo(() => {
    if (!assets) return null;
    if (field) return children ?? null;
    return [...assets.filter((a) => a.assetTypeId === AssetTypes.ESP_WELL), ...assets.filter((a) => a.assetTypeId === AssetTypes.SRP_WELL)];
  }, [assets, field, children]);
  return { wells, busy: wells === null };
}
