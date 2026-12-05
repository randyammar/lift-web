import { useSyncExternalStore } from "react";

/**
 * The web equivalent of the private DataCenter point INTERNALSTATE_SelectedAssetName plus the
 * SelectAsset / SelectAssetAndBringIntoView messages: the map writes the selected markers' asset names,
 * the overlay search writes the chosen well, and every view that follows "the selected well" reads it.
 */
type Listener = () => void;

let selected: string[] = [];
let version = 0;
const listeners = new Set<Listener>();
const bringIntoViewListeners = new Set<(assetName: string) => void>();

function emit() {
  version++;
  for (const l of listeners) l();
}

export const selection = {
  get: () => selected,
  /** Map marker selection (MainGISViewModel.OnSelectedMarkersChanged → SelectAsset). */
  set(names: string[]) {
    selected = Array.from(new Set(names));
    emit();
  },
  /** Overlay search (OverlayViewModel.SelectWell → SelectAssetAndBringIntoView). */
  selectAndBringIntoView(name: string) {
    if (!selected.includes(name)) selected = [...selected, name];
    else selected = [...selected];
    emit();
    for (const l of bringIntoViewListeners) l(name);
  },
  clear() {
    selected = [];
    emit();
  },
  subscribe(l: Listener): () => void {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  },
  onBringIntoView(l: (assetName: string) => void): () => void {
    bringIntoViewListeners.add(l);
    return () => {
      bringIntoViewListeners.delete(l);
    };
  },
};

export function useSelectedAssets(): string[] {
  return useSyncExternalStore(
    (cb) => selection.subscribe(cb),
    () => selected,
  );
}

/** For tests. */
export function resetSelection() {
  selected = [];
  version = 0;
}

export const selectionVersion = () => version;
