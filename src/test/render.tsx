import type { ReactElement, ReactNode } from "react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { render, type RenderOptions } from "@testing-library/react";
import { AppProviders } from "@/app/providers";
import { DownloadManagerProvider } from "@/lib/DownloadManagerContext";
import { setSessionId, setUsername } from "@/lib/api";

type RenderWithProvidersOptions = RenderOptions & {
  /** Initial history entries for MemoryRouter (defaults to just `route`). */
  route?: string;
  /** A router <Route path> to mount `ui` at, e.g. "/reports".
   *  Defaults to "*" (matches any route, ui always renders) when omitted. */
  path?: string;
  /** Seeds localStorage with a session before render, as if the user were already logged in. */
  session?: { sessionId?: string; username?: string } | boolean;
  /** Skip DownloadManagerProvider (a few tests construct their own). Defaults to included. */
  withDownloadManager?: boolean;
};

/** Wraps `ui` with every provider the real app tree supplies (query client, theme, i18n
 *  direction, router, download tray) so feature components render exactly as they do in the app. */
export function renderWithProviders(ui: ReactElement, options: RenderWithProvidersOptions = {}) {
  const { route = "/", path = "*", session, withDownloadManager = true, ...renderOptions } = options;

  if (session) {
    const s = session === true ? {} : session;
    setSessionId(s.sessionId ?? "test-session-id");
    setUsername(s.username ?? "testuser");
  }

  function Wrapper({ children }: { children: ReactNode }) {
    const body = withDownloadManager ? <DownloadManagerProvider>{children}</DownloadManagerProvider> : children;
    return (
      <AppProviders>
        <MemoryRouter initialEntries={[route]}>
          <Routes>
            <Route path={path} element={body} />
          </Routes>
        </MemoryRouter>
      </AppProviders>
    );
  }

  return render(ui, { wrapper: Wrapper, ...renderOptions });
}

export * from "@testing-library/react";
