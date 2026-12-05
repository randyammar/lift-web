// Port of Enso.UI.Utilities.TagHelper: a tag is "Device.Name[.More]", and some properties hold
// comma-separated tag lists. Output shapes match the C# (including the trailing "," of list replacements).

export function getDeviceNameFromTag(tag: string | null | undefined): string {
  if (!tag || !tag.trim()) return "";
  const parts = tag.split(".");
  return parts.length >= 2 ? parts[0].trim() : "";
}

export function getDeviceAndTagName(tag: string | null | undefined): [string, string] {
  if (!tag || !tag.trim()) return ["", ""];
  const parts = tag.split(".");
  if (parts.length < 2) return ["", ""];
  return [parts[0].trim(), parts.slice(1).join(".")];
}

function replaceSingle(tag: string, device: string): string | null {
  const parts = tag.split(".");
  if (parts.length < 2) return null;
  parts[0] = device;
  return parts.join(".");
}

export function replaceDeviceNameInTag(tag: string | null | undefined, newDeviceName: string): string {
  if (!tag || !tag.trim()) return "";
  if (!tag.includes(",")) return replaceSingle(tag, newDeviceName) ?? "";
  let joined = "";
  for (const part of tag.split(",")) {
    if (!part.trim()) continue;
    const replaced = replaceSingle(part.trim(), newDeviceName);
    if (replaced !== null) joined += replaced + ",";
  }
  return joined;
}

/** Splits a (possibly comma-separated) Tags string into its trimmed, non-empty tags. */
export function splitTags(tags: string | null | undefined): string[] {
  if (!tags) return [];
  return tags
    .split(",")
    .map((t) => t.trim())
    .filter((t) => t.length > 0);
}

/** A tag whose device is "NULL" is the WPF "nothing to show for this well" marker. */
export function isNullTag(tag: string | null | undefined): boolean {
  return !tag || getDeviceNameFromTag(tag) === "NULL";
}
