// The American spellings the site's own words avoid (AGENTS.md, Content), as a
// word list: code can name a slip, but the fix is a person's. A word spelled
// both ways in Britain ("judgment", "program", a "dialog" on a screen) is left
// out, since naming it would be wrong as often as right.

export type AmericanSpelling = {
  readonly american: string;
  readonly british: string;
};

// Words that keep an American spelling, matched exactly.
export const KEPT_SPELLINGS = {
  // Official names: the licence Crossway's ESV notice names, and Tim Keller's
  // book.
  names: ["Creative Commons license", "Center Church"],
  // A named source's own words. John Wilson's Erasmus, as Project Gutenberg
  // prints it (#9371, read 2026-12-29).
  quotations: [
    "if they should endeavor to imitate His life, to wit His poverty, labor, doctrine",
  ],
} as const;

// A family of words that differ the same way: what its American words match,
// and how to turn one into its British spelling.
type Family = readonly [
  american: RegExp,
  british: (american: string) => string,
];

const words = (list: string) => list.trim().split(/\s+/).join("|");

const OUR = words(`
  ardor armor behavior candor clamor color demeanor enamor endeavor favor
  fervor flavor harbor honor humor labor misdemeanor neighbor odor parlor rancor
  rigor rumor savior savor splendor succor tumor valor vapor vigor
`);

const IZE = words(`
  aggrand agon allegor amort anathemat antagon apolog apostat author bapt brutal
  canon capital categor catech central character christian civil colon
  commercial critic crystall custom demon demoral digit dogmat dramat econom
  empath emphas energ epitom equal eulog evangel external familiar fantas final
  formal fossil fratern galvan general global harmon homogen hospital human
  hypnot ideal idol immortal industrial internal italic jeopard juda legal
  legitim liberal local marginal material maxim memor mesmer minim mobil modern
  monet monopol moral national natural neutral normal optim organ ostrac patron
  penal personal philosoph plagiar platitud polar politic popular priorit
  proselyt public radical rational real recogn revital revolution rhapsod
  romantic satir scandal scrutin secular sensational sermon social special
  spiritual stabil standard stigmat steril subsid summar symbol sympath synchron
  synthes systemat tantal terror theolog traumat trivial tyrann util vandal
  verbal victim visual vocal weapon western
`);

const DOUBLED = words(`
  cancel channel chisel counsel dial duel equal fuel grovel jewel kidnap label
  level libel marvel model panel pencil quarrel revel rival shovel signal swivel
  total travel tunnel unravel worship
`);

// Words that follow no family's rule, each with its British spelling.
const ONE_BY_ONE: Readonly<Record<string, string>> = {
  acknowledgment: "acknowledgement",
  acknowledgments: "acknowledgements",
  aging: "ageing",
  airplane: "aeroplane",
  airplanes: "aeroplanes",
  aluminum: "aluminium",
  appall: "appal",
  archeology: "archaeology",
  artifact: "artefact",
  artifacts: "artefacts",
  catalog: "catalogue",
  cataloged: "catalogued",
  catalogs: "catalogues",
  cozy: "cosy",
  defense: "defence",
  defenseless: "defenceless",
  defenses: "defences",
  distill: "distil",
  distills: "distils",
  enroll: "enrol",
  enrollment: "enrolment",
  enrolls: "enrols",
  esthetic: "aesthetic",
  fulfill: "fulfil",
  fulfillment: "fulfilment",
  fulfills: "fulfils",
  gray: "grey",
  grayed: "greyed",
  grayer: "greyer",
  graying: "greying",
  grays: "greys",
  installment: "instalment",
  installments: "instalments",
  instill: "instil",
  instills: "instils",
  jewelry: "jewellery",
  maneuver: "manoeuvre",
  maneuvers: "manoeuvres",
  mustache: "moustache",
  mustached: "moustached",
  mustaches: "moustaches",
  offense: "offence",
  offenses: "offences",
  pajamas: "pyjamas",
  plow: "plough",
  plowed: "ploughed",
  plowing: "ploughing",
  plows: "ploughs",
  practiced: "practised",
  practicing: "practising",
  pretense: "pretence",
  pretenses: "pretences",
  skeptic: "sceptic",
  skeptical: "sceptical",
  skeptically: "sceptically",
  skepticism: "scepticism",
  skeptics: "sceptics",
  skillful: "skilful",
  skillfully: "skilfully",
  toward: "towards",
  willful: "wilful",
  willfully: "wilfully",
  woolen: "woollen",
};

// What a noun follows: "the", "his", "the fool's".
const OWNER = "(?:an?|the|my|your|his|her|its|our|their|no|any|\\w+['’]s)";

const FAMILIES: readonly Family[] = [
  // "honour", but "honorary" and "humorous" on both sides.
  [
    new RegExp(
      `\\b(?:be|dis|mis|un)?(?:${OUR})(?:s|ed|ing|er|ers|able|ably|ful|fully|less|ly|(?<=behavior)al|hood|hoods|ite|ites|itism|y)?\\b`,
      "gi"
    ),
    (word) => word.replace(/or(?!.*or)/i, "our"),
  ],
  [
    new RegExp(
      `\\b(?:de|dis|re|un)?(?:${IZE})iz(?:e|es|ed|er|ers|ing|ingly|able|ation|ations|ational)\\b`,
      "gi"
    ),
    (word) => word.replace(/iz(?!.*iz)/i, "is"),
  ],
  [
    /\b(?:anal|catal|paral)yz(?:e|es|ed|er|ers|ing)\b/gi,
    (word) => word.replace(/yz/i, "ys"),
  ],
  [
    new RegExp(
      `\\b(?:${DOUBLED})(?:ed|ing|ings|er|ers|or|ors|ous|ously)\\b`,
      "gi"
    ),
    (word) =>
      word.replace(/([lp])(?=(?:ed|ings?|[eo]rs?|ous(?:ly)?)$)/i, "$1$1"),
  ],
  [
    /\b(?:epi)?(?:cent|fib|lit|lust|meag|sab|scept|somb|spect|theat)er(?:s|ed|ing)?\b/gi,
    (word) => word.replace(/er(?=ed$|ing$)/i, "r").replace(/er(?=s?$)/i, "re"),
  ],
  [
    new RegExp(`\\b(?:${Object.keys(ONE_BY_ONE).join("|")})\\b`, "gi"),
    (word) => ONE_BY_ONE[word.toLowerCase()] ?? word,
  ],
  // A licence and a practice are nouns, to license and to practise verbs, so
  // the words around one tell which it is. A licence follows its owner ("the
  // fool's license"), or ends a phrase that "a" opens ("a poetic license.").
  [
    new RegExp(
      `(?<=\\b${OWNER} )license\\b|(?<=\\ban?(?: (?!to\\b)[\\w-]+){1,2} )license(?=[.,;:!?)]|$)`,
      "gi"
    ),
    (word) => word.replace(/s(?=e$)/i, "c"),
  ],
  // To practise follows who does it ("we practice what we preach"), or "can"
  // and its like after who does it ("you can practice"), since a question puts
  // the noun there ("Can practice make perfect?"). "To practice" gets past,
  // since it is often the noun ("the key to practice").
  [
    /(?<=\b(?:I|we|you|they|who|don['’]t) |\b(?!(?:and|but|how|or|so|then|what|when|where|why|yet) )[\w'’]+ (?:can|could|should|must|will|would) )practice(?= \w)/gi,
    (word) => word.replace(/ce$/i, "se"),
  ],
];

// The text with what isn't the writer's own spelling blanked out: web
// addresses, and what KEPT_SPELLINGS lists.
function ownWords(text: string): string {
  const kept = [...KEPT_SPELLINGS.names, ...KEPT_SPELLINGS.quotations];
  return kept.reduce(
    (rest, phrase) => rest.replaceAll(phrase, " ".repeat(phrase.length)),
    text.replace(/https?:\/\/\S+/g, (address) => " ".repeat(address.length))
  );
}

/**
 * Each American spelling in `text`, with its British one, in the order they
 * appear.
 */
export function americanSpellings(text: string): AmericanSpelling[] {
  const ours = ownWords(text);
  return FAMILIES.flatMap(([pattern, british]) =>
    [...ours.matchAll(pattern)].map(({ index, 0: american }) => ({
      index,
      found: { american, british: sameCase(american, british(american)) },
    }))
  )
    .sort((a, b) => a.index - b.index)
    .map(({ found }) => found);
}

function sameCase(like: string, word: string): string {
  if (like === like.toUpperCase()) return word.toUpperCase();
  return /^[A-Z]/.test(like)
    ? word.charAt(0).toUpperCase() + word.slice(1)
    : word;
}
