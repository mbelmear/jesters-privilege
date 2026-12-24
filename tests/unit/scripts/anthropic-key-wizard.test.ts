/**
 * @jest-environment node
 */
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { JOBS } from "@/lib/claude";
import { repoRoot, scriptsDir } from "../../paths";

// The wizard reads the writer's models out of src/lib/claude.ts as text. #360
// renamed what it looked for there, and no test would have said so.
describe("the Anthropic key wizard's check of the key", () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "key-wizard-"));
  });
  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it("asks about every model the writer uses, keeping the key off the command line", () => {
    const wizard = readFileSync(
      join(scriptsDir, "anthropic-key-wizard.sh"),
      "utf8"
    );
    const checkKey = /^check_key\(\) \{\n[\s\S]*?^\}\n/m.exec(wizard)?.[0];
    // Keeps its arguments, and answers as Anthropic's Models API does for a
    // model the key can use. Made up, cut to the fields the wizard reads.
    const curl = join(dir, "curl");
    writeFileSync(
      curl,
      `#!/usr/bin/env bash\ncat >/dev/null\necho "$*" >> "${dir}/calls"\necho '{"type":"model","display_name":"A Claude"}'\n`
    );
    chmodSync(curl, 0o755);

    const result = spawnSync(
      "bash",
      ["-c", `set -euo pipefail\n${checkKey ?? ""}\ncheck_key`],
      {
        cwd: repoRoot,
        encoding: "utf8",
        env: {
          ...process.env,
          PATH: `${dir}:${process.env.PATH ?? ""}`,
          ANTHROPIC_API_KEY: "made-up-key",
        },
      }
    );

    expect(result).toMatchObject({ status: 0, stderr: "" });
    const calls = readFileSync(join(dir, "calls"), "utf8");
    const asked = [...calls.matchAll(/\/v1\/models\/(\S+)/g)].map(([, m]) => m);
    expect(new Set(asked)).toEqual(
      new Set(Object.values(JOBS).map(({ model }) => model))
    );
    expect(calls).not.toContain("made-up-key");
  });
});

describe("the Anthropic key wizard's renewal ticket", () => {
  const ticketFor = (expires: string) => {
    const wizard = readFileSync(
      join(scriptsDir, "anthropic-key-wizard.sh"),
      "utf8"
    );
    const body = /^renewal_ticket\(\) \{\n[\s\S]*?^\}\n/m.exec(wizard)?.[0];
    return spawnSync(
      "bash",
      [
        "-c",
        `set -euo pipefail\n${body ?? ""}\nrenewal_ticket "$1"`,
        "-",
        expires,
      ],
      { encoding: "utf8" }
    );
  };

  it("opens one due 16 days before the key expires", () => {
    const { status, stdout } = ticketFor("2099-12-31");
    expect(status).toBe(0);
    expect(new URL(stdout.trim()).searchParams.get("title")).toBe(
      "Renew ANTHROPIC_API_KEY by 2099-12-15 (it expires 2099-12-31)"
    );
  });

  it("never opens one already overdue", () => {
    const day = (from: number) =>
      new Date(Date.now() + from * 86_400_000).toISOString().slice(0, 10);
    const { stdout } = ticketFor(day(3));
    const title = new URL(stdout.trim()).searchParams.get("title") ?? "";
    // Either day, should midnight pass in between.
    expect([day(0), day(-1)]).toContain(/by (\S+)/.exec(title)?.[1]);
  });

  it.each(["soon", "2099-02-30", "12/31/2099", "2026-01-01"])(
    "refuses %s, which isn't a date to come",
    (given) => {
      expect(ticketFor(given)).toMatchObject({ status: 1, stdout: "" });
    }
  );
});
