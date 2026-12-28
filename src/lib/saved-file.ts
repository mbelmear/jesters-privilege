import { errorMessage } from "./download";
import type { Episode } from "./feed";

// A file on the `transcripts` branch, or null when there is none. Throws when
// the branch can't be read.
export type SavedFile = (fileName: string) => Promise<string | null>;

// An Episode's file on the `transcripts` branch, parsed, or null when there is
// none. One that can't be read, or that `parse` refuses, throws, naming it and
// the Episode: a build that went on would publish the site without content it
// has (#412).
export async function readSavedFile<Parsed>(
  { title }: Pick<Episode, "title">,
  fileName: string,
  saved: SavedFile,
  parse: (text: string) => Parsed
): Promise<Parsed | null> {
  try {
    const text = await saved(fileName);
    return text === null ? null : parse(text);
  } catch (error: unknown) {
    throw new Error(
      `Episode "${title}" can't use its saved file ${fileName}: ${errorMessage(error)}`
    );
  }
}
