// What a Recap must pass before it's saved, since it publishes with no one
// reading it first (ADR 0006). Code can't tell a name from any other
// capitalized word, so one that the Episode doesn't hold fails unless it's
// listed here: failing a good Recap costs its page an excerpt, and passing a
// wrong one puts words in the Jesters' mouths.
import { oneLine } from "./one-line";
import { endsSentence } from "./transcript";

export const RECAP_SENTENCES = { min: 2, max: 3 };
export const RECAP_CHARACTERS = 400;

// A Recap, with the people the model says it names.
export type RecapAnswer = {
  recap: string;
  jesters: string[];
  others: string[];
};

export type RecapRules = {
  // The Feed notes and the Transcript, where every name must be found.
  episode: string;
  // The Jesters' full names.
  jesters: readonly string[];
  // Names no Recap may hold, though an Episode may say them.
  neverNamed: readonly string[];
};

// Why the Recap can't be published, or null when it can. The model's lists of
// who it named are only its word, so the text is checked for names too.
export function recapProblem(
  answer: RecapAnswer,
  rules: RecapRules
): string | null {
  return lengthProblem(answer.recap) ?? nameProblem(answer, rules);
}

function lengthProblem(recap: string): string | null {
  if (recap.length > RECAP_CHARACTERS) {
    return `it has ${recap.length} characters, more than ${RECAP_CHARACTERS}`;
  }
  const words = recap.split(" ");
  if (!/[.!?]["'”’)]*$/.test(recap)) {
    return "its last sentence isn't finished";
  }
  const count = words.filter((_, i) => endsSentenceAt(words, i)).length;
  const { min, max } = RECAP_SENTENCES;
  return count < min || count > max
    ? `it has ${count} ${count === 1 ? "sentence" : "sentences"}, not ${min} or ${max}`
    : null;
}

function nameProblem(
  { recap, jesters, others }: RecapAnswer,
  rules: RecapRules
): string | null {
  const text = folded(recap);
  const banned = rules.neverNamed.find((name) => text.includes(folded(name)));
  if (banned !== undefined) return `it names "${banned}"`;

  const jesterNames = new Set(
    rules.jesters.flatMap((name) => [name, ...name.split(" ")]).map(folded)
  );
  const inRecap = (name: string) => text.includes(folded(name));
  const notAJester = [...jesters.filter(inRecap), ...calledJesters(recap)].find(
    (name) => !jesterNames.has(folded(name))
  );
  if (notAJester !== undefined) {
    return `it calls "${oneLine(notAJester)}" a Jester`;
  }

  const episode = folded(rules.episode);
  const stranger = [
    ...others.filter(inRecap),
    ...capitalized(recap.split(" "), rules.episode),
  ].find((name) => {
    const rest = withoutOwnWords(name);
    return (
      rest !== "" &&
      !jesterNames.has(folded(rest)) &&
      ![rest, rest.replace(/s$/, "")].some((form) =>
        episode.includes(folded(form))
      )
    );
  });
  return stranger === undefined
    ? null
    : `it has "${oneLine(stranger)}", which isn't in the Feed notes or the Transcript`;
}

// Capitalized words that name no one a Recap could get wrong: the show's, the
// faith's and the calendar's, and titles, whose name is checked without them.
const OWN_WORDS = wordSet(`
  i jester jesters privilege episode
  god christ jesus lord king father son holy spirit trinity gospel gospels
  bible scripture scriptures old new testament church christian christians
  christianity christmas easter reformed protestant catholic evangelical
  american america english
  monday tuesday wednesday thursday friday saturday sunday sundays
  st saint dr mr mrs ms pastor
`);

// Ordinary words that open a sentence. Any other is checked as a name, unless
// the Episode holds it in lowercase.
const OPENERS = wordSet(`
  a an the this that these those there here it its he his she her they their
  we our you your one two three some any every each all both neither either no
  nobody nothing none everyone everybody everything someone somebody something
  somewhere and but or so yet nor for if when while where why how who whose
  what which whether because since until unless once after before as at by from
  in into of on over to under up with without between along then now next first
  finally later meanwhile eventually somehow still even also only just not
  never always maybe perhaps is are was were be can could will would should do
  does did has have had along apparently naturally instead otherwise
`);

function wordSet(words: string): ReadonlySet<string> {
  return new Set(oneLine(words).split(" "));
}

function withoutOwnWords(name: string): string {
  const words = name.split(" ");
  const first = words.findIndex((word) => !OWN_WORDS.has(folded(word).trim()));
  return first === -1 ? "" : words.slice(first).join(" ");
}

// Text as its words alone, so a name matches however it's punctuated, cased or
// accented: lowercase, without accents or a possessive's 's, initials closed
// up ("C.S." as "cs"), a space either side of each word.
function folded(text: string): string {
  const words = text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/(?<!\p{L})\p{Lu}(?:[. ]+\p{Lu})+(?!\p{L})/gu, (initials) =>
      initials.replace(/[. ]/g, "")
    )
    .toLowerCase()
    .replace(/['’]s(?![\p{L}\p{N}])/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
  return ` ${words} `;
}

const INITIALS = /^[^\p{L}]*(?:\p{Lu}\.){2,}$/u;
const SPEECH =
  /^(?:asks?|asked|says?|said|wonders?|wondered|replies|replied|answers?|answered)\b/;

// Whether a sentence ends at this word. One that ends like a sentence doesn't
// when it's initials, or when the next words carry on: in lowercase ("Is it a
// gift?" asks Dan), or with who said it ("Is it a gift?" Dan asks).
function endsSentenceAt(words: readonly string[], i: number): boolean {
  const word = words[i] ?? "";
  const next = words.slice(i + 1, i + 4);
  if (next.length === 0) return true;
  if (!endsSentence(word) || INITIALS.test(word)) return false;
  if (/^\p{Ll}/u.test(next[0] ?? "")) return false;
  return !(/[!?]["'”’]+$/.test(word) && next.some((w) => SPEECH.test(w)));
}

// The names in the text, as code can see them: each run of capitalized words
// with no pause between them. A sentence's first word is capitalized whatever
// it is, so it counts only if it isn't an ordinary one.
function capitalized(words: readonly string[], episode: string): string[] {
  const runs: string[][] = [];
  let run: string[] = [];
  const end = () => {
    if (run.length > 0) runs.push(run);
    run = [];
  };
  for (const [i, word] of words.entries()) {
    const opens =
      i === 0 || endsSentenceAt(words, i - 1) || /:$/.test(words[i - 1] ?? "");
    for (const [j, part] of word.split(/[-–—/]/).entries()) {
      const initials = /(?:\p{Lu}\.){2,}/u.exec(part)?.[0];
      const name =
        initials ?? part.replace(/^[^\p{L}]+|(?:['’]s)?[^\p{L}]*$/gu, "");
      const quoted = /^["'“‘(]/.test(part);
      if (j > 0 || quoted) end();
      const ordinary =
        ((opens && j === 0) || quoted) && isOrdinary(name, episode);
      if (/^\p{Lu}/u.test(name) && !ordinary) run.push(name);
      else end();
      // "Dan's Baptist upbringing" names Dan, then a Baptist.
      if (/['\u2019]s[^\p{L}]*$/u.test(part)) end();
    }
    if (/[,;:)"'”’]$/.test(word) || endsSentenceAt(words, i)) end();
  }
  end();
  return runs.map((names) => names.join(" "));
}

function isOrdinary(word: string, episode: string): boolean {
  // Letters and apostrophes alone, so it is safe inside the pattern below.
  const lower = word
    .toLowerCase()
    .replace(/’/g, "'")
    .replace(/[^\p{L}']/gu, "");
  return (
    OPENERS.has(lower.replace(/'.*$/, "")) ||
    new RegExp(String.raw`(?<![\p{L}'])${lower}(?![\p{L}])`, "u").test(
      episode.replace(/’/g, "'")
    )
  );
}

// Whoever the text itself calls a Jester: "Jester Dan", "the Jesters Dan,
// Aaron and Michael", "a fourth Jester, Dan," and "Dan, a Jester". In lowercase
// too, so a historical jester by that name fails: the prompt calls them fools.
function calledJesters(text: string): string[] {
  const name = String.raw`\p{Lu}[\p{L}-]+(?: \p{Lu}[\p{L}-]+)*`;
  const patterns = [
    String.raw`\b[Jj]esters? (${name}(?:(?:, and |, | and )${name})*)`,
    String.raw`\b[Jj]ester, (${name})[,.]`,
    String.raw`(${name}), (?:an?|the|our|another)(?: \p{Ll}+)? [Jj]ester\b`,
  ];
  return patterns.flatMap((pattern) =>
    [...text.matchAll(new RegExp(pattern, "gu"))].flatMap(([, names = ""]) =>
      names.split(/, and |, | and /)
    )
  );
}
