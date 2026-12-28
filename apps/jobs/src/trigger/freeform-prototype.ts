import { task } from "@trigger.dev/sdk";
import {
  type PrototypePayload,
  prototypeDepsFromEnv,
  runPrototype,
} from "../freeform/prototype.js";

// E64, step 6: the prototype of the engine where the AI writes the page. No schedule: run by hand
// from the Trigger.dev dashboard, after the owner's OK for the cost (docs/freeform.md). One at a
// time and no retry, so the cap is never doubled. The answer holds every drawing; nothing is
// written to the database. With `siteId` an existing site is read and drawn again, as a copy.
export const freeformPrototype = task({
  id: "freeform-prototype",
  machine: "large-1x",
  maxDuration: 3600,
  queue: { concurrencyLimit: 1 },
  retry: { maxAttempts: 1 },
  run: (payload: PrototypePayload) =>
    runPrototype(payload ?? {}, prototypeDepsFromEnv(process.env)),
});
