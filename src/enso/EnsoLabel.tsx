import type { CSSProperties } from "react";
import { cn } from "@ds/utils/cn";
import { useTheme } from "@ds/theme/theme";
import { themedBackground, themedForeground, wpfColor } from "./color";
import { useEnsoShellActions } from "./context";
import { formatValue } from "./dotnetFormat";
import { useTagDescription, useTagValue } from "./hooks";
import { displayQuality, isGoodQuality } from "./quality";
import { getDeviceNameFromTag, isNullTag } from "./tagHelper";
import { useEnsoControl, type EnsoControlOptions } from "./useEnsoControl";
import { ConfigureButton } from "./ControlConfigurator";

export type EnsoLabelProps = EnsoControlOptions & {
  /** x:Name — the saved configuration is "{View}.{name}". */
  name?: string;
  /** XAML defaults; a saved configuration overrides them (EnsoLabel.ReadValuesFromConfiguration). */
  showValue?: boolean;
  showUnit?: boolean;
  showQuality?: boolean;
  valueFormat?: string;
  fontWeight?: CSSProperties["fontWeight"];
  fontSize?: number;
  className?: string;
  style?: CSSProperties;
};

const FONT_WEIGHTS: Record<string, number> = {
  Thin: 100, ExtraLight: 200, Light: 300, Normal: 400, Medium: 500, SemiBold: 600, Bold: 700, ExtraBold: 800, Black: 900,
};

/**
 * Enso.BaseControls.Widgets.EnsoLabel: one tag's value (formatted with ValueFormat) and/or unit, a red "*"
 * when the quality isn't good, a tooltip "{tag} [Quality: …]", the light-blue box when the alternate tag
 * is shown, and double-click → trend of the tag.
 */
export function EnsoLabel({
  name,
  tag,
  tagOf,
  retarget,
  showValue = true,
  showUnit = true,
  showQuality = true,
  valueFormat = "0.00",
  fontWeight,
  fontSize,
  className,
  style,
}: EnsoLabelProps) {
  const { theme } = useTheme();
  const { config, tags, fullName } = useEnsoControl(name, { tag, tagOf, retarget });
  const actions = useEnsoShellActions();

  // Saved configuration wins over the XAML values (WPF reads it on load).
  const cfg: Record<string, unknown> = config ?? {};
  const sv = typeof cfg.showValue === "boolean" ? (cfg.showValue as boolean) : showValue;
  const su = typeof cfg.showUnit === "boolean" ? (cfg.showUnit as boolean) : showUnit;
  const sq = typeof cfg.showQuality === "boolean" ? (cfg.showQuality as boolean) : showQuality;
  const format = typeof cfg.valueFormat === "string" ? (cfg.valueFormat as string) : valueFormat;

  // AlternateTagAssets: for the listed devices show "{device}.{AlternateTag}" inside a light-blue box.
  let currentTag = tags[0] ?? "";
  let boundingBox = false;
  const alternateAssets = typeof cfg.alternateTagAssets === "string" ? (cfg.alternateTagAssets as string) : "";
  if (alternateAssets.trim() && currentTag) {
    const device = getDeviceNameFromTag(currentTag);
    const list = alternateAssets.split(",").map((s) => s.trim());
    if (device && list.includes(device) && typeof cfg.alternateTag === "string" && cfg.alternateTag) {
      currentTag = `${device}.${cfg.alternateTag}`;
      boundingBox = true;
    }
  }
  const active = currentTag && !isNullTag(currentTag) ? currentTag : null;

  const point = useTagValue(active);
  const description = useTagDescription(active);

  const qualityShown = sv && sq && !!point && !isGoodQuality(point.q);
  const tooltip = active && point ? `${active} [Quality: ${displayQuality(point.q)} (${displayQuality(point.q)})]` : undefined;

  const fg = config ? themedForeground(cfg.foreground, theme) : null;
  const bg = config ? themedBackground(cfg.background, theme) : null;
  const border = config && Number(cfg.borderThickness) > 0 ? wpfColor(cfg.borderBrush) : null;
  const weight = fontWeight ?? (typeof cfg.fontWeight === "string" ? FONT_WEIGHTS[cfg.fontWeight as string] : undefined);
  const size = typeof cfg.fontSize === "number" && cfg.fontSize > 0 ? (cfg.fontSize as number) : fontSize;
  const italic = cfg.fontStyle === "Italic" || cfg.fontStyle === "Oblique";

  return (
    <span
      data-ds-label={name}
      data-tag={active ?? undefined}
      title={tooltip}
      className={cn("group relative inline-flex min-h-[1.5em] items-center whitespace-nowrap", className)}
      style={{
        color: fg ?? undefined,
        background: bg ?? undefined,
        border: border ? `${Number(cfg.borderThickness)}px solid ${border}` : undefined,
        fontWeight: weight,
        fontSize: size,
        fontStyle: italic ? "italic" : undefined,
        ...style,
      }}
      onDoubleClick={() => active && actions.openTrend?.([active])}
    >
      {qualityShown && <span className="font-bold text-danger">*</span>}
      {sv && <span className="px-[2px] py-[2px]">{point ? formatValue(point.v, format, point.k) : ""}</span>}
      {su && <span className="px-[2px] py-[2px]">{description?.unit ?? ""}</span>}
      {boundingBox && <span className="pointer-events-none absolute inset-0 border-[0.5px] border-info" />}
      <ConfigureButton name={fullName} kind="EnsoLabelConfiguration" className="-right-2 -top-2 p-0" />
    </span>
  );
}
