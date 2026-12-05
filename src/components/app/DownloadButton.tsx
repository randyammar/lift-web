import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download, FileText, FileSpreadsheet, X, AlertCircle, CheckCircle2 } from 'lucide-react';
import { Button } from '@ds/components/button';
import { useDownloadManager } from '@/lib/DownloadManagerContext';

// Chrome-style download tray: an icon in the navbar that shows a small ring/spinner while a
// report is generating, and opens a dropdown with per-job progress bars on click — instead of
// pinning the Reports screen to a single "generating..." panel.
export function DownloadButton() {
  const { t } = useTranslation();
  const { downloads, saveNow, dismiss, clearFinished } = useDownloadManager();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [open]);

  const running = downloads.filter(d => d.status === 'running');
  const isActive = running.length > 0;

  if (downloads.length === 0) return null;

  return (
    <div className="relative" ref={ref}>
      <Button
        variant="ghost"
        size="icon"
        className="relative rounded-full"
        onClick={() => setOpen(o => !o)}
        aria-label={t('Download')}
      >
        {isActive ? (
          <span className="relative flex h-[18px] w-[18px] items-center justify-center">
            <span className="absolute h-full w-full animate-spin rounded-full border-2 border-primary/25 border-t-primary" />
            <Download className="h-[10px] w-[10px] text-primary" />
          </span>
        ) : (
          <Download className="h-[18px] w-[18px]" />
        )}
        {!isActive && downloads.some(d => d.status === 'done') && (
          <span className="absolute end-1.5 top-1.5 h-2 w-2 rounded-full bg-[hsl(var(--status-pass))]" />
        )}
      </Button>

      {open && (
        <div className="absolute end-0 top-full z-50 mt-2 w-80 overflow-hidden rounded-lg border border-border bg-card shadow-lg">
          <div className="flex items-center justify-between border-b border-border px-3 py-2">
            <span className="text-sm font-semibold text-foreground">{t('Downloads_Title')}</span>
            {downloads.some(d => d.status !== 'running') && (
              <button onClick={clearFinished} className="text-xs text-primary hover:underline">
                {t('Downloads_ClearFinished')}
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto">
            {downloads.map(d => (
              <div key={d.id} className="flex items-start gap-2.5 border-b border-border/60 px-3 py-2.5 last:border-b-0">
                <div className="mt-0.5 shrink-0">
                  {d.status === 'running' && <Download className="h-4 w-4 animate-pulse text-muted-foreground" />}
                  {d.status === 'done' && <CheckCircle2 className="h-4 w-4 text-[hsl(var(--status-pass))]" />}
                  {d.status === 'error' && <AlertCircle className="h-4 w-4 text-destructive" />}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 truncate text-sm font-medium text-foreground">
                    {d.fileName.endsWith('.xlsx') ? (
                      <FileSpreadsheet className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    ) : (
                      <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    )}
                    <span className="truncate">{d.fileName}</span>
                  </div>

                  {d.status === 'running' && (
                    <>
                      <div className="mt-1 text-xs text-muted-foreground">{d.step}</div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-border">
                        <div className="h-full bg-primary transition-all" style={{ width: `${d.percent}%` }} />
                      </div>
                    </>
                  )}
                  {d.status === 'error' && (
                    <div className="mt-1 text-xs text-destructive">{d.error}</div>
                  )}
                  {d.status === 'done' && (
                    <button onClick={() => saveNow(d.id)} className="mt-1 text-xs text-primary hover:underline">
                      {t('Downloads_SaveAgain')}
                    </button>
                  )}
                </div>

                {d.status !== 'running' && (
                  <button
                    onClick={() => dismiss(d.id)}
                    className="mt-0.5 shrink-0 text-muted-foreground hover:text-foreground"
                    aria-label={t('Reports_ClearAll')}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
