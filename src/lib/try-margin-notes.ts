// What the Scripture Margin notes' guard makes of samples on a real
// Transcript, to try a change to it on cues nobody made up for its tests, or
// to check a hand edit. Run by scripts/try-margin-notes.ts. It prints each
// note's verdict and the words of its cue, never a passage's text: no AI may
// read the ESV's (ADR 0006), and agents read this output.
import { errorMessage } from "./download";
import { formatDuration } from "./format-duration";
import {
  checkScriptureNotes,
  isSaidNear,
  marginNotesSaved,
  scriptureNotesAnswered,
  type ScriptureAnswer,
} from "./margin-notes";
import type { LookUpPassage } from "./passage";
import { parseCues } from "./transcript";

// Tries each line of `text`, a JSON list of notes as the model answers them
// or as they're saved, on the Transcript, and returns the exit code: 1 when a
// line can't be read, there is none, or the ESV API can't answer. With no
// ESV API (`lookUp` null), it says only whether each is said aloud there.
export async function tryMarginNotes(
  vtt: string,
  text: string,
  lookUp: LookUpPassage | null,
  log: (line: string) => void
): Promise<number> {
  const cues = parseCues(vtt);
  const samples: ScriptureAnswer[][] = [];
  for (const [i, line] of text.split("\n").entries()) {
    if (line.trim() === "") continue;
    const notes = notesIn(line);
    if (notes === null) {
      log(
        `Line ${i + 1} isn't Margin notes: write [{"at": 83.46, "reference": "Ephesians 2:8-9"}, ...]`
      );
      return 1;
    }
    samples.push(notes);
  }
  if (samples.length === 0) {
    log("No Margin notes to try: put a list of them on each line");
    return 1;
  }
  if (lookUp === null) {
    log(
      "ESV_API_KEY isn't set, so the ESV isn't asked: this says only whether each reference is said aloud near its cue, as written"
    );
  }
  const words = (at: number) =>
    cues.find(({ startSeconds }) => startSeconds === at)?.text ?? "(no cue)";
  for (const notes of samples) {
    if (lookUp === null) {
      for (const { at, reference } of notes) {
        const said = isSaidNear(reference, at, cues) ? "said" : "not said";
        log(`${said}: ${formatDuration(at)} ${reference} | ${words(at)}`);
      }
      continue;
    }
    let checked: Awaited<ReturnType<typeof checkScriptureNotes>>;
    try {
      checked = await checkScriptureNotes(notes, cues, lookUp);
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

function notesIn(line: string): ScriptureAnswer[] | null {
  try {
    const value: unknown = JSON.parse(line);
    return (
      scriptureNotesAnswered(value) ??
      marginNotesSaved(value)?.map(({ startSeconds, reference }) => ({
        at: startSeconds,
        reference,
      })) ??
      null
    );
  } catch {
    return null;
  }
}
