// Episodes 1 to 3 as the Episode writer's eval gives them to each model
// (src/lib/writer-eval.ts): the Feed notes, which names Whisper misheard, and
// which commits of the `transcripts` branch hold each Transcript before and
// after Michael corrected it by hand. The Transcripts stay on that branch,
// since they name the Jesters' families; this file mustn't.
import { execFileSync } from "node:child_process";
import { transcriptFileName } from "@/lib/transcript";
import type { EvalEpisode, Misheard } from "@/lib/writer-eval";

// The commit before "Correct Transcripts for Episodes 1–3", and that one.
const RAW = "50bf257e4a5b05f0b21c3bd65434c2ef5d99a86c";
const CORRECTED = "f8fcffa30e94513238fd00f904bb7b3aee64d40a";

type Fixture = Omit<
  EvalEpisode,
  "raw" | "corrected" | "transcriptUrl" | "misheard"
> & {
  misheard: readonly Misheard[];
  // Names that correction missed, as it has them and as they should be.
  stillWrong: readonly (readonly [string, string])[];
};

const AMILL = ["amill", "Amill", "a-mill", "A-mill"] as const;

const FIXTURES: readonly Fixture[] = [
  {
    guid: "https://api.spreaker.com/episode/76161078",
    number: 1,
    title: "Celebrity Pastors",
    publishedAt: new Date("2026-11-03T20:22:01Z"),
    feedNotesHtml:
      "Celebrity Pastors: What are they good for? Why do they exist? Can Dan become one?",
    misheard: [
      { at: 49.74, right: ["Belmear"] },
      { at: 107.62, right: ["Polemical"] },
      { at: 131.18, right: ["Polemical"] },
      { at: 725.7, right: ["Martyn"] },
      { at: 736.54, right: ["Martyn Lloyd-Jones", "Martyn Lloyd Jones"] },
      { at: 883.06, right: ["Lloyd-Jones", "Lloyd Jones"] },
      { at: 1158.34, right: ["Cephas"] },
      { at: 1161.94, right: ["Cephas"] },
      { at: 1266.5, right: ["Micah"] },
    ],
    stillWrong: [],
  },
  {
    guid: "https://api.spreaker.com/episode/76577797",
    number: 2,
    title: "Politics in the Pulpit",
    publishedAt: new Date("2026-11-25T04:02:53Z"),
    feedNotesHtml:
      'Should politics be talked about in church? If so, how so? And we also cover three major "end-times" beliefs and how those affect the way Christians view the world.',
    misheard: [
      { at: 488.74, right: AMILL },
      { at: 525.94, right: AMILL },
      { at: 579.7, right: AMILL },
      { at: 807.54, right: ["amillennialism", "Amillennialism"] },
      { at: 868.1, right: AMILL },
      { at: 872.9, right: ["amillennialism", "Amillennialism"] },
      { at: 1070.42, right: ["Alistair Begg"] },
      { at: 1087.14, right: ["amillennials", "Amillennials"] },
      { at: 2264.58, right: ["McGavran"] },
      { at: 2751.06, right: ["Jesters", "jesters"] },
    ],
    stillWrong: [["McAvern", "McGavran"]],
  },
  {
    guid: "https://api.spreaker.com/episode/76843157",
    number: 3,
    title: "Theology Matters",
    publishedAt: new Date("2026-12-04T13:30:02Z"),
    feedNotesHtml:
      'Everyone has a theology whether they recognize it or not. The real question isn\'t whether we should study theology or not. It\'s whether our theology is true or not. <br /><br /><b><a href="https://www.amazon.com/dp/B0C9N1DB9N?plpRedirect=mhFallback&amp;ref=clp_hp_h_pc" target="_blank" rel="noopener noreferrer">John Frame\'s Concise Systematic Theology</a></b>',
    misheard: [
      { at: 329, right: ["tabula rasa"] },
      { at: 747, right: ["credobaptist", "credo-baptist", "credo Baptist"] },
      { at: 760, right: ["credobaptist", "credo-baptist", "credo Baptist"] },
      { at: 769, right: ["paedobaptist", "paedo-baptist", "pedobaptist"] },
      { at: 1224, right: ["McGavran"] },
      { at: 1957, right: ["Van Til"] },
      { at: 2085, right: ["Van Til"] },
      { at: 2214, right: ["Iain Murray"] },
      { at: 2495, right: ["Frame's"] },
      { at: 2517, right: ["Bavinck"] },
      { at: 2535, right: ["Frame's"] },
    ],
    stillWrong: [
      ["tabular Rasa", "tabula rasa"],
      ["McGovern", "McGavran"],
      ["Vantille", "Van Til"],
      ["Vantil,", "Van Til,"],
      ["Ian Murray", "Iain Murray"],
    ],
  },
];

function transcriptAt(commit: string, guid: string): string {
  try {
    return execFileSync(
      "git",
      ["show", `${commit}:${transcriptFileName(guid)}`],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }
    );
  } catch (cause: unknown) {
    throw new Error(
      `Can't read the Transcript of ${guid} at ${commit}: run scripts/fetch.sh origin transcripts`,
      { cause }
    );
  }
}

export function evalEpisodes(): EvalEpisode[] {
  return FIXTURES.map(({ stillWrong, ...fixture }) => {
    let corrected = transcriptAt(CORRECTED, fixture.guid);
    for (const [wrong, right] of stillWrong) {
      if (!corrected.includes(wrong)) {
        throw new Error(`"${wrong}" isn't in Episode ${fixture.number}`);
      }
      corrected = corrected.split(wrong).join(right);
    }
    return {
      ...fixture,
      transcriptUrl: null,
      raw: transcriptAt(RAW, fixture.guid),
      corrected,
    };
  });
}
