import { AssetTypes } from "../common/assets";

export const ESP = [AssetTypes.ESP_WELL];

/** DashboardViewModel.UpdateWellData's Title. */
export function valiantTitle(well: { name: string; displayName?: string | null } | null) {
  if (!well?.name) return "Data";
  return well.displayName?.trim() && well.displayName !== well.name
    ? `Displaying Data for ${well.displayName} | ${well.name}`
    : `Displaying Data for ${well.name}`;
}
