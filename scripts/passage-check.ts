// Nightly's check that the live Passage endpoint gives a passage (retro of
// #363). The logic is src/lib/passage-check.ts; this wires in the network. It
// prints none of the passage's text, so an agent may run it.
// Usage: npm run passage-check
import { site } from "@/content/site";
import { errorMessage, fetchWithTimeout } from "@/lib/download";
import { PASSAGE_FAILURE, runPassageCheck } from "@/lib/passage-check";

runPassageCheck({
  fetch: fetchWithTimeout,
  siteUrl: site.url,
  log: (line) => console.log(line),
}).then(
  (code) => {
    process.exitCode = code;
  },
  // A crash keeps the failure prefix, so the nightly report names it.
  (error: unknown) => {
    console.log(`::error::${PASSAGE_FAILURE}: ${errorMessage(error)}`);
    process.exitCode = 1;
  }
);
