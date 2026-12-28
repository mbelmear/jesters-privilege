import { textContent } from "domutils";
import { parseDocument } from "htmlparser2";
import type { Chapter } from "./chapters";
import type { ShownNote } from "./margin-notes";
import { downloadText, errorMessage, type Fetch } from "./download";
import type { Episode } from "./feed";
import { oneLine } from "./one-line";
import { readSavedFile, type SavedFile } from "./saved-file";

// An Episode's Transcript as readers see it: paragraphs, each with the time
// its first words are spoken, so a timestamp can seek the player.
export type TranscriptParagraph = { startSeconds: number; text: string };
export type Transcript = TranscriptParagraph[];

// The Transcript an Episode's page shows, and whether it's the one AI cleaned
// (ADR 0006) or the raw one. Each of its Chapters opens one of its paragraphs;
// an Episode without Chapters has an empty list. Its Margin notes each sit
// beside a cue, in order.
export type ShownTranscript = {
  paragraphs: Transcript;
  cleaned: boolean;
  chapters: Chapter[];
  notes: ShownNote[];
};

// A stretch of a Transcript's WebVTT: its words, and when they're said.
export type Cue = { startSeconds: number; endSeconds: number; text: string };

// Which paragraph is being spoken `position` seconds in: the last one to have
// started. Before the first paragraph's words begin, it's the first.
export function currentParagraph(
  transcript: Transcript,
  position: number
): number {
  const next = transcript.findIndex(
    (paragraph) => paragraph.startSeconds > position
  );
  if (next === -1) return transcript.length - 1;
  return Math.max(next - 1, 0);
}

// A paragraph ends at the first sentence end or pause after this many words,
// so a one-line exchange ("Amen.") stays with what follows.
const MIN_WORDS = 40;
// Transcripts often run on without punctuation, so a paragraph ends
// at the cue that takes it to this length, sentence end or not.
const MAX_WORDS = 120;
// Silence between cues long enough to read as a pause. Speech in Spreaker's
// Transcripts leaves well under half a second between cues.
const PAUSE_SECONDS = 1;

// WebVTT text in, readable paragraphs out, with one starting at each Chapter
// so its title can head it. Throws as `parseCues` does.
export function parseTranscript(
  vtt: string,
  chapters: readonly Chapter[] = []
): Transcript {
  const chapterStarts = new Set(chapters.map((c) => c.startSeconds));
  const cues = parseCues(vtt);
  const paragraphs: Transcript = [];
  let paragraphCues: Cue[] = [];
  let words = 0;
  for (const [i, cue] of cues.entries()) {
    paragraphCues.push(cue);
    words += cue.text.split(" ").length;
    const next = cues[i + 1];
    const pause =
      next !== undefined && next.startSeconds - cue.endSeconds >= PAUSE_SECONDS;
    const last = next === undefined;
    if (
      last ||
      (chapterStarts.has(next.startSeconds) &&
        next.startSeconds !== cue.startSeconds) ||
      words >= MAX_WORDS ||
      (words >= MIN_WORDS && (endsSentence(cue.text) || pause))
    ) {
      const [first = cue] = paragraphCues;
      paragraphs.push({
        startSeconds: first.startSeconds,
        text: paragraphCues.map(({ text }) => text).join(" "),
      });
      paragraphCues = [];
      words = 0;
    }
  }
  return paragraphs;
}

// A period after an initial ("George W.") or a title ("St. Francis") ends no
// sentence, though one after "I" ("so did I.") does.
const ABBREVIATION = /(?:^|\s)(?:[A-HJ-Z]|Dr|Mr|Mrs|Ms|St|Jr|Sr|vs)\.$/;

export function endsSentence(text: string): boolean {
  return /[.!?]["'”’)]*$/.test(text) && !ABBREVIATION.test(text);
}

// A cue's timing line: "[hh:]mm:ss.ttt --> [hh:]mm:ss.ttt" and any settings.
const TIMESTAMP = String.raw`(?:\d+:)?\d{2}:\d{2}\.\d{3}`;
const TIMING = new RegExp(`^(${TIMESTAMP})[ \\t]+-->[ \\t]+(${TIMESTAMP})`);

// The cue blocks of a WebVTT file that hold words, in order. Notes, styles,
// regions and the header have no timing line and are skipped. Throws, naming
// the problem, when the text isn't WebVTT or holds no words.
export function parseCues(vtt: string): Cue[] {
  const text = vtt.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  if (!/^WEBVTT(?:[ \t\n]|$)/.test(text)) {
    throw new Error("Transcript isn't WebVTT: it doesn't start with WEBVTT");
  }
  const found = text
    .split(/\n{2,}/)
    .flatMap((block) => {
      const lines = block.split("\n");
      const timing = lines.findIndex((line) => TIMING.test(line));
      const [, start, end] = TIMING.exec(lines[timing] ?? "") ?? [];
      if (/^NOTE\b/.test(block) || !start || !end) return [];
      return [
        {
          startSeconds: seconds(start),
          endSeconds: seconds(end),
          text: cueText(lines.slice(timing + 1).join("\n")),
        },
      ];
    })
    .filter((cue) => cue.text);
  if (found.length === 0) {
    throw new Error("Transcript has no cues with words in them");
  }
  return found;
}

// Cue text is markup: voice and class spans, inline timestamps, and character
// references. Readers get the words alone.
function cueText(markup: string): string {
  const withoutTimestamps = markup.replace(
    new RegExp(`<${TIMESTAMP}>`, "g"),
    ""
  );
  return textContent(parseDocument(withoutTimestamps))
    .replace(/\s+/g, " ")
    .trim();
}

// To the millisecond, as WebVTT writes it, so a time read here equals the same
// time read back from elsewhere.
function seconds(timestamp: string): number {
  const total = timestamp
    .split(":")
    .reduce((sum, part) => sum * 60 + Number(part), 0);
  return Math.round(total * 1000) / 1000;
}

// Cues as a WebVTT file, which `parseCues` reads back the same.
export function writeCues(cues: readonly Cue[]): string {
  const blocks = cues.map(
    ({ startSeconds, endSeconds, text }) =>
      `${timestamp(startSeconds)} --> ${timestamp(endSeconds)}\n${asCueText(text)}\n`
  );
  return ["WEBVTT\n", ...blocks].join("\n");
}

// On one line, its markup characters escaped, so words can't end a cue or
// start another.
function asCueText(text: string): string {
  return oneLine(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function timestamp(total: number): string {
  const ms = Math.round(total * 1000);
  const pad = (n: number, width = 2) => String(n).padStart(width, "0");
  const part = (unit: number, size: number) =>
    pad(Math.floor(ms / unit) % size);
  return `${pad(Math.floor(ms / 3_600_000))}:${part(60_000, 60)}:${part(1000, 60)}.${pad(ms % 1000, 3)}`;
}

export type TranscriptIO = {
  // Downloads the Transcript the feed links to.
  fetch: Fetch;
  // Reads the site's own Transcripts (ADR 0003).
  saved: SavedFile;
  // Where the build log notes an Episode left without its Transcript.
  warn: (message: string) => void;
};

// The file the site's own Transcript of an Episode is saved as on the
// `transcripts` branch: its feed GUID, encoded so that any GUID (Spreaker's
// are URLs) makes one file name, and a hand fix finds the file by it.
export function transcriptFileName(guid: string): string {
  return `${encodeURIComponent(guid)}.vtt`;
}

// The file an Episode's cleaned Transcript is saved as, beside the raw one.
export function cleanedFileName(guid: string): string {
  return `${encodeURIComponent(guid)}.cleaned.vtt`;
}

// An Episode's raw Transcript as WebVTT that reads, or null when it has none.
// The host's Transcript is used when the feed links one; otherwise the site's
// own (docs/spec.md, Transcripts). One the host's link can't give, or that
// isn't saved yet, leaves the Episode without one, since it's worth publishing
// without it, and the build log names the Episode and why. A saved one that
// can't be read throws.
export async function loadTranscriptText(
  episode: Pick<Episode, "guid" | "title" | "transcriptUrl">,
  io: TranscriptIO
): Promise<string | null> {
  const url = episode.transcriptUrl;
  if (url) return loadHostText(episode, url, io);
  const text = await loadSavedText(episode, transcriptFileName, io);
  if (text === null) warnOfNone(episode, io);
  return text;
}

const loadSavedText = (
  episode: Pick<Episode, "guid" | "title">,
  fileNameOf: (guid: string) => string,
  io: TranscriptIO
) => readSavedFile(episode, fileNameOf(episode.guid), io.saved, readable);

function warnOfNone(
  { guid, title }: Pick<Episode, "guid" | "title">,
  io: TranscriptIO
): void {
  io.warn(
    `Episode "${title}" has no Transcript yet: the feed links none, and the transcripts branch has no ${transcriptFileName(guid)}`
  );
}

async function loadHostText(
  { title }: Pick<Episode, "title">,
  url: string,
  io: TranscriptIO
): Promise<string | null> {
  try {
    return readable(await downloadText("Transcript", url, io.fetch));
  } catch (error: unknown) {
    io.warn(
      `Episode "${title}" left without its Transcript: ${errorMessage(error)}`
    );
    return null;
  }
}

// The text as it came, once it parses as a Transcript.
function readable(vtt: string): string {
  parseTranscript(vtt);
  return vtt;
}

// A Transcript as WebVTT, and whether it's the cleaned one.
export type TranscriptText = { vtt: string; cleaned: boolean };

// The Transcript an Episode's page shows: the cleaned one once the Episode
// writer has saved it, otherwise the raw one, or null when it has neither. Both
// saved ones are read even where only one is shown, since an invalid file fails
// the build wherever it is. One with no cleaned Transcript yet isn't logged
// here, since that's every Episode while the writer is off.
async function loadShownText(
  episode: Pick<Episode, "guid" | "title" | "transcriptUrl">,
  io: TranscriptIO
): Promise<TranscriptText | null> {
  const [cleaned, raw] = await Promise.all([
    loadSavedText(episode, cleanedFileName, io),
    loadSavedText(episode, transcriptFileName, io),
  ]);
  if (cleaned !== null) return { vtt: cleaned, cleaned: true };
  const url = episode.transcriptUrl;
  const vtt = url ? await loadHostText(episode, url, io) : raw;
  if (vtt === null && !url) warnOfNone(episode, io);
  return vtt === null ? null : { vtt, cleaned: false };
}

// Each Episode's shown Transcript, by feed GUID; an Episode with none is left
// out.
export type TranscriptTexts = ReadonlyMap<string, TranscriptText>;

export async function loadTranscriptTexts(
  episodes: readonly Pick<Episode, "guid" | "title" | "transcriptUrl">[],
  io: TranscriptIO
): Promise<TranscriptTexts> {
  const texts = await Promise.all(
    episodes.map(
      async (episode) =>
        [episode.guid, await loadShownText(episode, io)] as const
    )
  );
  return new Map(
    texts.flatMap(([guid, text]) => (text === null ? [] : [[guid, text]]))
  );
}

// Transcripts as JSON, so a build reads them once, before Next's workers
// render the pages and the build manifest, and every one of them reads the
// same answer (src/lib/episode-feed.ts).
export function serializeTranscriptTexts(texts: TranscriptTexts): {
  [guid: string]: TranscriptText;
} {
  return Object.fromEntries(texts);
}

export function parseTranscriptTexts(value: unknown): TranscriptTexts {
  const shape =
    "Transcripts snapshot must map Episode GUIDs to WebVTT text and whether it's cleaned";
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(shape);
  }
  const entries: [string, unknown][] = Object.entries(value);
  return new Map(
    entries.map(([guid, text]) => {
      if (
        typeof text !== "object" ||
        text === null ||
        !("vtt" in text) ||
        typeof text.vtt !== "string" ||
        !("cleaned" in text) ||
        typeof text.cleaned !== "boolean"
      ) {
        throw new Error(shape);
      }
      return [guid, { vtt: text.vtt, cleaned: text.cleaned }];
    })
  );
}
