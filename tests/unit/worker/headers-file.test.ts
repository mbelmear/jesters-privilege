/**
 * @jest-environment node
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import JSON5 from "json5";
import { repoRoot } from "../../paths";

// Cloudflare doesn't apply a _headers rule to a Worker that runs first
// (developers.cloudflare.com/workers/static-assets/headers, Custom headers),
// so one would change nothing. #346's brief chose one; the Worker sets the
// header instead (src/worker/index.ts). A list of routes in run_worker_first
// runs the Worker first for those alone, leaving _headers working elsewhere.
describe("static assets headers", () => {
  it("has no public/_headers while the Worker runs first for every request", () => {
    const config = JSON5.parse<{ assets?: { run_worker_first?: unknown } }>(
      readFileSync(join(repoRoot, "wrangler.jsonc"), "utf8")
    );
    expect({
      runsFirst: config.assets?.run_worker_first === true,
      headersFile: existsSync(join(repoRoot, "public", "_headers")),
    }).not.toEqual({ runsFirst: true, headersFile: true });
  });
});
