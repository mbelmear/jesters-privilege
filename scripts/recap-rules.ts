// The names the Recap's guard holds every Episode to, for the Episode writer
// and `npm run try-recap`. The Show notes and the Chapters may not hold the
// never-named ones either (`npm run try-show-notes`, `npm run try-chapters`).
import { content } from "@/content";
import { CHURCH } from "@/lib/hard-names";

export const recapRules = {
  jesters: content.jesters.map(({ name }) => name),
  neverNamed: [CHURCH],
};
