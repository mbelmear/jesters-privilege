// The names the Recap's guard holds every Episode to, for the Episode writer
// and `npm run try-recap`.
import { content } from "@/content";
import { CHURCH } from "@/lib/hard-names";

export const recapRules = {
  jesters: content.jesters.map(({ name }) => name),
  neverNamed: [CHURCH],
};
