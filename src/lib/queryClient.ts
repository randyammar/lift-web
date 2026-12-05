import { QueryClient } from "@tanstack/react-query";

// Single shared instance — imported both by AppProviders (to back the QueryClientProvider) and by
// the login/logout flows (to wipe cached data across a session switch). Without a shared export,
// switching servers/accounts without a full page reload (client-side `navigate`, not
// `location.href`) leaves every previous session's cached query data sitting in memory — e.g.
// logging out of prod and into a local server briefly re-renders prod's dashboard numbers before
// the new session's fetches land.
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});
