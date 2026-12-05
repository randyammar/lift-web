import { memo, Suspense, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, ExternalLink, Printer, X } from "lucide-react";
import { isThemedIcon, ThemedIcon } from "@/components/enso/ThemedIcon";
import { SkeletonView } from "@ds/components/skeletons";
import { cn } from "@ds/utils/cn";
import { useShellNavigation } from "./navigation";
import { useWindowActions } from "./windows";
import { headerOf, type ViewDef } from "./viewRegistry";
import { FrameProvider, useFrameState, VectorIcon } from "./frameContext";
import { useTranslation } from "react-i18next";
import { tx } from "@/lib/i18n";

/** Placeholder while a view (or its data) loads. */
export function ViewLoading() {
  return (
    <div className="h-full w-full bg-background/60">
      <SkeletonView />
    </div>
  );
}

/** Renders a registered view (lazy) with its payload. Memoised: the frame's header state must not re-render the view. */
export const ViewContent = memo(function ViewContent({ view, payload, inWindow }: { view: ViewDef; payload: Record<string, string>; inWindow?: boolean }) {
  const Component = view.component;
  return (
    <Suspense fallback={<ViewLoading />}>
      <Component payload={payload} inWindow={inWindow} />
    </Suspense>
  );
});

function FrameButton({ title, onClick, disabled, children, className }: { title: string; onClick?: () => void; disabled?: boolean; children: ReactNode; className?: string }) {
  return (
    <button title={title} aria-label={title} disabled={disabled} onClick={onClick} className={cn("ds-icon-button h-8 w-8 [&_svg]:h-4 [&_svg]:w-4", className)}>
      {children}
    </button>
  );
}

/**
 * EnsoContentControl — the chrome every foreground view gets: back / forward and print on the left with the view's
 * own menu items, the view header in the middle, pop out and close on the right.
 */
export function ViewFrame({ view, payload, children }: { view: ViewDef; payload: Record<string, string>; children?: ReactNode }) {
  const { t } = useTranslation();
  const nav = useShellNavigation();
  const windows = useWindowActions();
  const frame = useFrameState();
  const header = frame.title ?? headerOf(view, payload);

  const popOut = () => {
    windows.open(header, () => <ViewContent view={view} payload={payload} inWindow />, { width: 1100, height: 700 });
    nav.closeForeground();
  };

  return (
    <div
      className="flex h-full w-full flex-col overflow-hidden rounded-xl border border-border bg-background text-foreground shadow-2xl ring-1 ring-black/5"
      data-view={view.key}
      id="enso-print-root"
    >
      {view.showHeader !== false && (
        <div className="grid h-11 shrink-0 grid-cols-[1fr_auto_1fr] items-center border-b border-border bg-card px-2 print:hidden">
          <div className="flex items-center gap-0.5">
            <FrameButton title={t("Shell_GoBack")} onClick={nav.back}>
              <ArrowLeft />
            </FrameButton>
            <FrameButton title={t("Shell_GoForward")} onClick={nav.forward}>
              <ArrowRight />
            </FrameButton>
            <span className="mx-1.5 h-5 w-px bg-border" />
            <FrameButton title={t("Common_Print")} onClick={() => window.print()}>
              <Printer />
            </FrameButton>
            {frame.menuItems.length > 0 && <span className="mx-1.5 h-5 w-px bg-border" />}
            {frame.menuItems.map((m, i) => (
              <FrameButton key={i} title={m.toolTip} disabled={m.disabled} onClick={m.onClick}>
                {/* WPF menu bitmaps are drawn as theme-coloured line icons (ThemedIcon); unknown ones stay bitmaps. */}
                {m.image ? <ThemedIcon src={m.image} size={isThemedIcon(m.image) ? 16 : 20} /> : <VectorIcon name={m.icon} size={18} />}
              </FrameButton>
            ))}
          </div>
          <h2 className="truncate px-4 text-center text-[14px] font-semibold tracking-tight text-foreground">{tx(header)}</h2>
          <div className="flex items-center justify-end gap-0.5">
            {!view.hidePopOut && (
              <FrameButton title={t("Shell_PopOut")} onClick={popOut}>
                <ExternalLink />
              </FrameButton>
            )}
            <span className="mx-1.5 h-5 w-px bg-border" />
            <FrameButton
              title={t("Common_Close")}
              className="hover:bg-danger/15 hover:text-danger"
              onClick={() => {
                view.onClose?.();
                nav.closeForeground();
              }}
            >
              <X />
            </FrameButton>
          </div>
        </div>
      )}
      <FrameProvider controls={frame.controls}>
        <div className="relative min-h-0 flex-1 overflow-auto">{children ?? <ViewContent view={view} payload={payload} />}</div>
      </FrameProvider>
    </div>
  );
}
