import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api";
import type { Asset } from "@/enso/types";
import { useSelectedAssets } from "@/shell/selection";

/** Enso.BusinessModels.Asset.AssetType.AssetTypes (the ones LIFT uses). */
export const AssetTypes = {
  FACILITY: 1,
  NATURAL_FLOW_WELL: 4,
  SRP_WELL: 5,
  ESP_WELL: 7,
  ESP: 8,
  ESP_MOTOR: 9,
  ESP_PROTECTOR: 10,
  ESP_CABLE: 11,
  FIELD: 13,
  SRP_CONVENTIONAL: 14,
  SRP_MARKII: 15,
  SRP_REVERSE_MARK: 16,
  SRP_AIR_BALANCED: 17,
  REGION: 18,
  GATHERING_CENTER: 19,
  OIL_RIG: 20,
  OPERATOR: 105,
} as const;

/** Enso.Sole.Lift.Overview.UI.SupportedWellTypes */
export const SUPPORTED_WELL_TYPES: number[] = [AssetTypes.ESP_WELL, AssetTypes.SRP_WELL, AssetTypes.NATURAL_FLOW_WELL];
export const isSupportedWell = (typeId: number) => SUPPORTED_WELL_TYPES.includes(typeId);

export type AssetRelationship = { id: number; parentAssetId: number; childAssetId: number; parentRelationshipId: number };

/** UserAssetService.GetAllAssets for this session. */
export function useAssets() {
  return useQuery<Asset[]>({ queryKey: ["assets", "all"], queryFn: () => apiGet("/api/assets"), staleTime: 10 * 60 * 1000 });
}

export function useAssetRelationships() {
  return useQuery<AssetRelationship[]>({ queryKey: ["assets", "relationships"], queryFn: () => apiGet("/api/assets/relationships"), staleTime: 10 * 60 * 1000 });
}

export function useAssetsByType(typeId: number) {
  return useQuery<Asset[]>({ queryKey: ["assets", "type", typeId], queryFn: () => apiGet(`/api/assets/by-type/${typeId}`), staleTime: 10 * 60 * 1000 });
}

/** The wells the overview search lists (OverlayViewModel.LoadAssets: supported well types, in asset order). */
export function useWells() {
  const { data, ...rest } = useAssets();
  const wells = useMemo(() => (data ?? []).filter((a) => isSupportedWell(a.assetTypeId)), [data]);
  return { wells, ...rest };
}

/** "Name (Display Name)" when they differ — the search list entry format. */
export const wellListEntry = (a: Asset) => (a.displayName && a.name !== a.displayName ? `${a.name} (${a.displayName})` : a.name);

/**
 * GetSelectedWellNameFromDataCenter as most module view models write it: the first selected asset whose
 * type is one of `typeIds` (in selection order).
 */
export function useSelectedWellOfType(typeIds: number[]): Asset | null {
  const { data } = useAssets();
  const selected = useSelectedAssets();
  return useMemo(() => {
    for (const name of selected) {
      const a = data?.find((x) => x.name === name);
      if (a && typeIds.includes(a.assetTypeId)) return a;
    }
    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, selected, typeIds.join(",")]);
}
