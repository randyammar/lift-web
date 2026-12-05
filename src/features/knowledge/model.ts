/** Enso.KnowledgeManagement.UI.DocumentsViewModel — the pieces that are not UI. */

export type DocumentAsset = { id: number; name: string; displayName: string | null };

export type DocumentVersion = {
  id: number;
  guid: string;
  description: string | null;
  fileExtension: string | null;
  originalFileName: string | null;
  /** ExtendedDocumentSourceModel.DisplayOriginalFileName: "{name}-v{index}{extension}". */
  displayFileName: string;
  /** FileSizeInMegabytes ("N2"). */
  fileSizeMb: string;
  uploadedDate: string;
  username: string | null;
  versionMode: "Latest Version" | "Previous Versions";
};

export type DocumentRow = {
  id: number;
  name: string;
  description: string | null;
  visibility: "Private" | "Public";
  username: string | null;
  createdDate: string;
  modifiedDate: string;
  canEdit: boolean;
  assets: DocumentAsset[];
  versions: DocumentVersion[];
  /** The Reporting Director's generator for this document (DocumentIdToReportGeneratorConverter), if it has one. */
  reportGenerator?: { name: string | null; reportName: string | null; lastGenerated: string | null } | null;
};

export type DocumentsResponse = { canEdit: boolean; maxUploadMb: number; documents: DocumentRow[] };

/** DocumentVisibility. */
export const VISIBILITY_MODES: DocumentRow["visibility"][] = ["Private", "Public"];

/** ExtendedDocumentModel.AssetsDisplay. */
export function assetsDisplay(assets: DocumentAsset[]): string {
  if (!assets.length) return "None";
  return assets.map((a) => a.displayName ?? "").join(", ");
}

/** Search: an asset matches when its name or display name contains the text, ignoring case. */
export function searchAssets<T extends { name: string; displayName: string | null }>(assets: T[], text: string): T[] {
  const needle = text.trim().toLowerCase();
  if (!needle) return [];
  return assets.filter((a) => a.name.toLowerCase().includes(needle) || (a.displayName ?? "").toLowerCase().includes(needle));
}

/** FilterByAssets / IsInFilterList: with no filter every document shows, otherwise those linked to any filtered asset. */
export function filterDocuments(documents: DocumentRow[], filterAssetIds: number[]): DocumentRow[] {
  if (!filterAssetIds.length) return documents;
  return documents.filter((d) => d.assets.some((a) => filterAssetIds.includes(a.id)));
}

/** The document file extensions the gateway lets the browser open instead of downloading. */
const INLINE = new Set([".pdf", ".png", ".jpg", ".jpeg", ".gif", ".txt"]);
export const opensInBrowser = (extension: string | null | undefined) => INLINE.has((extension ?? "").toLowerCase());

/** SaveFileCommandExecuted's failure text when the upload does not go through. */
export const uploadTooBigMessage = (maxMb: number) => `Could not upload file. Please ensure that the file is less than ${Number(maxMb.toFixed(2))} MB and try again.`;

export const DELETE_CONFIRMATION = "Are you sure you want to delete document(s)?";
