// Nightly's check that the live Passage endpoint still gives a passage (retro
// of #363). A refused key or a changed ESV API would leave the passage panel
// (src/components/passage-panel.tsx) with only its link, and nothing would
// show it but the Worker's logs, which no agent can read.
// scripts/passage-check.ts wires in the network.
import { errorMessage, type Fetch, type TextResponse } from "./download";

export type PassageCheckEnv = {
  fetch: Fetch;
  // The live site, such as https://jestersprivilegepodcast.com.
  siteUrl: string;
  // Workflow-command log lines (::notice::, ::error::).
  log: (line: string) => void;
};

/** Exactly what the failure lines start with, for the nightly report. */
export const PASSAGE_FAILURE = "Passage check failed";

// A verse few visitors ask for: the edge keeps an answer for an hour, so one
// they had just asked for would pass on it after the key stopped working.
const REFERENCE = "1 Chronicles 1:24";

// What is wrong with an answer, or null when it holds the passage. It quotes
// only the endpoint's own error: no AI may read the ESV's text (ADR 0006), and
// agents read these logs.
function problemWith(status: number, body: string): string | null {
  let answer: unknown;
  try {
    answer = JSON.parse(body);
  } catch {
    answer = null;
  }
  if (typeof answer === "object" && answer !== null) {
    if ("error" in answer) {
      return `answered ${status} ${JSON.stringify(answer.error)}`;
    }
    if (
      status === 200 &&
      "ok" in answer &&
      answer.ok === true &&
      "reference" in answer &&
      answer.reference === REFERENCE &&
      "html" in answer &&
      typeof answer.html === "string" &&
      answer.html !== ""
    ) {
      return null;
    }
  }
  return `answered ${status} without the passage`;
}

/**
 * Asks the live endpoint for one verse and logs how it went. Returns the exit
 * code: 1 when it gave no passage, so Nightly fails and opens its issue.
 */
export async function runPassageCheck({
  fetch,
  siteUrl,
  log,
}: PassageCheckEnv): Promise<number> {
  const query = new URLSearchParams({ reference: REFERENCE });
  const address = `${siteUrl}/api/passage?${query}`;
  let problem: string | null;
  try {
    const response: TextResponse = await fetch(address);
    problem = problemWith(response.status, await response.text());
  } catch (error: unknown) {
    problem = `couldn't be reached: ${errorMessage(error)}`;
  }
  if (problem !== null) {
    log(`::error::${PASSAGE_FAILURE}: ${address} ${problem}`);
    return 1;
  }
  log(`::notice::The Passage endpoint is answering: it gave ${REFERENCE}`);
  return 0;
}
