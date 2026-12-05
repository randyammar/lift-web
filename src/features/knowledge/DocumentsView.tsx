import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiGet, apiPost, apiSend, apiUpload, downloadAuthedFile, downloadAuthedPost, fetchBlob } from "@/lib/api";
import { DataGrid, type DataGridColumn } from "@ds/components/data-grid";
import { AlertDialog, PromptDialog } from "@ds/components/dialogs";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@ds/components/dialog";
import { Button } from "@ds/components/button";
import { useViewMenuItems, type FrameMenuItem } from "@/shell/frameContext";
import type { ViewProps } from "@/shell/viewRegistry";
import type { Asset } from "@/enso/types";
import { formatDateTime } from "../recordEvents/model";
import {
  DELETE_CONFIRMATION,
  VISIBILITY_MODES,
  assetsDisplay,
  filterDocuments,
  opensInBrowser,
  searchAssets,
  uploadTooBigMessage,
  type DocumentRow,
  type DocumentVersion,
  type DocumentsResponse,
} from "./model";
import { useTranslation } from "react-i18next";

const INPUT = "h-[26px] border border-border bg-card px-1.5 text-foreground";
const dt = (v: unknown) => formatDateTime(v as string | null);

const versionColumns = (onView: (v: DocumentVersion) => void, onDownload: (v: DocumentVersion) => void): DataGridColumn<DocumentVersion>[] => [
  { key: "versionMode", header: "Version Mode", value: (v) => v.versionMode, hidden: true },
  { key: "file", header: "File", value: (v) => v.displayFileName, minWidth: 150 },
  { key: "description", header: "Description", value: (v) => v.description, minWidth: 250 },
  { key: "size", header: "File Size (MB)", value: (v) => v.fileSizeMb, minWidth: 250 },
  { key: "uploaded", header: "Uploaded Date", value: (v) => v.uploadedDate, format: dt },
  { key: "user", header: "Uploaded By", value: (v) => v.username },
  {
    key: "view",
    header: "View",
    sortable: false,
    filterable: false,
    value: () => null,
    render: (v) => (
      <button type="button" title="View file" aria-label="View file" onClick={() => onView(v)}>
        <img src="/lift/vector/ReadFileIcon.svg" alt="" width={18} height={18} />
      </button>
    ),
  },
  {
    key: "download",
    header: "Download",
    sortable: false,
    filterable: false,
    value: () => null,
    render: (v) => (
      <button type="button" title="Download file" aria-label="Download file" onClick={() => onDownload(v)}>
        <img src="/lift/vector/FileDownloadIcon.svg" alt="" width={18} height={18} />
      </button>
    ),
  },
];

type Draft = { id: number | null; name: string; description: string; visibility: DocumentRow["visibility"]; assetIds: number[] };

/** Enso.KnowledgeManagement.UI.DocumentAssetSelector: a checkable list of assets. */
function AssetSelector({ assets, selected, onChange, disabled }: { assets: Asset[]; selected: number[]; onChange: (ids: number[]) => void; disabled: boolean }) {
  const { t: tr } = useTranslation();
  const [text, setText] = useState("");
  const shown = text.trim() ? searchAssets(assets, text) : assets;
  return (
    <div>
      <input aria-label={tr("Common_SearchAssets")} placeholder={tr("Knowledge_SelectAssets")} className={`${INPUT} mb-1 w-full italic`} value={text} onChange={(e) => setText(e.target.value)} disabled={disabled} />
      <div className="max-h-[200px] overflow-auto border border-border bg-card p-1" data-testid="asset-selector">
        {shown.map((a) => (
          <label key={a.id} className="flex items-center gap-1.5 px-1 py-px">
            <input
              type="checkbox"
              disabled={disabled}
              checked={selected.includes(a.id)}
              onChange={(e) => onChange(e.target.checked ? [...selected, a.id] : selected.filter((x) => x !== a.id))}
            />
            {a.displayName ?? a.name}
          </label>
        ))}
      </div>
    </div>
  );
}

/**
 * Enso.KnowledgeManagement.UI.DocumentsView ("Documents"): the user's documents with their file versions and
 * assets, filtered by asset. The menu adds, edits, deletes and refreshes; a row uploads a new version.
 */
export default function DocumentsView({ payload }: ViewProps) {
  const { t: tr } = useTranslation();
  const qc = useQueryClient();
  // LoadAssets: every asset (FindAll), not just the user's.
  const { data: allAssets = [] } = useQuery<Asset[]>({ queryKey: ["documents", "assets"], queryFn: () => apiGet("/api/documents/assets"), staleTime: 10 * 60 * 1000 });
  const { data, isFetching, error, refetch } = useQuery<DocumentsResponse>({ queryKey: ["documents"], queryFn: () => apiGet("/api/documents") });
  const documents = useMemo(() => data?.documents ?? [], [data]);
  const canEdit = !!data?.canEdit;

  const [filterText, setFilterText] = useState("");
  const [filterItems, setFilterItems] = useState<Asset[]>([]);
  const [selected, setSelected] = useState<DocumentRow[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [alert, setAlert] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<DocumentRow[] | null>(null);
  const [uploadFor, setUploadFor] = useState<{ doc: DocumentRow; file: File } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const uploadTarget = useRef<DocumentRow | null>(null);

  // LoadInitialFilter: the asset a "View Documents" action passed along, applied once the assets are known.
  const initialFilter = useRef(false);
  useEffect(() => {
    if (initialFilter.current || !payload.asset || !allAssets.length) return;
    initialFilter.current = true;
    const asset = allAssets.find((a) => a.name === payload.asset);
    if (asset) setFilterItems([asset]);
  }, [payload.asset, allAssets]);

  const isFiltered = filterItems.length > 0;
  const shown = useMemo(() => filterDocuments(documents, filterItems.map((a) => a.id)), [documents, filterItems]);
  const results = useMemo(() => searchAssets(allAssets, filterText), [allAssets, filterText]);
  const refresh = useCallback(() => qc.invalidateQueries({ queryKey: ["documents"] }), [qc]);
  const fail = (e: unknown) => setAlert(e instanceof Error ? e.message : String(e));

  const openDraft = (doc: DocumentRow | null) => {
    setDraftError(null);
    setDraft(doc ? { id: doc.id, name: doc.name, description: doc.description ?? "", visibility: doc.visibility, assetIds: doc.assets.map((a) => a.id) } : { id: null, name: "", description: "", visibility: "Private", assetIds: [] });
  };

  const menu: FrameMenuItem[] = useMemo(
    () => [
      { icon: "AddFileIcon", toolTip: "Add new document", disabled: !canEdit, onClick: () => openDraft(null) },
      { icon: "EditFileIcon", toolTip: "Edit document", disabled: !canEdit || selected.length === 0, onClick: () => openDraft(selected[0]) },
      { icon: "RemoveFileIcon", toolTip: "Delete document", disabled: !canEdit || selected.length === 0, onClick: () => setToDelete(selected) },
      { icon: "RefreshFileIcon", toolTip: "Refresh", onClick: () => void refetch() },
    ],
    [canEdit, selected, refetch],
  );
  useViewMenuItems(menu);

  /** OnGridViewRowEditEnded: SaveDocument and the asset links. While filtered the Assets column is read-only, so they stay as they were. */
  const saveDraft = async () => {
    if (!draft) return;
    if (!draft.name.trim()) return setDraftError("Enter a document name.");
    setBusy("Loading...");
    setDraftError(null);
    try {
      const body = { name: draft.name.trim(), description: draft.description, visibility: draft.visibility, assetIds: draft.assetIds };
      if (draft.id === null) await apiPost("/api/documents", body);
      else await apiSend("PUT", `/api/documents/${draft.id}`, body);
      setDraft(null);
      await refresh();
    } catch (e) {
      setDraftError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  /** OnGridViewRowDeleting after RadWindow.Confirm. */
  const confirmDelete = async () => {
    const docs = toDelete;
    if (!docs) return;
    setBusy("Loading...");
    try {
      for (const d of docs) await apiSend("DELETE", `/api/documents/${d.id}`);
      setSelected([]);
    } catch (e) {
      fail(e);
    } finally {
      setToDelete(null);
      setBusy(null);
      await refresh();
    }
  };

  const pickFile = (doc: DocumentRow) => {
    uploadTarget.current = doc;
    fileInput.current?.click();
  };

  /** UploadFileCommandExecuted → the description editor → SaveFileCommandExecuted. */
  const onFilePicked = (file: File | undefined) => {
    const doc = uploadTarget.current;
    if (fileInput.current) fileInput.current.value = "";
    if (!file || !doc) return;
    if (data && file.size > data.maxUploadMb * 1024 * 1024) return setAlert(uploadTooBigMessage(data.maxUploadMb));
    setUploadFor({ doc, file });
  };

  const upload = async (description: string) => {
    if (!uploadFor) return;
    const { doc, file } = uploadFor;
    setUploadFor(null);
    setBusy("Uploading...");
    try {
      const form = new FormData();
      form.append("description", description);
      form.append("file", file, file.name);
      await apiUpload(`/api/documents/${doc.id}/versions`, form);
      await refresh();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  };

  const versionPath = (doc: DocumentRow, v: DocumentVersion, inline: boolean) => `/api/documents/${doc.id}/versions/${v.guid}/file${inline ? "?inline=true" : ""}`;

  /** LaunchPreviousVersionFileCommandExecuted: the file opens in the browser when it can, otherwise it downloads. */
  const view = async (doc: DocumentRow, v: DocumentVersion) => {
    setBusy("Downloading...");
    try {
      if (opensInBrowser(v.fileExtension)) {
        const blob = await fetchBlob(versionPath(doc, v, true));
        if (blob) window.open(URL.createObjectURL(blob), "_blank", "noopener");
      } else await downloadAuthedFile(versionPath(doc, v, false), v.displayFileName);
    } catch {
      setAlert("Something went wrong. Try downloading the file manually.");
    } finally {
      setBusy(null);
    }
  };

  const download = async (doc: DocumentRow, v: DocumentVersion) => {
    setBusy("Downloading...");
    try {
      await downloadAuthedFile(versionPath(doc, v, false), v.displayFileName);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  };

  /** GenerateAndViewReport / GenerateAndDownloadReport: the Reporting Director makes a new PDF from the document's generator. */
  const generate = async (doc: DocumentRow, mode: "view" | "download") => {
    setBusy("Generating report...");
    const path = `/api/documents/${doc.id}/report`;
    try {
      if (mode === "view") {
        const blob = await fetchBlob(path, {});
        if (blob) window.open(URL.createObjectURL(new Blob([blob], { type: "application/pdf" })), "_blank", "noopener");
      } else await downloadAuthedPost(path, {}, `${doc.reportGenerator?.reportName || doc.name}.pdf`);
    } catch {
      setAlert("Failed to generate report");
    } finally {
      setBusy(null);
    }
  };

  const columns: DataGridColumn<DocumentRow>[] = useMemo(
    () => [
      { key: "name", header: tr("Common_Name"), value: (d) => d.name, minWidth: 150 },
      { key: "description", header: tr("Common_Description"), value: (d) => d.description, minWidth: 250 },
      { key: "visibility", header: tr("Common_Visibility"), value: (d) => d.visibility },
      { key: "user", header: tr("Knowledge_CreatedBy"), value: (d) => d.username },
      { key: "created", header: tr("Knowledge_DateCreated"), value: (d) => d.createdDate, format: dt },
      { key: "modified", header: tr("Knowledge_DateModified"), value: (d) => d.modifiedDate, format: dt },
      { key: "assets", header: tr("Knowledge_Assets"), value: (d) => assetsDisplay(d.assets), filterable: false },
      {
        key: "upload",
        header: tr("Knowledge_Upload"),
        sortable: false,
        filterable: false,
        groupable: false,
        align: "center",
        value: () => null,
        render: (d) => (
          <button type="button" title={tr("Knowledge_UploadFile")} aria-label={tr("Knowledge_UploadFile")} disabled={!canEdit || !d.canEdit} className="disabled:opacity-40" onClick={() => pickFile(d)}>
            <img src="/lift/vector/FileUploadIcon.svg" alt="" width={18} height={18} />
          </button>
        ),
      },
      {
        key: "generate",
        header: tr("Knowledge_GenerateANewReport"),
        sortable: false,
        filterable: false,
        groupable: false,
        align: "center",
        value: () => null,
        render: (d) =>
          d.reportGenerator ? (
            <span className="inline-flex gap-[5px]">
              <button type="button" title={tr("Knowledge_GenerateAndViewReport")} aria-label={`Generate and view report for ${d.name}`} onClick={() => void generate(d, "view")}>
                <img src="/lift/vector/ReadFileIcon.svg" alt="" width={18} height={18} />
              </button>
              <button type="button" title={tr("Knowledge_GenerateAndDownloadReport")} aria-label={`Generate and download report for ${d.name}`} onClick={() => void generate(d, "download")}>
                <img src="/lift/vector/FileDownloadIcon.svg" alt="" width={18} height={18} />
              </button>
            </span>
          ) : null,
      },
    ],
    [canEdit, tr], // eslint-disable-line react-hooks/exhaustive-deps
  );

  return (
    <div className="relative flex h-full min-h-[420px] flex-col bg-card text-foreground" data-testid="documents-view">
      <div className="relative mb-[5px] flex items-center gap-1 px-2.5 py-2.5 shadow-sm">
        <span className="font-bold text-muted-foreground">{tr("Knowledge_FilterAssets")}</span>
        <div className="relative ml-[5px]">
          <input aria-label={tr("Knowledge_FilterAssets")} className={`${INPUT} w-[200px]`} value={filterText} onChange={(e) => setFilterText(e.target.value)} />
          {filterText.trim() !== "" && (
            <div className="absolute left-0 top-full z-20 max-h-[350px] w-[200px] overflow-auto bg-muted shadow" data-testid="asset-search-results">
              {results.length === 0 && <div className="p-1">{tr("Knowledge_NoSearchResultsFound")}</div>}
              {results.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  className="block w-full px-1 py-px text-left hover:bg-border"
                  onClick={() => {
                    setFilterItems((f) => (f.some((x) => x.id === a.id) ? f : [...f, a]));
                    setFilterText("");
                  }}
                >
                  {a.displayName ?? a.name}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="ml-[5px] flex min-w-0 flex-1 items-center overflow-x-auto">
          {filterItems.map((a) => (
            <span key={a.id} className="mx-0.5 flex items-center rounded border border-border bg-muted pr-[5px] text-[10px] text-foreground">
              <span className="px-1">{a.displayName ?? a.name}</span>
              <button type="button" aria-label={`Remove ${a.displayName ?? a.name}`} onClick={() => setFilterItems((f) => f.filter((x) => x.id !== a.id))}>
                <img src="/lift/vector/CloseIcon.svg" alt="" width={12} height={12} />
              </button>
            </span>
          ))}
        </div>
      </div>

      <DataGrid search
        rows={shown}
        columns={columns}
        rowKey={(d) => String(d.id)}
        selectable
        onSelectionChange={setSelected}
        groupPanel
        className="min-h-0 flex-1"
        emptyText={error ? (error as Error).message : isFetching ? "Loading..." : "No items to display"}
        testId="documents-grid"
        defaultMinWidth={110}
        rowDetails={(d) => (
          <div className="bg-primary/10 px-2.5 pb-2.5" data-testid="document-versions">
            <div className="py-1 font-semibold text-muted-foreground">{tr("Knowledge_FileVersions")}</div>
            <DataGrid
              rows={d.versions}
              columns={versionColumns(
                (v) => void view(d, v),
                (v) => void download(d, v),
              )}
              rowKey={(v) => String(v.id)}
              initialGroups={["versionMode"]}
              className="max-h-[250px]"
              defaultMinWidth={110}
              emptyText={tr("Knowledge_NoFileVersions")}
            />
          </div>
        )}
      />

      <input ref={fileInput} type="file" className="hidden" aria-label={tr("Knowledge_ChooseFile")} data-testid="upload-input" onChange={(e) => onFilePicked(e.target.files?.[0])} />

      {busy && <div className="absolute inset-0 z-30 flex items-center justify-center bg-card/60">{busy}</div>}

      <Dialog open={!!draft} onOpenChange={(o) => !o && !busy && setDraft(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{draft?.id === null ? "Add new document" : "Edit document"}</DialogTitle>
            <DialogDescription className="sr-only">{tr("Knowledge_DocumentDetails")}</DialogDescription>
          </DialogHeader>
          {draft && (
            <div className="grid grid-cols-[auto_1fr] items-start gap-x-2 gap-y-2 text-sm">
              <label htmlFor="doc-name">{tr("Common_Name")}</label>
              <input id="doc-name" className={INPUT} maxLength={255} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
              <label htmlFor="doc-description">{tr("Common_Description")}</label>
              <textarea id="doc-description" className="ds-input min-h-[64px] py-1.5" maxLength={1000} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
              <label htmlFor="doc-visibility">{tr("Common_Visibility")}</label>
              <select id="doc-visibility" className={INPUT} value={draft.visibility} onChange={(e) => setDraft({ ...draft, visibility: e.target.value as DocumentRow["visibility"] })}>
                {VISIBILITY_MODES.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
              <span>{tr("Knowledge_Assets")}</span>
              <div>
                <AssetSelector assets={allAssets} selected={draft.assetIds} onChange={(ids) => setDraft({ ...draft, assetIds: ids })} disabled={isFiltered} />
                {isFiltered && <div className="mt-1 text-xs text-muted-foreground">{tr("Knowledge_RemoveTheAssetFilterToChange")}</div>}
              </div>
              {draftError && (
                <div role="alert" className="col-span-2 text-danger">
                  {draftError}
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDraft(null)} disabled={!!busy}>
              {tr("Cancel")}
            </Button>
            <Button onClick={saveDraft} disabled={!!busy}>
              {tr("NewPassword_Save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!toDelete} onOpenChange={(o) => !o && !busy && setToDelete(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{tr("Knowledge_DeleteDocument")}</DialogTitle>
            <DialogDescription className="text-foreground">
              {DELETE_CONFIRMATION}
              {toDelete && <span className="mt-1 block text-xs">{toDelete.map((d) => d.name).join(", ")}</span>}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setToDelete(null)} disabled={!!busy}>
              {tr("Cancel")}
            </Button>
            <Button onClick={confirmDelete} disabled={!!busy}>
              {tr("Common_Delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <PromptDialog open={!!uploadFor} header={uploadFor ? `Upload ${uploadFor.file.name}` : "Upload"} label={tr("Knowledge_EnterDescription")} onOk={(t) => void upload(t)} onCancel={() => setUploadFor(null)} />
      <AlertDialog message={alert} onClose={() => setAlert(null)} />
    </div>
  );
}
