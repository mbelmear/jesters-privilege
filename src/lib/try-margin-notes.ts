// What the Margin notes' guards make of samples on a real Transcript, to try a
// change to one on cues nobody made up for its tests, or to check a hand edit.
// Run by scripts/try-margin-notes.ts. It prints each note's verdict and the
// words of its cue, never a passage's text: no AI may read the ESV's (ADR
// 0006), and agents read this output.
import { errorMessage } from "./download";
import { formatDuration } from "./format-duration";
import {
  checkNamedNotes,
  checkScriptureNotes,
  type CheckedNotes,
  isSaidNear,
  marginNotesSaved,
  type NamedAnswer,
  namedNotesAnswered,
  type NameSources,
  scriptureNotesAnswered,
  type ScriptureAnswer,
} from "./margin-notes";
import type { LookUpPassage } from "./passage";
import { parseCues } from "./transcript";

// One line's notes, of either kind.
type Sample = { scripture: ScriptureAnswer[]; named: NamedAnswer[] };

// Tries each line of `text`, a JSON list of notes as the model answers them
// or as they're saved, on the Transcript, and returns the exit code: 1 when a
// line can't be read, there is none, or the ESV API can't answer. With no ESV
// API (`lookUp` null), it says only whether each Scripture note is said aloud
// there. A book or person note is checked against `names`, the Feed notes of
// the Episode the Transcript is of.
export async function tryMarginNotes(
  vtt: string,
  text: string,
  lookUp: LookUpPassage | null,
  names: NameSources,
  log: (line: string) => void
): Promise<number> {
  const cues = parseCues(vtt);
  const samples: Sample[] = [];
  for (const [i, line] of text.split("\n").entries()) {
    if (line.trim() === "") continue;
    const notes = notesIn(line);
    if (notes === null) {
      log(
        `Line ${i + 1} isn't Margin notes: write [{"at": 83.46, "reference": "Ephesians 2:8-9"}, ...] or [{"at": 83.46, "kind": "person", "name": "Van Til", "link": null}, ...]`
      );
      return 1;
    }
    samples.push(notes);
  }
  if (samples.length === 0) {
    log("No Margin notes to try: put a list of them on each line");
    return 1;
  }
  if (lookUp === null && samples.some(({ scripture }) => scripture.length)) {
    log(
      "ESV_API_KEY isn't set, so the ESV isn't asked: this says only whether each reference is said aloud near its cue, as written"
    );
  }
  const words = (at: number) =>
    cues.find(({ startSeconds }) => startSeconds === at)?.text ?? "(no cue)";
  for (const { scripture, named } of samples) {
    const checkedNames = checkNamedNotes(named, cues, names);
    for (const { startSeconds, kind, name, author, url } of checkedNames.kept) {
      const by = author === undefined ? "" : ` by ${author}`;
      const link = url === undefined ? "" : `, ${url}`;
      log(
        `keeps: ${formatDuration(startSeconds)} ${kind} ${name}${by}${link} | ${words(startSeconds)}`
      );
    }
    for (const { at, name, author } of checkedNames.unauthored) {
      log(
        `without its author, ${author}, whom neither source names: ${formatDuration(at)} ${name}`
      );
    }
    for (const { at, kind, name, reason } of checkedNames.dropped) {
      log(
        `leaves out, as ${reason}: ${formatDuration(at)} ${kind} ${name} | ${words(at)}`
      );
    }
    if (lookUp === null) {
      for (const { at, reference } of scripture) {
        const said = isSaidNear(reference, at, cues) ? "said" : "not said";
        log(`${said}: ${formatDuration(at)} ${reference} | ${words(at)}`);
      }
      continue;
    }
    let checked: CheckedNotes;
    try {
      checked = await checkScriptureNotes(scripture, cues, lookUp);
    } catch (error: unknown) {
      log(`The ESV API couldn't check them: ${errorMessage(error)}`);
      return 1;
    }
    for (const { startSeconds, reference } of checked.kept) {
      log(
        `keeps: ${formatDuration(startSeconds)} ${reference} | ${words(startSeconds)}`
      );
    }
    for (const { at, reference, reason } of checked.dropped) {
      log(
        `leaves out, as ${reason}: ${formatDuration(at)} ${reference} | ${words(at)}`
      );
    }
  }
  return 0;
}

function notesIn(line: string): Sample | null {
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    return null;
  }
  const scripture = scriptureNotesAnswered(value);
  if (scripture !== null) return { scripture, named: [] };
  const named = namedNotesAnswered(value);
  if (named !== null) return { scripture: [], named };
  const saved = marginNotesSaved(value);
  if (saved === null) return null;
  return {
    scripture: saved.flatMap((note) =>
      note.kind === "scripture"
        ? [{ at: note.startSeconds, reference: note.reference }]
        : []
    ),
    named: saved.flatMap((note) =>
      note.kind === "scripture"
        ? []
        : [
            {
              at: note.startSeconds,
              kind: note.kind,
              name: note.name,
              author: note.author ?? null,
              link: note.url ?? null,
            },
          ]
    ),
  };
}
