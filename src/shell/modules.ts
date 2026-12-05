// UI module GUIDs (UIModuleI.GetGuid) of the modules the LIFT client loads, and the ones its views link to
// (Enso.Sole.Lift.Overview.UI.InternalStateVariables, Enso.GIS.Common.UI.InternalStateVariables).
export const MODULES = {
  GIS: "0985e84d-cc3f-4e07-b9b5-8b9906f218a0",
  OVERVIEW: "31c37e9b-4a50-49a5-a4de-cdedf676fb29",
  ESP_MONITORING: "a0a98d61-0791-4dc7-8f44-37a6734ae8d0",
  ESP_MONITORING_REPORT: "4ee1eb0f-de92-40e0-bc0a-d020356ede43",
  ESP_OPTIMIZATION: "93b5bec8-b1ad-424a-8f5b-1589c2b787ca",
  ESP_RATES: "c297d8a1-0b1e-470c-a7b0-f275a31ee3c7",
  SRP_MONITORING: "3744d2d4-9fb0-46e4-835c-fd4541dac220",
  PCP: "7c5596a4-3601-40c8-8819-91413f307e2e",
  WELL_TEST: "a6389749-48f9-447c-b6ca-a53a91bf3ebd",
  LIFT_REPORTS: "9a95deb5-9ccd-4367-8e4b-e87d760646d8",
  KNOWLEDGE_MANAGEMENT: "6263f7e2-ce38-41fd-b1fe-f01ae4a7b3f3",
  MAINTENANCE_SCHEDULER: "4de9c8fc-8f1c-591e-927a-759dfa27b004",
  PUMP_CONTROL: "b38e0b0d-7941-41dd-81bd-e5df2ed147fc",
  VALIANT_DASHBOARD: "a1b203b1-c87b-49ef-a263-60a48be21e64",
} as const;

export const sameGuid = (a: string | null | undefined, b: string | null | undefined) =>
  !!a && !!b && a.toLowerCase() === b.toLowerCase();
