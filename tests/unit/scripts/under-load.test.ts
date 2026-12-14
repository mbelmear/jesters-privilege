/**
 * @jest-environment node
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { join } from "node:path";
import { scriptsDir } from "../../paths";

const script = join(scriptsDir, "under-load.sh");
// Two busy loops and no warm-up keep the test quick; a real run uses one per
// core and gives them 15 s first.
const env = { ...process.env, UNDER_LOAD_CORES: "2", UNDER_LOAD_WARMUP: "0" };

// The busy loops the script started: children of the command's parent.
const listLoops = "pgrep -P $PPID -x yes | tr '\\n' ' '";

const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
// A script that never stops its loops would hang here instead of failing, so
// each run gets ten seconds and is then killed outright: SIGTERM would only
// reach the script's own trap.
const run = (args: string[]) =>
  spawnSync(script, args, {
    env,
    encoding: "utf8",
    timeout: 10_000,
    killSignal: "SIGKILL",
  });
// Every pid a run reports, so a script that leaves one running fails its
// test without leaving the process behind.
let reported: number[] = [];
const pidsIn = (text: string) => {
  const pids = text.trim().split(/\s+/).filter(Boolean).map(Number);
  reported.push(...pids);
  return pids;
};
let child: ChildProcess | undefined;
afterEach(() => {
  // The interrupt test's script leads a process group of its own.
  if (child?.pid !== undefined && child.exitCode === null) {
    try {
      process.kill(-child.pid, "SIGKILL");
    } catch {
      // Already gone.
    }
  }
  child = undefined;
  for (const pid of reported.filter(alive)) process.kill(pid, "SIGKILL");
  reported = [];
});

describe("running a command under load", () => {
  it("runs it beside one busy loop per core, and stops them when it ends", () => {
    const result = run(["sh", "-c", listLoops]);
    expect(result.status).toBe(0);
    const loops = pidsIn(result.stdout);
    expect(loops).toHaveLength(2);
    expect(loops.filter(alive)).toEqual([]);
  });

  it("exits with the command's own status", () => {
    expect(run(["sh", "-c", "exit 3"]).status).toBe(3);
  });

  it("prints the load average before and after the command", () => {
    const { stderr } = run(["true"]);
    expect(stderr).toMatch(/^Under load:.*load average/m);
    expect(stderr).toMatch(/^After:.*load average/m);
  });

  it("stops the busy loops and the command when it is interrupted", async () => {
    // The command prints its own pid, then the loops', then becomes the sleep.
    // In a process group of its own, so the interrupt reaches the whole
    // group, as Ctrl-C in a terminal does.
    const started = spawn(
      script,
      ["sh", "-c", `echo $$ $(${listLoops}); exec sleep 30`],
      { env, detached: true }
    );
    child = started;
    let out = "";
    await new Promise<void>((resolve) => {
      started.stdout.on("data", (chunk: Buffer) => {
        out += chunk.toString();
        if (out.includes("\n")) resolve();
      });
    });
    const [command, ...loops] = pidsIn(out);
    expect(command).not.toBeNaN();
    expect(loops).toHaveLength(2);
    const ended = new Promise<number | null>((resolve) => {
      started.on("exit", (code) => resolve(code));
      setTimeout(() => resolve(null), 3000).unref();
    });
    // kill(-0) would reach Jest's own process group.
    if (started.pid === undefined) throw new Error("the script didn't start");
    process.kill(-started.pid, "SIGINT");
    expect(await ended).toBe(130);
    expect([command, ...loops].filter(alive)).toEqual([]);
  });

  it("refuses to run without a command", () => {
    const result = run([]);
    expect(result.status).toBe(2);
    expect(result.stderr).toMatch(/Usage: npm run under-load -- <command>/);
  });
});
