import { setupWorker } from "msw/browser";
import { handlers } from "./handlers";

export const worker = setupWorker(...handlers);

/** Starts the mock gateway. Everything not handled (map tiles, assets) goes to the network. */
export function startDemoBackend() {
  return worker.start({ onUnhandledFrame: "bypass", quiet: true });
}
