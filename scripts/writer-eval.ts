// The Episode writer's eval: has each model named clean and write Episodes 1
// to 3, and scores them (src/lib/writer-eval.ts). It costs money, so it prints
// an estimate and asks before spending; with no keyboard, as in Claude Code, it
// stops at the estimate.
// Usage (docs/episode-writer.md, The eval, says how to read what it saves):
//   npm run writer-eval -- <model> [<model> …]
// It asks for the key that pays, and reads none from the environment: a key
// exported in a terminal reaches every program started there. What the models
// wrote goes in .writer-eval/, which git ignores: it can name the Jesters'
// families.
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { content } from "@/content";
import { droppedLinks } from "@/content/dropped-links";
import { site } from "@/content/site";
import { claudeModel } from "@/lib/claude";
import { fetchWithTimeout } from "@/lib/download";
import { SPELLINGS } from "@/lib/hard-names";
import { runWriterEval, siteLookup } from "@/lib/writer-eval";
import { recapRules } from "./recap-rules";
import { askHidden, askYes, hasKeyboard } from "./typed-input";
import { evalEpisodes } from "./writer-eval-episodes";

const now = new Date();
const out = join(
  ".writer-eval",
  now.toISOString().slice(0, 16).replace(":", "")
);

runWriterEval(
  process.argv.slice(2),
  evalEpisodes(),
  {
    connect: hasKeyboard()
      ? async () => {
          const key = await askHidden("Paste the key that pays for it");
          return key === ""
            ? null
            : (model, spent) => claudeModel(key, { model, spent });
        }
      : null,
    lookUpPassage: siteLookup(site.url, fetchWithTimeout),
    confirm: askYes,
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
