import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { server } from "@/test/msw/server";
import { API_BASE } from "@/lib/api";
import { DownloadManagerProvider, useDownloadManager } from "./DownloadManagerContext";

function setup() {
  return renderHook(() => useDownloadManager(), { wrapper: DownloadManagerProvider });
}

describe("DownloadManagerContext", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("throws when used outside the provider", () => {
    expect(() => renderHook(() => useDownloadManager())).toThrow(/must be used within/i);
  });

  it("polls a running job, tracks percent/step, then downloads and marks it done", async () => {
    let call = 0;
    server.use(
      http.get(`${API_BASE}/api/reports/jobs/job-1`, () => {
        call++;
        if (call === 1) return HttpResponse.json({ status: "running", percent: 40, step: "Rendering..." });
        return HttpResponse.json({ status: "done", percent: 100, step: "", fileName: "Report.pdf" });
      }),
      http.get(`${API_BASE}/api/reports/jobs/job-1/save`, () =>
        new HttpResponse(new ArrayBuffer(8), { headers: { "Content-Type": "application/pdf", "Content-Length": "8" } })
      )
    );
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    const { result } = setup();
    act(() => result.current.startDownload({ jobId: "job-1", fileName: "Report.pdf" }));

    await waitFor(() => expect(result.current.downloads[0]?.percent).toBe(40));
    expect(result.current.downloads[0].step).toBe("Rendering...");

    await vi.advanceTimersByTimeAsync(1500);
    await waitFor(() => expect(result.current.downloads[0]?.status).toBe("done"));
    expect(clickSpy).toHaveBeenCalled();
  });

  it("marks a job as error and stops polling", async () => {
    server.use(
      http.get(`${API_BASE}/api/reports/jobs/job-2`, () =>
        HttpResponse.json({ status: "error", percent: 0, step: "", error: "Render failed" })
      )
    );

    const { result } = setup();
    act(() => result.current.startDownload({ jobId: "job-2", fileName: "Report.pdf" }));

    await waitFor(() => expect(result.current.downloads[0]?.status).toBe("error"));
    expect(result.current.downloads[0].error).toBe("Render failed");
  });

  it("treats a failed status check as an error", async () => {
    server.use(http.get(`${API_BASE}/api/reports/jobs/job-3`, () => new HttpResponse(null, { status: 500 })));

    const { result } = setup();
    act(() => result.current.startDownload({ jobId: "job-3", fileName: "Report.pdf" }));

    await waitFor(() => expect(result.current.downloads[0]?.status).toBe("error"));
  });

  it("dismiss removes the entry and revokes its blob URL", async () => {
    server.use(
      http.get(`${API_BASE}/api/reports/jobs/job-4`, () => HttpResponse.json({ status: "done", percent: 100, step: "", fileName: "R.pdf" })),
      http.get(`${API_BASE}/api/reports/jobs/job-4/save`, () => new HttpResponse(new ArrayBuffer(4)))
    );
    const revokeSpy = vi.spyOn(URL, "revokeObjectURL");

    const { result } = setup();
    act(() => result.current.startDownload({ jobId: "job-4", fileName: "R.pdf" }));
    await waitFor(() => expect(result.current.downloads[0]?.status).toBe("done"));

    const id = result.current.downloads[0].id;
    act(() => result.current.dismiss(id));

    expect(result.current.downloads).toHaveLength(0);
    expect(revokeSpy).toHaveBeenCalled();
  });

  it("clearFinished keeps running jobs but removes done/error ones", async () => {
    server.use(
      http.get(`${API_BASE}/api/reports/jobs/job-5`, () => HttpResponse.json({ status: "error", percent: 0, step: "", error: "x" })),
      http.get(`${API_BASE}/api/reports/jobs/job-6`, () => HttpResponse.json({ status: "running", percent: 10, step: "..." }))
    );

    const { result } = setup();
    act(() => {
      result.current.startDownload({ jobId: "job-5", fileName: "a.pdf" });
      result.current.startDownload({ jobId: "job-6", fileName: "b.pdf" });
    });

    await waitFor(() => expect(result.current.downloads.find((d) => d.jobId === "job-5")?.status).toBe("error"));

    act(() => result.current.clearFinished());

    expect(result.current.downloads).toHaveLength(1);
    expect(result.current.downloads[0].jobId).toBe("job-6");
  });
});
