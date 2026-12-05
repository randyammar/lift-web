import { useEffect, useState } from "react";
import { Plus, Search, X } from "lucide-react";
import { apiGet } from "@/lib/api";
import type { TagDescription } from "@/enso/types";
import { useTranslation } from "react-i18next";

/**
 * Picks tags from the user's DataCenter (GET /api/tags/search). WPF fills standalone trend / dynagraph
 * windows by dragging tags from labels or the tag search; the web window offers this search box instead.
 */
export function TagPicker({ tags, onChange, placeholder = "Search tags to add…" }: { tags: string[]; onChange: (tags: string[]) => void; placeholder?: string }) {
  const { t: tr } = useTranslation();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<TagDescription[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (q.trim().length < 2) {
      setResults([]);
      return;
    }
    const id = setTimeout(() => {
      apiGet(`/api/tags/search?q=${encodeURIComponent(q.trim())}&limit=100`)
        .then((list: TagDescription[]) => setResults(list))
        .catch(() => setResults([]));
    }, 250);
    return () => clearTimeout(id);
  }, [q]);

  return (
    <div className="flex flex-wrap items-center gap-1 border-b border-border bg-card px-2 py-1 text-foreground">
      {tags.map((t) => (
        <span key={t} className="flex items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-[11px]">
          {t}
          <button title={tr("Shell_Remove")} className="ds-icon-button" onClick={() => onChange(tags.filter((x) => x !== t))}>
            <X className="h-3 w-3" />
          </button>
        </span>
      ))}
      <div className="relative min-w-[220px] flex-1">
        <div className="flex items-center gap-1 rounded border border-border px-1.5">
          <Search className="h-3.5 w-3.5 text-muted-foreground" />
          <input
            className="w-full bg-transparent py-0.5 outline-none"
            placeholder={placeholder}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 150)}
          />
        </div>
        {open && results.length > 0 && (
          <div className="absolute left-0 right-0 top-full z-10 max-h-64 overflow-auto rounded border border-border bg-card shadow-lg">
            {results.map((r) => (
              <button
                key={r.key}
                className="flex w-full items-center gap-2 px-2 py-1 text-left hover:bg-muted"
                onMouseDown={(e) => {
                  e.preventDefault();
                  if (!tags.includes(r.key)) onChange([...tags, r.key]);
                  setQ("");
                }}
              >
                <Plus className="h-3 w-3 shrink-0 text-muted-foreground" />
                <span className="truncate">{r.key}</span>
                <span className="ml-auto shrink-0 text-[10px] text-muted-foreground">{r.unit ?? ""}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
