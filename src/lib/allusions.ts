// Whether a stretch of speech echoes a Bible passage that nobody names and
// nobody quotes word for word: "my people perish for lack of knowledge". The
// Scripture Margin notes' guard (src/lib/margin-notes.ts) asks this last, of a
// passage the model proposed. It favours precision: an allusion with little
// wording in common is missed, and one it can't be sure of is left out (#423).
//
// Only distinctive words count, so talk about the faith isn't taken for a
// verse. What doesn't count is listed below. It was set on the five Episodes
// out on 2026-12-29, against every verse of the World English Bible, which is
// in the public domain: no ESV text was read to make it (ADR 0006).

import { FAMILIAR_IN_SCRIPTURE } from "./scripture-words";

// How many words in a row of speech may hold an echo, and how many words of the
// passage it may come from.
const SPOKEN_STRETCH = 15;
const PASSAGE_STRETCH = 30;
// How many distinctive words both must hold.
const SHARED = 3;
// Or two, said this close together (`isPhrase`).
const SIDE_BY_SIDE = 3;

type Place = { word: string; at: number };

/** Both as `words` (src/lib/margin-notes.ts) gives them, without numbers. */
export function isEchoed(
  passage: readonly string[],
  spoken: readonly string[]
): boolean {
  const { common } = wordLists();
  const places = (text: readonly string[]): Place[] =>
    text.flatMap((word, at) => (common.has(word) ? [] : [{ word, at }]));
  const said = places(spoken);
  const written = places(passage);
  // Each distinctive word of the passage starts a stretch of it, and each of
  // that stretch's words said starts one of speech.
  return written.some(({ at: start }) => {
    const stretch = new Set(
      written
        .filter(({ at }) => at >= start && at < start + PASSAGE_STRETCH)
        .map(({ word }) => word)
    );
    const shared = said.filter(({ word }) => stretch.has(word));
    return shared.some((first) => {
      const after = shared.filter(({ at }) => at >= first.at);
      const near = after.filter(({ at }) => at < first.at + SPOKEN_STRETCH);
      return (
        new Set(near.map(({ word }) => word)).size >= SHARED ||
        after.some((second) => isPhrase(first, second, passage, spoken))
      );
    });
  });
}

// Whether two of the passage's words are said as more than two things named
// together: side by side, not joined by "and" or "or" ("Adam and Eve"), and
// either in a phrase of the passage's own, three words long ("lack of
// knowledge"), or with one of them rare in Scripture ("a quiver full of
// arrows").
function isPhrase(
  first: Place,
  second: Place,
  passage: readonly string[],
  spoken: readonly string[]
): boolean {
  const apart = second.at - first.at;
  if (first.word === second.word || apart > SIDE_BY_SIDE) return false;
  const between = spoken.slice(first.at + 1, second.at);
  if (between.includes("and") || between.includes("or")) return false;
  const { familiar } = wordLists();
  if (!familiar.has(first.word) || !familiar.has(second.word)) return true;
  // Each run of three words said that holds both.
  return [2, 1, 0].some((before) => {
    const from = second.at - before;
    const run = spoken.slice(from, from + 3);
    return (
      from >= 0 &&
      from <= first.at &&
      run.length === 3 &&
      passage.some((_, i) => run.every((word, k) => passage[i + k] === word))
    );
  });
}

type WordLists = { common: ReadonlySet<string>; familiar: ReadonlySet<string> };

// Built when first asked for: a page that imports the guard's module for
// something else must not ship these.
let built: WordLists | null = null;
function wordLists(): WordLists {
  const listed = (list: string) => list.trim().split(/\s+/);
  built ??= {
    common: new Set([SCRIPTURE, EVERYDAY, FAITH].flatMap(listed)),
    familiar: new Set(listed(FAMILIAR_IN_SCRIPTURE)),
  };
  return built;
}

// Words in more than 170 of the World English Bible's 31,103 verses, and a few
// other translations use as often.
const SCRIPTURE = `
  a aaron about above abraham according afraid after again against all also
  altar am among an and angel anger another answered any are armies army
  around as asked assembly at away babylon back be became because become been
  before began behold being between blessed blood body both bread bring
  brother brothers brought built burned burnt but by call called came can
  can't cast cause chief child children christ cities city come comes coming
  commanded concerning country covenant cut daughter daughters david day days
  dead death declares deliver delivered destroy did didn't die died disciples
  do does doesn't don't done down drink dwell each earth eat egypt elders end
  enemies even every everyone evil eyes face faith fall far father fathers
  fear feet fell field fire first five flesh food for forever found four from
  fruit full gate gathered gave give given glory go god god's gods gold gone
  good great ground had hand hands has have having he head hear heard heart
  heaven her here high him himself his holy hosts house houses how hundred i
  if in inhabitants inheritance iniquity into is israel it its jacob jerusalem
  jesus jews jordan joseph joshua judah judgment keep kill killed kindness
  king king's kingdom kings know known laid land law lay left let levites life
  light like listen little live lived living long lord lord's love loving made
  make male man many may me men middle might mighty month more morning moses
  most mother mountain mouth much multitude my name nations near neither night
  no nor not nothing now of off offer offering offerings offspring oil old on
  one only or other our out over own pass peace people peoples pharaoh
  philistines place places please power praise priest priests princes prophet
  prophets put rest return returned right righteous righteousness sacrifice
  said same saul save saw say saying says sea second see seek seen send sent
  servant servants serve set seven shall she sheep should show side sight
  silver sin sins six sky so solomon some son sons soul speak spirit spoke
  spoken stand steadfast still stone stood strength strong struck surely sword
  take taken tell temple ten tent than that the their them themselves then
  there therefore these they thing things thirty this those though thousand
  three through thus time times to today together told took toward tribe truth
  turn turned twenty two unclean under until unto up upon us very voice walk
  war was water waters way ways we well went were what when where which while
  who whoever whole whom whose why wicked wife wilderness will wine wisdom
  wise with within without woman won't word words work works world would wrath
  written year years yes yet you young your yourself yourselves
`;

// Everyday words of talk that Scripture uses less, chosen by hand from those
// said most in the five Episodes and others like them. A few a verse is known
// by are left out, though they're said often ("knowledge", "shepherd").
const EVERYDAY = `
  able actually add age ago agree ahead already although always amen answer
  anybody anyway appear argue argument arrive arrogant asking authority baby
  bad basic becoming beginning behave believe best better beyond big bit book
  brings broad building busy buy calling calls care caught certain certainly
  change choose chose clear clearly clip close closer comfortable common
  community compare complete completely concern continue cost could couple
  course court cover crazy daily dangerous decide decided deep depends desire
  difference different difficult discussion doing during early easily easy
  edification effect eight eighth either else email enough especially
  everybody everything exactly example except expect expense experience
  explain extra fact fair false family famous fast favorite feel fellow few
  figure finally find fine fit follow following forget form forms forth
  forward friends front fulfilling fully funny game gather generally get gets
  getting gift gives giving goes going got government greater grew growing
  guess guy happen happened happening happens hard hardly heavy help herself
  hey history home honest honestly hopefully host hot hour hours however huge
  idea ignorant imagine important including influence instead intentions
  interesting involved issue itself job john join judge just key kid kids kind
  knowing knows large largely last late later laugh lead least leave leaves
  less letter letters likely line lines listened listening literally lives
  local longer look looking loose lose lost lot loved low main major making
  married matter matters mature maybe mean means meant media mentioned met
  mill mind minute mistake moment money mostly move moving myself need needs
  never new next nice ninth normal north note notice obviously office often oh
  older oldest ones opposite order otherwise outside part paul pay perfect
  perhaps person personal peter picture piece platform play playing plenty
  point position possible post present probably problem promised proper
  provide pulpit purpose push putting question questions quick quite raise
  raised raising rather reach read reading ready real realize really reason
  reasons recent recently regular relationship remember responsibility
  responsible result ride rule running school screen seeking seem seemed seems
  self selfish sense separate serious service seventh several short signed
  similar simple simply since single sit sitting slowly small solid somebody
  something sometimes somewhat somewhere soon sorry sound sounds south space
  spent standing start started state stay stop story straight strange struggle
  study stuff such sufficient supper sure surrounded surrounding taking talk
  talked talking talks telling tend term terms test thank thankful thick
  thicker think thinking thought thoughts throughout till tiny tomorrow
  tonight too totally touch town true try trying turns twice type understand
  understanding unless use used usually various view visit vote wait waiting
  walked want wanted wanting wants watch watching weeks weird welcome west
  whatever whereas whether wide wish women wonder wonderful wondering working
  worse worthy write wrong wrote yesterday younger
`;

// The faith's own everyday words, which general theology and talk of how to
// live are made of.
const FAITH = `
  adulterer adultery almighty apostle apostles baptise baptism baptize
  baptized believer believers bible blessing blessings christian christians
  church churches confess conversion covenants create created creation creator
  cross crucified disciple divorce divorced doctrine doctrines eternal
  eternity evangelist evangelists everlasting forgave forgive forgiven
  forgiveness forgives glorify gospel gospels grace gracious heavenly holiness
  husband husbands idol immoral immorality justification justified justify
  kingdoms marriage marriages married marry mediator merciful mercy messiah
  ministers ministry obedience obedient obey pastor pastors pray prayed prayer
  prayers praying preach preached preacher preachers preaching prophecy
  prophetic redeem redeemed redeemer redemption repent repentance repented
  resurrection righteously salvation sanctification sanctified saved saves
  savior saviour scripture scriptures sermon sermons sexual sexually sinful
  sinned sinner sinners sinning spiritual teacher teachers teaches teaching
  teachings testament theology trinity trust trusted trusting trusts unbelief
  unbelievers wives worship worshiped worshiping worshipped worshipping
`;
