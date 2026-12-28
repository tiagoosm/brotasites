import { CLIENT_FIX_PREFIX } from "@brotasites/schema/job-error";

/** E64: sites stopped by the client's own answers left out, as a PostgREST `or` filter. */
export const notClientFixFilter = `status_message.is.null,status_message.not.like."${CLIENT_FIX_PREFIX}%"`;
