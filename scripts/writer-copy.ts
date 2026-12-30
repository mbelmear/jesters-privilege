// What the Episode writer's prompts are given of the show, for a real run
// (scripts/episode-writer.ts) and its eval (scripts/writer-eval.ts) alike.
import { content } from "@/content";
import { droppedLinks } from "@/content/dropped-links";
import { lexicon } from "@/content/lexicon";
import { people } from "@/content/people";
import type { WriterCopy } from "@/lib/episode-writer";
import { SHOW_NAMES } from "@/lib/hard-names";
import { recapRules } from "./recap-rules";

export const writerCopy: WriterCopy = {
  voiceGuide: content.voiceGuide,
  ...recapRules,
  droppedLinks,
  names: [...SHOW_NAMES, ...people.map(({ name }) => name)],
  lexicon,
};
