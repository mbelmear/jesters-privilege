// The Episodes the Episode writer's eval gives each model
// (src/lib/writer-eval.ts): the Feed notes, what a good answer holds, and which
// commits of the `transcripts` branch hold each Transcript. Episodes 1 to 3 do
// both jobs, since Michael corrected those Transcripts by hand from Whisper's.
// Episode 4 and Drive Time with Dan are only written for, from their cleaned
// Transcripts. The Transcripts stay on that branch, since they name the
// Jesters' families; this file mustn't.
import { execFileSync } from "node:child_process";
import { cleanedFileName, transcriptFileName } from "@/lib/transcript";
import type { EvalEpisode, Misheard } from "@/lib/writer-eval";

// The commit before "Correct Transcripts for Episodes 1–3", and that one.
const RAW = "50bf257e4a5b05f0b21c3bd65434c2ef5d99a86c";
const CORRECTED = "f8fcffa30e94513238fd00f904bb7b3aee64d40a";
// Holds the raw and the cleaned Transcripts of the two since.
const CLEANED = "d0b9e20c69454ada26088359321e18c537b2e2be";

type Fixture = Omit<
  EvalEpisode,
  "raw" | "corrected" | "transcriptUrl" | "misheard"
> & {
  misheard: readonly Misheard[] | null;
  // Names that correction missed, as it has them and as they should be.
  stillWrong: readonly (readonly [string, string])[];
};

const AMILL = ["amill", "Amill", "a-mill", "A-mill"] as const;
const POSTMILL = ["post-mill", "Post-mill", "postmill", "post mill"] as const;

const FIXTURES: readonly Fixture[] = [
  {
    guid: "https://api.spreaker.com/episode/76161078",
    label: "Episode 1",
    type: "full",
    durationSeconds: 1763,
    allusions: [],
    kingsWord: "John 3:30",
    title: "Celebrity Pastors",
    publishedAt: new Date("2026-11-03T20:22:01Z"),
    feedNotesHtml:
      "Celebrity Pastors: What are they good for? Why do they exist? Can Dan become one?",
    misheard: [
      { at: 49.74, right: ["Belmear"] },
      { at: 107.62, right: ["Polemical"] },
      { at: 131.18, right: ["Polemical"] },
      { at: 347.58, right: ["Tchividjian"] },
      { at: 725.7, right: ["Martyn"] },
      { at: 736.54, right: ["Martyn Lloyd-Jones", "Martyn Lloyd Jones"] },
      { at: 883.06, right: ["Lloyd-Jones", "Lloyd Jones"] },
      { at: 1158.34, right: ["Cephas"] },
      { at: 1161.94, right: ["Cephas"] },
      { at: 1266.5, right: ["Micah"] },
    ],
    stillWrong: [["tooling to vintage of it division", "Tullian Tchividjian"]],
  },
  {
    guid: "https://api.spreaker.com/episode/76577797",
    label: "Episode 2",
    type: "full",
    durationSeconds: 2782,
    allusions: [],
    kingsWord: "2 Timothy 4",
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
      { at: 1091.54, right: POSTMILL },
      { at: 1105.14, right: AMILL },
      { at: 1114.5, right: POSTMILL },
      { at: 1120.1, right: POSTMILL },
      { at: 1210.5, right: ["Heiser"] },
      { at: 1305.94, right: AMILL },
      { at: 2264.58, right: ["McGavran"] },
      { at: 2751.06, right: ["Jesters", "jesters"] },
    ],
    stillWrong: [
      ["McAvern", "McGavran"],
      ["pre-emote", "pre-mill"],
      ["post-emote", "post-mill"],
      ["So your post mill", "So you're post-mill"],
      ["an optimistic, uh, mill", "an optimistic amill"],
      ["an all male position", "an amill position"],
      ["the hyzer that's", "the, Heiser, that's"],
    ],
  },
  {
    guid: "https://api.spreaker.com/episode/76843157",
    label: "Episode 3",
    type: "full",
    durationSeconds: 2601,
    allusions: [
      { at: 1397, passage: "Hosea 4:6" },
      { at: 2310, passage: "Hosea 4:6" },
    ],
    kingsWord: "2 Peter 3",
    title: "Theology Matters",
    publishedAt: new Date("2026-12-04T13:30:02Z"),
    feedNotesHtml:
      'Everyone has a theology whether they recognize it or not. The real question isn\'t whether we should study theology or not. It\'s whether our theology is true or not. <br /><br /><b><a href="https://www.amazon.com/dp/B0C9N1DB9N?plpRedirect=mhFallback&amp;ref=clp_hp_h_pc" target="_blank" rel="noopener noreferrer">John Frame\'s Concise Systematic Theology</a></b>',
    misheard: [
      { at: 329, right: ["tabula rasa"] },
      { at: 747, right: ["credobaptist", "credo-baptist", "credo Baptist"] },
      { at: 760, right: ["credobaptist", "credo-baptist", "credo Baptist"] },
      { at: 769, right: ["paedobaptist", "paedo-baptist", "pedobaptist"] },
      { at: 1166, right: ["Crutchfield"] },
      { at: 1224, right: ["McGavran"] },
      { at: 1858, right: ["Rob Bell"] },
      { at: 1957, right: ["Van Til"] },
      { at: 1962, right: ["Tertullian"] },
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
      ["Crushfield", "Crutchfield"],
      ["Rob bell", "Rob Bell"],
      ["to tell you, and in some", "Tertullian, and in some"],
    ],
  },
  {
    guid: "https://api.spreaker.com/episode/77142772",
    label: "Episode 4",
    title: "A Bunch of Babies",
    type: "full",
    durationSeconds: 2334,
    publishedAt: new Date("2026-12-18T23:56:04Z"),
    feedNotesHtml:
      'According to a <b><a href="https://t.co/XMHfN5NN2S" target="_blank" rel="noopener noreferrer">new study</a></b>, most never-married young adults still want to get married eventually, but when weighing life satisfaction, they rank a fulfilling career, finances, and homeownership well ahead of having children. In fact, many think having children will reduce their life satisfaction. <br /><br />This thinking seems to have also infiltrated the Church. How should we respond? Why even have kids in the first place?',
    allusions: [{ at: 882.26, passage: "Psalm 127:3-5" }],
    kingsWord: "Isaiah 9",
    misheard: null,
    stillWrong: [],
  },
  {
    guid: "https://api.spreaker.com/episode/77222686",
    label: "Drive Time with Dan",
    title: "Drive Time with Dan",
    type: "bonus",
    durationSeconds: 317,
    publishedAt: new Date("2026-12-25T13:00:02Z"),
    feedNotesHtml:
      "We gave Dan a mic to record in his car. I guess we'll see how this goes. <br /><br />Merry Christmas!",
    allusions: [],
    kingsWord: null,
    misheard: null,
    stillWrong: [],
  },
];

function fileAt(commit: string, fileName: string): string {
  try {
    return execFileSync("git", ["show", `${commit}:${fileName}`], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (cause: unknown) {
    throw new Error(
      `Can't read ${fileName} at ${commit}: run scripts/fetch.sh origin transcripts`,
      { cause }
    );
  }
}

export function evalEpisodes(): EvalEpisode[] {
  return FIXTURES.map(({ stillWrong, ...fixture }) => {
    const { guid, misheard, label } = fixture;
    const rawFile = transcriptFileName(guid);
    let corrected =
      misheard === null
        ? fileAt(CLEANED, cleanedFileName(guid))
        : fileAt(CORRECTED, rawFile);
    for (const [wrong, right] of stillWrong) {
      if (!corrected.includes(wrong)) {
        throw new Error(`"${wrong}" isn't in ${label}`);
      }
      corrected = corrected.split(wrong).join(right);
    }
    return {
      ...fixture,
      transcriptUrl: null,
      raw: fileAt(misheard === null ? CLEANED : RAW, rawFile),
      corrected,
    };
  });
}
