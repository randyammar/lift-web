import type { TokenName } from "@ds/theme/tokens";
import { lk } from "@/lib/languages";

/** The stacked production series every rates chart shows (WPF: Gray / OliveDrab / DeepSkyBlue / teal), as tokens. */
export const PRODUCTION_SERIES: { key: "oil" | "opportunity" | "water" | "additionalWater"; label: string; token: TokenName }[] = [
  { key: "oil", label: lk("Overview_Oil"), token: "neutral" },
  { key: "opportunity", label: lk("Overview_Opportunity"), token: "opportunity" },
  { key: "water", label: lk("Overview_Water"), token: "water" },
  { key: "additionalWater", label: lk("Overview_Water2"), token: "chart-7" },
];
