import { useEffect, useState } from "react";
import { apiGet, downloadAuthedFile } from "@/lib/api";
import type { ReportJob } from "./model";

export const BASE = "/api/lift-reports/jobs";

/** Polls a gateway report job (the WPF busy indicator's span) until it is done or failed. */
export function useReportJob(start: ReportJob | null) {
  const [job, setJob] = useState<ReportJob | null>(start);
  useEffect(() => {
    setJob(start);
    if (!start || start.status !== "running") return;
    let cancelled = false;
    const tick = async () => {
      try {
        const next = (await apiGet(`${BASE}/${start.id}`)) as ReportJob;
        if (cancelled) return;
        setJob(next);
        if (next.status === "running") timer = window.setTimeout(tick, 1000);
      } catch (e) {
        if (!cancelled) setJob({ ...start, status: "error", message: e instanceof Error ? e.message : "Unable to generate the report." });
      }
    };
    let timer = window.setTimeout(tick, 800);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [start]);
  return job;
}

export const downloadJobFile = (job: ReportJob, index: number) => downloadAuthedFile(`${BASE}/${job.id}/files/${index}`, job.files[index].name);
export const downloadJobZip = (job: ReportJob, zipName: string) => downloadAuthedFile(`${BASE}/${job.id}/files/zip?zipName=${encodeURIComponent(zipName)}`, zipName);
