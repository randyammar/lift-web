import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { apiGet, triggerDownload, API_BASE, getSessionId } from './api';

export type DownloadEntry = {
  id: string;
  jobId: string;
  fileName: string;
  status: 'running' | 'done' | 'error';
  percent: number;
  step: string;
  error?: string;
  blobUrl?: string;
};

type StartArgs = { jobId: string; fileName: string };

type DownloadManagerContextValue = {
  downloads: DownloadEntry[];
  startDownload: (args: StartArgs) => void;
  saveNow: (id: string) => void;
  dismiss: (id: string) => void;
  clearFinished: () => void;
};

const DownloadManagerContext = createContext<DownloadManagerContextValue | null>(null);

// Real Chrome-style download tray: a job starts, its progress polls in the background regardless
// of what screen the user is on, and finished/failed entries sit in a dropdown off the navbar
// icon until dismissed — mirrors the WPF flow (autogenerate happens, user later clicks Save in the
// viewer) without pinning the browser tab to a single "generating..." screen.
export function DownloadManagerProvider({ children }: { children: ReactNode }) {
  const [downloads, setDownloads] = useState<DownloadEntry[]>([]);
  const timers = useRef<Record<string, ReturnType<typeof setInterval>>>({});

  const update = useCallback((id: string, patch: Partial<DownloadEntry>) => {
    setDownloads(prev => prev.map(d => (d.id === id ? { ...d, ...patch } : d)));
  }, []);

  const startDownload = useCallback(({ jobId, fileName }: StartArgs) => {
    const id = `${jobId}-${Date.now()}`;
    setDownloads(prev => [{ id, jobId, fileName, status: 'running', percent: 0, step: 'Starting report generation...' }, ...prev]);

    const poll = async () => {
      try {
        const status = await apiGet(`/api/reports/jobs/${jobId}`);
        if (status.status === 'running') {
          update(id, { percent: status.percent, step: status.step });
          return;
        }
        clearInterval(timers.current[id]);
        delete timers.current[id];

        if (status.status === 'error') {
          update(id, { status: 'error', error: status.error ?? 'Report generation failed.' });
          return;
        }

        // done — /save is WPF's viewer Save: the backend's full report when there is one (the
        // generated preview is capped), otherwise the generated file. Read as a stream so the
        // progress shows "Downloading Report: X%" the way WPF's ProgressPDF does.
        const saveName = status.fileName || fileName;
        update(id, { fileName: saveName, percent: 0, step: 'Downloading Report...' });
        const res = await fetch(`${API_BASE}/api/reports/jobs/${jobId}/save`, { headers: { 'X-Session-Id': getSessionId() } });
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          throw new Error(body?.message ?? `Request failed (${res.status})`);
        }
        const total = Number(res.headers.get('Content-Length')) || 0;
        let blob: Blob;
        if (res.body && total > 0) {
          const reader = res.body.getReader();
          const chunks: BlobPart[] = [];
          let received = 0;
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            chunks.push(value);
            received += value.length;
            const pct = Math.min(99, Math.floor((received * 100) / total));
            update(id, { percent: pct, step: `Downloading Report: ${pct}%` });
          }
          blob = new Blob(chunks, { type: res.headers.get('Content-Type') ?? undefined });
        } else {
          blob = await res.blob();
        }
        const blobUrl = URL.createObjectURL(blob);
        update(id, { status: 'done', percent: 100, step: '', blobUrl });
        // Auto-trigger the save immediately, exactly like a browser download — the tray entry
        // stays behind afterwards so the user can re-save or see what finished.
        triggerDownload(blobUrl, saveName);
      } catch (e: any) {
        clearInterval(timers.current[id]);
        delete timers.current[id];
        update(id, { status: 'error', error: e?.message ?? 'Failed to check report status.' });
      }
    };

    timers.current[id] = setInterval(poll, 1500);
    poll();
  }, [update]);

  const saveNow = useCallback((id: string) => {
    setDownloads(prev => {
      const entry = prev.find(d => d.id === id);
      if (entry?.blobUrl) triggerDownload(entry.blobUrl, entry.fileName);
      return prev;
    });
  }, []);

  const dismiss = useCallback((id: string) => {
    setDownloads(prev => {
      const entry = prev.find(d => d.id === id);
      if (entry?.blobUrl) URL.revokeObjectURL(entry.blobUrl);
      if (timers.current[id]) { clearInterval(timers.current[id]); delete timers.current[id]; }
      return prev.filter(d => d.id !== id);
    });
  }, []);

  const clearFinished = useCallback(() => {
    setDownloads(prev => {
      prev.forEach(d => { if (d.status !== 'running' && d.blobUrl) URL.revokeObjectURL(d.blobUrl); });
      return prev.filter(d => d.status === 'running');
    });
  }, []);

  return (
    <DownloadManagerContext.Provider value={{ downloads, startDownload, saveNow, dismiss, clearFinished }}>
      {children}
    </DownloadManagerContext.Provider>
  );
}

export function useDownloadManager() {
  const ctx = useContext(DownloadManagerContext);
  if (!ctx) throw new Error('useDownloadManager must be used within a DownloadManagerProvider');
  return ctx;
}
