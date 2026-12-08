// A check's job log, as the PR gate reads it.
import { TERMINAL_COLOR } from "@/lib/terminal-color";
import type { Check, GitHub } from "./github";

// https://github.com/<owner>/<repo>/actions/runs/<run>/job/<job>
const JOB_LINK =
  /^https:\/\/github\.com\/([^/]+\/[^/]+)\/actions\/runs\/\d+\/job\/(\d+)/;

/**
 * The lines of the check's job log, without the colours and the timestamps
 * the runner adds: the jobs API serves a finished job's log while the rest of
 * its run goes on. "no job" for a check that isn't one, such as a status.
 */
export function jobLines(
  { link }: Check,
  github: GitHub
): string[] | "no job" | "unreadable" {
  const job = JOB_LINK.exec(link);
  if (!job) return "no job";
  try {
    return github
      .jobLog(job[1] ?? "", job[2] ?? "")
      .replace(TERMINAL_COLOR, "")
      .split("\n")
      .map((line) => line.replace(/^[0-9T:.-]+Z /, ""));
  } catch {
    return "unreadable";
  }
}
