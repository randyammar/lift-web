import { useEffect, useRef, type ReactNode } from "react";
import { create } from "zustand";
import { useShallow } from "zustand/react/shallow";
import { motion } from "framer-motion";
import { Maximize2, Minimize2, Minus, X } from "lucide-react";
import { cn } from "@ds/utils/cn";
import { useTranslation } from "react-i18next";
import { tx } from "@/lib/i18n";

/**
 * Enso child windows (EnsoChildWindow + ChildWindowManager): trend / dynagraph windows, popped-out views,
 * tag history... Floating, draggable, resizable, minimisable and listed in the "Windows" menu.
 *
 * State lives in a Zustand store: each window subscribes only to itself, so dragging or resizing one window
 * re-renders that window alone (not the shell, the icon bar or the other windows).
 */
export type ChildWindow = {
  id: string;
  title: string;
  render: () => ReactNode;
  x: number;
  y: number;
  width: number;
  height: number;
  minimized: boolean;
  maximized: boolean;
  z: number;
};

type OpenOptions = Partial<Pick<ChildWindow, "width" | "height" | "maximized">> & { id?: string };

export type WindowActions = {
  open: (title: string, render: () => ReactNode, options?: OpenOptions) => string;
  close: (id: string) => void;
  closeAll: () => void;
  restore: (id: string) => void;
  minimize: (id: string) => void;
  toggleMaximize: (id: string) => void;
  focus: (id: string) => void;
  setTitle: (id: string, title: string) => void;
  update: (id: string, patch: Partial<ChildWindow>) => void;
};

type WindowsState = { windows: ChildWindow[]; actions: WindowActions };

let nextId = 1;
let topZ = 10;

export const useWindowsStore = create<WindowsState>((set, get) => {
  const update = (id: string, patch: Partial<ChildWindow>) => set((s) => ({ windows: s.windows.map((w) => (w.id === id ? { ...w, ...patch } : w)) }));
  return {
    windows: [],
    actions: {
      open: (title, render, options = {}) => {
        const id = options.id ?? `w${nextId++}`;
        const count = get().windows.length;
        topZ += 1;
        const win: ChildWindow = {
          id,
          title,
          render,
          width: options.width ?? 800,
          height: options.height ?? 500,
          x: 96 + (count % 8) * 28,
          y: 96 + (count % 8) * 28,
          minimized: false,
          maximized: options.maximized ?? false,
          z: topZ,
        };
        set((s) => ({ windows: [...s.windows.filter((w) => w.id !== id), win] }));
        return id;
      },
      close: (id) => set((s) => ({ windows: s.windows.filter((w) => w.id !== id) })),
      closeAll: () => set({ windows: [] }),
      restore: (id) => update(id, { minimized: false, z: ++topZ }),
      minimize: (id) => update(id, { minimized: true }),
      toggleMaximize: (id) => set((s) => ({ windows: s.windows.map((w) => (w.id === id ? { ...w, maximized: !w.maximized } : w)) })),
      focus: (id) => {
        const w = get().windows.find((x) => x.id === id);
        if (w && w.z !== topZ) update(id, { z: ++topZ });
      },
      setTitle: (id, title) => update(id, { title }),
      update,
    },
  };
});

/** Window actions only — never re-renders the caller. */
export function useWindowActions(): WindowActions {
  return useWindowsStore((s) => s.actions);
}

/** Actions + the window list (re-renders when any window changes). */
export function useWindows(): WindowActions & { windows: ChildWindow[] } {
  const windows = useWindowsStore((s) => s.windows);
  const actions = useWindowActions();
  return { ...actions, windows };
}

/** Scopes the (global) window store to the shell's lifetime: leaving the shell (logout) closes every window. */
export function WindowsProvider({ children }: { children: ReactNode }) {
  useEffect(() => () => useWindowsStore.getState().actions.closeAll(), []);
  return <>{children}</>;
}

/** Renders every open, non-minimised child window. */
export function WindowsLayer() {
  const ids = useWindowsStore(useShallow((s) => s.windows.map((w) => w.id)));
  return (
    <>
      {ids.map((id) => (
        <FloatingWindow key={id} id={id} />
      ))}
    </>
  );
}

function FloatingWindow({ id }: { id: string }) {
  const { t } = useTranslation();
  const win = useWindowsStore((s) => s.windows.find((w) => w.id === id));
  const { close, minimize, toggleMaximize, focus, update } = useWindowActions();
  const drag = useRef<{ kind: "move" | "resize"; sx: number; sy: number; ox: number; oy: number; ow: number; oh: number } | null>(null);
  if (!win || win.minimized) return null;

  const onPointerDown = (kind: "move" | "resize") => (e: React.PointerEvent) => {
    if (win.maximized && kind === "move") return;
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    drag.current = { kind, sx: e.clientX, sy: e.clientY, ox: win.x, oy: win.y, ow: win.width, oh: win.height };
    focus(win.id);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.sx;
    const dy = e.clientY - d.sy;
    if (d.kind === "move") update(win.id, { x: Math.max(-win.width + 80, d.ox + dx), y: Math.max(0, d.oy + dy) });
    else update(win.id, { width: Math.max(320, d.ow + dx), height: Math.max(200, d.oh + dy) });
  };
  const onPointerUp = () => (drag.current = null);

  const style = win.maximized
    ? { left: 8, top: 64, right: 8, bottom: 8, zIndex: 1000 + win.z }
    : { left: win.x, top: win.y, width: win.width, height: win.height, zIndex: 1000 + win.z };

  const chromeButton = "inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground";
  return (
    <motion.div
      role="dialog"
      aria-label={tx(win.title)}
      data-child-window={win.id}
      initial={{ opacity: 0, scale: 0.97, y: 8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
      className="fixed flex flex-col overflow-hidden rounded-xl border border-border bg-background text-foreground shadow-2xl ring-1 ring-black/5"
      style={style}
      onPointerDown={() => focus(win.id)}
    >
      <div
        className={cn("flex h-10 shrink-0 select-none items-center gap-1 border-b border-border bg-card px-2", !win.maximized && "cursor-move")}
        onPointerDown={onPointerDown("move")}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onDoubleClick={() => toggleMaximize(win.id)}
      >
        <span className="ml-1 h-2 w-2 shrink-0 rounded-full bg-primary" />
        <span className="flex-1 truncate px-2 text-[13px] font-semibold tracking-tight">{tx(win.title)}</span>
        <button title={t("Shell_Minimize")} className={chromeButton} onPointerDown={(e) => e.stopPropagation()} onClick={() => minimize(win.id)}>
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button title={win.maximized ? "Restore" : "Maximize"} className={chromeButton} onPointerDown={(e) => e.stopPropagation()} onClick={() => toggleMaximize(win.id)}>
          {win.maximized ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
        </button>
        <button title={t("Common_Close")} className={cn(chromeButton, "hover:bg-danger/15 hover:text-danger")} onPointerDown={(e) => e.stopPropagation()} onClick={() => close(win.id)}>
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="relative min-h-0 flex-1 overflow-auto">{win.render()}</div>
      {!win.maximized && (
        <div
          className="absolute bottom-0 right-0 h-4 w-4 cursor-nwse-resize [background:linear-gradient(135deg,transparent_50%,hsl(var(--border))_50%)]"
          onPointerDown={onPointerDown("resize")}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
        />
      )}
    </motion.div>
  );
}
