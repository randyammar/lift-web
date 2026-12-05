import { AlertTriangle } from "lucide-react";

/** Enso.UI.Components.ErrorOverlayScreen: the view covered by a message card (e.g. "No ESP well selected."). */
export function ErrorOverlayScreen({ message }: { message: string }) {
  return (
    <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/90 backdrop-blur-sm" role="alert">
      <div className="flex max-w-md items-center gap-3 rounded-xl border border-border bg-card px-5 py-4 shadow-lg">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-warning/15 text-warning">
          <AlertTriangle className="h-5 w-5" />
        </span>
        <span className="text-[15px] font-semibold text-foreground">{message}</span>
      </div>
    </div>
  );
}
