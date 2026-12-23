// The Transcribe workflow's Episode writer step (#359, ADR 0006): asks Claude
// for the AI-written pieces each Episode with a Transcript still lacks, and
// writes them into the checkout of the `transcripts` branch, which the workflow
// commits and pushes. The logic is src/lib/episode-writer.ts;
// this wires in the feed, the files, and Claude.
//
// Usage (run by .github/workflows/transcribe.yml, with FEED=live):
//   npm run episode-writer
// TRANSCRIPTS_DIR is the branch's checkout. ANTHROPIC_API_KEY turns the writer
// on: with it, every Episode written costs money. ESV_API_KEY lets it check
// each Scripture Margin note with the ESV API. A pull request's run
// (PULL_REQUEST=true) never asks Claude, nor the ESV API. GH_TOKEN lets gh open
// the issue for a piece given up after its third try.
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { content } from "@/content";
import { droppedLinks } from "@/content/dropped-links";
import { feed } from "@/content/feed";
import { fetchWithTimeout } from "@/lib/download";
import { runEpisodeWriter } from "@/lib/episode-writer";
import { SPELLINGS } from "@/lib/hard-names";
import { loadTranscriptText } from "@/lib/transcript";
import { esvLookup } from "@/worker/adapters";
import { fileReport } from "./failed-run";
import { recapRules } from "./recap-rules";

const dir = process.env.TRANSCRIPTS_DIR;
if (!dir) throw new Error("TRANSCRIPTS_DIR isn't set");
const inBranch = (fileName: string) => join(dir, fileName);
const saved = async (fileName: string) =>
  existsSync(inBranch(fileName)) ? readFile(inBranch(fileName), "utf8") : null;
const esvKey = process.env.ESV_API_KEY;
const pullRequest = process.env.PULL_REQUEST === "true";

// THROWAWAY (#368), never to merge: shows the writer opening its issue with the
// job's own token. One Episode, its cleaned Transcript on its last try, and a
// stand-in for Claude that always fails, so nothing is paid for.
const lastTry = JSON.stringify({
  transcript: { status: "failed", reason: "a test for #368", tries: 2 },
});

async function main(): Promise<number> {
  return runEpisodeWriter(
    (await feed.freshEpisodes()).slice(0, 1),
    {
      saved: async (fileName) =>
        fileName.endsWith(".json")
          ? lastTry
          : fileName.endsWith(".cleaned.vtt")
            ? null
            : saved(fileName),
      transcript: (episode) =>
        loadTranscriptText(episode, {
          fetch: fetchWithTimeout,
          saved,
          warn: (message) => console.log(`::warning::${message}`),
        }),
      // runEpisodeWriter never asks on a pull request either; with no model to
      // ask, a bug there can't spend money.
      model: async () => {
        throw new Error("a stand-in for Claude, failing for #368's test");
      },
      lookUpPassage:
        esvKey && !pullRequest ? esvLookup(esvKey, fetchWithTimeout) : null,
      save: (fileName, text) => writeFile(inBranch(fileName), text),
      // Adds to the Episode's issue if one is still open.
      openIssue: async (title, body) =>
        fileReport(
          `Test for #368, please ignore: ${title}`,
          `**This is a test (#368). Nothing failed.** Below is what a real one says.\n\n${body}`,
          false
        ),
      log: (line) => console.log(line),
    },
    {
      voiceGuide: content.voiceGuide,
      ...recapRules,
      droppedLinks,
      spellings: SPELLINGS,
    },
    {
      now: new Date(),
      anyAge: true,
      pullRequest: false,
    }
  );
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  }
);
