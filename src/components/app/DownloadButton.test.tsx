import { describe, expect, it } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { server } from "@/test/msw/server";
import { renderWithProviders } from "@/test/render";
import { API_BASE } from "@/lib/api";
import { DownloadButton } from "./DownloadButton";
import { useDownloadManager } from "@/lib/DownloadManagerContext";

// A tiny harness that starts a download via the real context, then renders DownloadButton on
// top of it — mirrors how AppHeader composes them.
function Harness() {
  const { startDownload } = useDownloadManager();
  return (
    <>
      <button onClick={() => startDownload({ jobId: "job-1", fileName: "Report.pdf" })}>start</button>
      <DownloadButton />
    </>
  );
}

describe("DownloadButton", () => {
  it("renders nothing when there are no downloads", () => {
    renderWithProviders(<DownloadButton />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("shows a spinner while running, then a dropdown with the job's progress", async () => {
    server.use(
      http.get(`${API_BASE}/api/reports/jobs/job-1`, () => HttpResponse.json({ status: "running", percent: 55, step: "Rendering..." }))
    );

    renderWithProviders(<Harness />);
    await userEvent.click(screen.getByText("start"));

    // The tray trigger only mounts once `downloads` is non-empty (starting is synchronous).
    const trigger = await screen.findByRole("button", { name: /download/i });
    await userEvent.click(trigger);

    await waitFor(() => expect(screen.getByText("Report.pdf")).toBeInTheDocument(), { timeout: 3000 });
    expect(screen.getByText("Rendering...")).toBeInTheDocument();
  });

  it("dismiss removes a finished entry from the tray", async () => {
    server.use(
      http.get(`${API_BASE}/api/reports/jobs/job-1`, () => HttpResponse.json({ status: "error", percent: 0, step: "", error: "boom" })),
    );

    renderWithProviders(<Harness />);
    await userEvent.click(screen.getByText("start"));

    const trigger = await screen.findByRole("button", { name: /download/i });
    await userEvent.click(trigger);
    await waitFor(() => expect(screen.getByText("boom")).toBeInTheDocument(), { timeout: 3000 });

    // Dismiss is the tray's own X button — the only other button once the dropdown is open.
    const dismissButton = screen.getAllByRole("button").find((b) => b !== trigger)!;
    await userEvent.click(dismissButton);

    await waitFor(() => expect(screen.queryByText("boom")).not.toBeInTheDocument());
  });
});
