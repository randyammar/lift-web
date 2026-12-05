import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { cn } from "@ds/utils/cn";

/** EnsoMenuItem: an icon button the view adds to its frame header (IconPath = a VectorIcons key). */
export type FrameMenuItem = {
  icon: string;
  toolTip: string;
  onClick: () => void;
  disabled?: boolean;
  /** A bitmap IconPath (e.g. NyblIcons\monitoring.png) instead of a VectorIcons key. */ image?: string;
};

type FrameControls = {
  setTitle: (title: string | null) => void;
  setMenuItems: (items: FrameMenuItem[]) => void;
};

const FrameContext = createContext<FrameControls | null>(null);

/** Holds what the view inside a frame (foreground view or child window) asks the header to show. */
export function useFrameState() {
  const [title, setTitle] = useState<string | null>(null);
  const [menuItems, setMenuItems] = useState<FrameMenuItem[]>([]);
  // A new controls object each render re-runs the views' frame effects, which set state here again — an endless loop.
  const controls = useMemo<FrameControls>(() => ({ setTitle, setMenuItems }), []);
  return { title, menuItems, controls };
}

export function FrameProvider({ controls, children }: { controls: FrameControls; children: ReactNode }) {
  return <FrameContext.Provider value={controls}>{children}</FrameContext.Provider>;
}

/** GetHeader() bound to a view-model Title (EnsoBindableItem). */
export function useViewTitle(title: string | null) {
  const frame = useContext(FrameContext);
  useEffect(() => {
    frame?.setTitle(title);
  }, [frame, title]);
  useEffect(() => () => frame?.setTitle(null), [frame]);
}

/** GetMenuItems() bound to a view-model list (e.g. SelectedTabMenuItems). Pass a memoised array. */
export function useViewMenuItems(items: FrameMenuItem[]) {
  const frame = useContext(FrameContext);
  useEffect(() => {
    frame?.setMenuItems(items);
  }, [frame, items]);
  useEffect(() => () => frame?.setMenuItems([]), [frame]);
}

/** Icons whose colours carry meaning (alarm severities, well up / down, start / stop) keep their own colours. */
const MULTICOLOR = /^(Alarm|Well(Up|Down|Tripped)|Start|Stop|NotificationGroup|Email|Message)/;

/**
 * A VectorIcons.xaml key (converted one-to-one to /lift/vector/*.svg). Single-colour icons are drawn as a mask in
 * `currentColor`, so they follow the theme like every other icon; multicolour ones keep their colours.
 */
export function VectorIcon({ name, size = 20, className, original }: { name: string; size?: number; className?: string; original?: boolean }) {
  const src = `/lift/vector/${name}.svg`;
  if (original || MULTICOLOR.test(name)) {
    return <img src={src} alt="" width={size} height={size} className={className} style={{ width: size, height: size }} />;
  }
  return (
    <span
      aria-hidden
      data-icon={name}
      className={cn("inline-block shrink-0 bg-current", className)}
      style={{ width: size, height: size, maskImage: `url(${src})`, WebkitMaskImage: `url(${src})`, maskSize: "contain", WebkitMaskSize: "contain", maskRepeat: "no-repeat", WebkitMaskRepeat: "no-repeat", maskPosition: "center", WebkitMaskPosition: "center" }}
    />
  );
}
