// The Episode writer's eval: has each model named clean and write Episodes 1
// to 3, and scores them (src/lib/writer-eval.ts). It costs money, so it prints
// an estimate and asks before spending; without a key it stops at the estimate.
// Usage (docs/episode-writer.md, The eval, says how to read what it saves):
//   npm run writer-eval -- <model> [<model> …]
// ANTHROPIC_API_KEY pays for it. What the models wrote goes in .writer-eval/,
// which git ignores: it can name the Jesters' families.
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline/promises";
import { content } from "@/content";
import { droppedLinks } from "@/content/dropped-links";
import { site } from "@/content/site";
import { claudeModel } from "@/lib/claude";
import { fetchWithTimeout } from "@/lib/download";
import { SPELLINGS } from "@/lib/hard-names";
import { runWriterEval, siteLookup } from "@/lib/writer-eval";
import { recapRules } from "./recap-rules";
import { evalEpisodes } from "./writer-eval-episodes";

const key = process.env.ANTHROPIC_API_KEY;
const now = new Date();
const out = join(
  ".writer-eval",
  now.toISOString().slice(0, 16).replace(":", "")
);

// Anything but "yes" spends nothing, and so does no answer at all.
async function confirm(question: string): Promise<boolean> {
  const lines = createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  const closed = new Promise<string>((resolve) =>
    lines.once("close", () => resolve(""))
  );
  const answer = await Promise.race([
    lines.question(`${question} Type yes to go on: `),
    closed,
  ]);
  lines.close();
  return answer.trim().toLowerCase() === "yes";
}

runWriterEval(
  process.argv.slice(2),
  evalEpisodes(),
  {
    ask: key ? (model, spent) => claudeModel(key, { model, spent }) : null,
    lookUpPassage: siteLookup(site.url, fetchWithTimeout),
    confirm,
    save: async (path, text) => {
      const file = join(out, path);
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, text);
      console.log(`Saved ${file}`);
    },
    log: (line) => console.log(line),
    now,
  },
  {
    voiceGuide: content.voiceGuide,
    ...recapRules,
    droppedLinks,
    spellings: SPELLINGS,
  }
).then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  }
);
