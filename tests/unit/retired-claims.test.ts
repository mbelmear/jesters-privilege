/**
 * @jest-environment node
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { repoRoot } from "../paths";
import { phraseHits } from "../phrase-hits";

// Claims a change made false, each with what is true now. A ticket that
// changes how the system behaves (a cadence, a trigger, who presses what)
// adds the phrases it retires, so a stale one fails here rather than in
// review: #302 made the feed check hourly, and each of its four review rounds
// still found the old 2-hourly wording somewhere. Open issues are out of
// reach; docs/merging.md says to search them too. ADRs keep their
// history, so they're left as written.
const RETIRED: [RegExp, string][] = [
  [
    /\b4 to 8 (?:titles|titled|Chapters)\b|\bunless there are 4 to 8\b|\): 4 to 8, each\b/i,
    "an Episode has up to 20 Chapters, or none (MOST_CHAPTERS, #423)",
  ],
  [
    /\b150 to 250 words\b|\b(?:at most|has) three paragraphs, a line break\b|\bthree paragraphs on the Episode\b/i,
    "Show notes go by the Episode's type and length (mostParagraphs, #423)",
  ],
  [
    /`SPELLINGS`|\bno prompt holds it yet\b/i,
    "the prompts hold SHOW_NAMES, the people's names and the Lexicon (scripts/writer-copy.ts, #423)",
  ],
  [
    /\bdo both jobs on Episodes 1 to 3, through\b/i,
    "the eval also writes for Episode 4 and Drive Time with Dan (#423)",
  ],
  [
    /\blink`? to learn more\b|\bwhere to learn more\b/i,
    "a Person card links nowhere to read more (#431)",
  ],
  [
    /\b(?:book or )?person (?:Margin )?note (?:shows )?only (?:its|the) name\b/i,
    "a person with a Person card shows their full name and opens it (src/lib/people.ts, #422)",
  ],
  [
    /\bnothing yet stops a test faking `?fetch`? by hand\b/i,
    "lint refuses a hand-built web answer (eslint.config.mjs, retro of #412)",
  ],
  [
    /\bfeed check or Start Transcribe (?:reaches|tells|job\b)|\bDeploy's Start Transcribe, or Nightly fails\b|\bfeed check and Start Transcribe job\b/i,
    "a failed release opens an issue too (src/lib/deploy-report.ts, retro of #412)",
  ],
  [
    /\b(?:unreachable,? or unreadable|missing, failed or unreadable)\b.{0,40}\b(?:Transcript|leaves|never fails)\b|\bcan't be reached or read, is left without one\b|\b(?:Transcript|saved piece),? (?:saved piece )?or lookup that fails never\b|\bcleaned Transcript (?:failed or can't be read|can't be had this time)\b|\bEpisode whose Transcript can't be had this time\b|\bone can fail to be read alone\b|\bfile of pieces lost\b|\bpieces that couldn't be read just now\b/i,
    "a saved file that can't be read or is invalid fails the build (src/lib/saved-file.ts, #412)",
  ],
  [
    /\b(?:read|reads)\b.{0,30}\bbranch (?:over|at its raw|from raw)\b|\bread at its raw address\b/i,
    "builds read the transcripts branch from a clone, at one commit (src/lib/transcripts-branch.ts, #412)",
  ],
  [
    /\bonly `?docs\/\*\*`? (?:or|and) top-level\b/i,
    "a docs-only PR may bump the site's version too (scripts/docs-only.sh)",
  ],
  [
    /\bfeed (?:check )?every 2 hours|every 2 hours,? the feed check|checks the (?:podcast )?feed every 2 hours/i,
    "the Worker starts the feed check hourly; GitHub's 2-hourly schedule is its backstop (ADR 0004)",
  ],
  [
    /\brelease day means pressing\b/i,
    "a new Episode goes live within about 1¼ hours, with no button (ADR 0004)",
  ],
  [/\buntil #302\b/, "#302 is done (ADR 0004)"],
  [
    /\bthe preview reads the live feed\b|\breads the live feed, so name addresses the preview has\b|\b(?:production|deploys), previews,? (?:and )?the feed check\b|\bproduction and pull request previews\b|\bgets (?:its own|a Cloudflare) \W*preview URL\b|\bevery build but a deploy reads the fixture\b/i,
    "a PR gets a second preview, which reads the fixture (retro of #359)",
  ],
  [
    /\bwhen there are none the run ends there\b/i,
    "Transcribe goes on to the Episode writer with nothing to transcribe (#359)",
  ],
  [
    /\bshows? only in CI's HTML report\b/i,
    "tests/e2e/unchecked-reporter.ts names an unchecked pass in the log (retro of #342)",
  ],
  [
    /\buntil #342\b/,
    "#342 is done: the mobile menu's reduced-motion test reads from mount too",
  ],
  [
    /\bhalf an hour after (?:each|the) feed check\b/i,
    "Deploy starts Transcribe once it deploys a new Episode (ADR 0004)",
  ],
  [
    /\bfeed check notices none of these\b|\bisn't paid for again every run\b|\bnothing is saved(?: and|,? so) the (?:next run asks again|Episode's Recap)|\bleaves nothing saved, so the next run asks again\b/i,
    "a failed piece is tried 3 times, and the feed check publishes a change to an Episode's pieces (#367)",
  ],
  [
    /\bClaude Code (?:SessionStart|PreToolUse) hook\b/,
    "Codex runs the same hooks, from .codex/hooks.json (#308)",
  ],
  [
    /\btesting\.md(?:`?,? \(?Merging\b|#merging\b)/,
    "merging has its own file, docs/merging.md (#319)",
  ],
  [
    /\bawaits? two `?requestAnimationFrame`?s\b[^.]*\bmeasures? once\b/i,
    "a timing test reads from mount until the element first moves (#322)",
  ],
  [
    /\bMotion applies even an instant\b[^.]*\bnext (?:rendered )?frame\b/i,
    "under load Motion can take a few frames to apply an instant value (#322)",
  ],
  [
    /\b(?:a ticket's|ticket) PRs? never changes? the version\b/i,
    "every PR bumps the version one step, and Deploy tags it (#338; ADR 0005)",
  ],
  [
    /\bmachine[- ](?:generated |made )?transcripts?\b/i,
    "write Transcript (GLOSSARY.md; ADR 0006)",
  ],
  [
    /\bcompare what a visitor gets, not the files\b|`<head>` tags as a set\b/i,
    "`npm run site:compare` compares two builds (retro of #358)",
  ],
  [
    /\bEpisodes? (?:with|that has) a Transcript and no saved (?:file|pieces)\b|\bso far it writes one piece\b|\bthe writer's MODEL\b/i,
    "the Episode writer writes each piece an Episode lacks, the cleaned Transcript first, each job with its own model (#360)",
  ],
  [
    /\buntil #361\b|\bClaude writes two pieces\b|\bso far it writes two\b/i,
    "AI writes the Show notes from the Feed notes and the Transcript, its third piece (#361)",
  ],
  [
    /\bClaude writes three pieces\b|\bcall writes both pieces\b|\bso far it writes three\b|\bNo Recap or Show notes written\b/i,
    "the writing call also returns the Chapters, the fourth piece (#362)",
  ],
  [
    /\bClaude writes four pieces\b|\bcall writes all three pieces\b|\bNo Recap, Show notes or Chapters written\b|\bnothing on the site shows yet\b|\bthe panel #364 builds\b|#364's passage panel/i,
    "the writing call also returns the Scripture Margin notes, which open the passage panel (#364)",
  ],
  [
    /\bSo far they're Scripture's\b|#365 adds books and people|\bScripture Margin notes once Whisper\b|\bTranscript, with its Scripture Margin notes\b|\bthe Chapters and the Scripture Margin notes, from one call\b|\bScripture Margin note opens in the Transcript \(|\bIts Scripture Margin notes come with it too\b|\bfor the Scripture Margin notes'(?! guard)/i,
    "Margin notes also name books and people, in the Transcript and the Show notes (#365)",
  ],
  [
    /\bOnce it is reviewed:\s+1\. \*\*Check the built page\b|\brectangle \(in the image's pixels\)|#249's label was 165×21 on the phone/i,
    "a visual PR's screenshots come before review, and the compare measures in the screen's pixels (retro of #365)",
  ],
  [
    /\bClaude writes five pieces\b|\bcall writes all four pieces\b|\bNo Recap, Show notes, Chapters or Margin notes written\b|\bthe Chapters and the Margin notes, from one call\b|\bdelete the file for all four\b/i,
    "the writing call also returns the Book cards, the sixth piece (#366)",
  ],
  [
    /\bdeploy\.md\W{1,14}(?:Episode writer|Fixing a Book card)\b|\barchitecture\.md\W{1,14}Adding an AI-written piece\b/,
    "docs/episode-writer.md holds the writer, each piece and the new piece's checklist (retro of #367)",
  ],
  [
    /\bshown as[- ]is\b/i,
    "AI cleans the Transcript, and the page says so (ADR 0006)",
  ],
  [
    /\b(?:Chapters|Show notes),? with the same note\b/i,
    "under a Recap, the rest of the page has a shorter note that AI wrote it (#368)",
  ],
  [
    /export ANTHROPIC_API_KEY/,
    "the eval asks for its key, and nothing exports one (retro of #368)",
  ],
  [
    /(at|from|step of|before) (the )?launch \(#368\)/,
    "the Episode writer launched on 2026-12-23 (#368)",
  ],
  [
    /\bturns it on once #338 merges\b/,
    "main's ruleset requires a branch to be up to date before it merges (#405)",
  ],
  [
    /\b(?:must pass|run) before launch\b/i,
    "the site launched on 2026-11-11 (#30); launch-check still lists drafts",
  ],
  [
    /\bthe draft PNG for now\b/i,
    "the logo is Aaron's set in public/brand/, light and dark (#55)",
  ],
  [
    /\btranscripts`? branch that only the workflow writes to\b/i,
    "hand fixes go to the transcripts branch too (docs/episode-writer.md)",
  ],
  [
    /\b(?:live|real) ones don't(?: have)?(?: yet)?,? such as a Recap\b|#371's Recap\b/i,
    "every live Episode has a Recap (#368)",
  ],
];

const LEFT_AS_WRITTEN = [
  "package-lock.json",
  "tests/unit/retired-claims.test.ts",
];

const files = execFileSync("git", ["ls-files"], {
  cwd: repoRoot,
  encoding: "utf8",
})
  .split("\n")
  .filter((path) => /\.(md|ts|tsx|mjs|yml|yaml|sh|json|vtt|xml)$/.test(path))
  .filter(
    (path) => !path.startsWith("docs/adr/") && !LEFT_AS_WRITTEN.includes(path)
  )
  .filter((path) => existsSync(join(repoRoot, path)));

describe("retired claims", () => {
  it("reads the docs, the code and the workflows", () => {
    expect(files).toEqual(
      expect.arrayContaining([
        "docs/deploy.md",
        "LATER.md",
        ".github/workflows/transcribe.yml",
      ])
    );
  });

  // Written as #302's reviews found them, and as the hooks' headers were.
  it.each([
    "checks the podcast feed every 2 hours and rebuilds",
    "one that changes only `docs/**` or top-level Markdown skips the build",
    "Is this pull request only docs/** and top-level Markdown, which nothing built",
    "Every 2 hours the feed check deploys only when",
    "so release day means pressing Run workflow",
    "Half an hour after each feed check, Transcribe finds",
    "# Claude Code SessionStart hook (.claude/settings.json): says when",
    "Review it (docs/testing.md, Merging) with origin/main as the fixed point",
    "Merge with GitHub's merge button once it and CI are green (`docs/testing.md`, Merging).",
    "See scripts/audit-merge.sh and docs/testing.md (Merging).",
    "the merge rules ([docs/testing.md](docs/testing.md#merging))",
    "awaits two `requestAnimationFrame`s inside `evaluate`, and measures once",
    "Count rendered frames instead: await two requestAnimationFrames inside evaluate, then measure once",
    "Motion applies even an instant reduced-motion value on the next frame",
    "Content that arrives later, such as a machine Transcript, doesn't count",
    "// Machine Transcripts often run on without punctuation, so a paragraph ends",
    "Spreaker's machine-generated Transcript of",
    "build each side and compare what a visitor gets, not the files",
    "each page as its `<body>` without scripts, and its `<head>` tags as a set",
    "Deploys (production and pull request previews) read the real feed",
    "Every pull request gets a Cloudflare **preview URL**, posted on the",
    "it reads the live feed, so name addresses the preview has",
    "takes each Episode that has a Transcript and no saved pieces, under",
    "// them on the branch. So far it writes one piece, the Recap.",
    "Until #361 has AI write the Show notes from them, the Episode page shows",
    "Claude writes two pieces of an Episode's page",
    "So far it writes two: the cleaned Transcript, then the Recap",
    "Claude writes three pieces of an Episode's page",
    "The call writes both pieces even when one is already saved",
    "So far it writes three:\n// the cleaned Transcript",
    "- **No Recap or Show notes written** (`::warning::`): Claude declined",
    "Claude writes four pieces of an Episode's page",
    "The call writes all three pieces even when one is already saved",
    "- **No Recap, Show notes or Chapters written** (`::warning::`)",
    "for the Scripture Margin notes' panel (#364), which nothing on the site shows yet.",
    "the endpoint answers 502, and the panel #364 builds offers only the esv.org link.",
    "Transcript, with its Scripture Margin notes; previous/next; Share.",
    "`npm run try-margin-notes -- <transcript.vtt> <file>` for the Scripture Margin notes', ",
    "Once it is reviewed:\n\n1. **Check the built page** with `npm run screenshots -- <path>`",
    "// rectangle (in the image's pixels) that changed, or a change of size. A",
    "Claude writes five pieces of an Episode's page",
    "The call writes all four pieces even when one is already saved",
    "- **No Recap, Show notes, Chapters or Margin notes written** (`::warning::`)",
    "the Recap, the Show notes, the Chapters and the Margin notes, from one call, saved",
    "or delete the file for all four, and press **Run workflow**",
    "The feed check notices none of these, so publish an edit with",
    "so it isn't paid for again every run, and the page shows",
    "Nothing is saved, so the next run asks again while the Episode is",
    "// that fails leaves nothing saved, so the next run asks again. Only a file",
    "nothing is saved and the Episode's Recap, Show notes, Chapters",
    "never calls Claude on a pull request ([`deploy.md`](deploy.md), Episode writer).",
    'through the "Try the Margin notes guard" workflow: `docs/deploy.md`, Episode writer)',
    "A new piece has a checklist: `docs/architecture.md`, Adding an AI-written piece.",
    "The Transcript is shown as-is, with a note that a machine wrote it",
    "Chapters, with the same note; Show notes, with the same note when AI wrote them",
    "type it at a prompt: `read -rs ANTHROPIC_API_KEY && export ANTHROPIC_API_KEY`",
    "saving it turns the writer on, so run it at the launch (#368)",
    "(Michael turns it on once #338 merges), the second must merge",
    "exits 1 while any remain. It must pass before launch (#30).",
    "**Logo**: the draft PNG for now.",
    "on a `transcripts` branch that only the workflow writes to, outside",
    "whose made-up Episodes have what the live ones don't yet, such as a Recap",
    "which have what the real ones don't have yet, such as a Recap (#371).",
    "when the live ones don't have what it shows yet (#371's Recap).",
    "Fails when draft content would go live: run before launch (#30), and",
    "- A missing, unreachable, or unreadable Transcript leaves that Episode without one",
    "One that's missing, failed or unreadable never fails the build",
    "or one that can't be reached or read, is left without one and the build log names it",
    "breaks a rule; a Transcript, saved piece or lookup that fails never does",
    "each whose cleaned Transcript failed or can't be read, and never fails for one",
    "An Episode whose pieces file or cleaned Transcript can't be had this time",
    "An Episode whose Transcript can't be had this time doesn't rebuild",
    "each apart since one can fail to be read alone",
    "A link, a Transcript or a file of pieces lost, as when a lookup or",
    "a Transcript or AI-written pieces that couldn't be read just now",
    "Builds read that branch over `raw.githubusercontent.com`",
    "the `transcripts` branch, read at its raw address.",
    "the Worker's tests use it, nothing yet stops a test faking `fetch` by hand",
    "A failed production deploy, feed check or Start Transcribe reaches only email",
    "What a failed production deploy, feed check or Start Transcribe tells the tracker",
    "fails in its production, feed check or Start Transcribe job",
    "When a feed check, a production deploy, Deploy's Start Transcribe, or Nightly fails",
    "and for the newest failed feed check and Start Transcribe job.",
    "| Chapters | 4 to 8 titles that each open the Episode where a subject starts",
    "The **Chapters** are 4 to 8 titled stretches of the Episode",
    "its log says why, unless there are 4 to 8, in order",
    "The AI is asked for three paragraphs of 150 to 250 words in all",
    "they have at most three paragraphs, a line break or a list item",
    "names from `SPELLINGS` put where nobody said them",
    "no prompt holds it yet (#423).",
    "has each model named do both jobs on Episodes 1 to 3, through the writer's",
  ])("catches %p", (stale) => {
    expect(RETIRED.some(([claim]) => claim.test(stale))).toBe(true);
  });

  it("leaves the backstop's own schedule alone", () => {
    expect(
      RETIRED.some(([claim]) =>
        claim.test("Every 2 hours, on GitHub's schedule (backstop)")
      )
    ).toBe(false);
  });

  it("appear nowhere but the ADRs and this file", () => {
    const found = files.flatMap((path) => {
      const source = readFileSync(join(repoRoot, path), "utf8");
      return RETIRED.flatMap(([claim, now]) =>
        phraseHits(source, claim).map(
          ({ line, text }) => `${path}:${line}: "${text}"; now ${now}`
        )
      );
    });

    expect(found).toEqual([]);
  });
});
