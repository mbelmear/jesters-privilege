// Finds a phrase in a file's text even where it wraps onto the next line, for
// the tests that keep a retired or avoided phrase out of the repo. Comments
// wrap at 80 columns, so a search line by line misses one that happens to
// break there, as scripts/fonts.ts's old name for the Feed notes did (#358).

// What a comment or quote puts before each line's words: "//", "/**", "{/*",
// "*", "#", ">" or "<!--". "#" and "*" need a space after them, so "#342" and
// Markdown's "**bold**" stay whole.
const OPENER = /^\s*(?:\/\/+|\{?\/\*+|[*#>]+(?=\s|$)|<!--)?\s*/;
// What closes one after them: "*/", "*/}" or "-->".
const CLOSER = /\s*(?:\*+\/\}?|-->)?\s*$/;

/**
 * Each place `phrase` appears in `source`, with the number of the line it
 * starts on. Lines join with a space into a paragraph, which ends at a line
 * with no words, blank or only a comment's marks; a match stays inside one.
 */
export function phraseHits(
  source: string,
  phrase: RegExp
): { line: number; text: string }[] {
  const everywhere = new RegExp(phrase, `${phrase.flags}g`);
  return paragraphs(source).flatMap(({ firstLine, lines }) =>
    [...lines.join(" ").matchAll(everywhere)].map((hit) => ({
      line: firstLine + lineAt(lines, hit.index),
      text: hit[0],
    }))
  );
}

// A run of lines with words, without their comment marks.
type Paragraph = { firstLine: number; lines: string[] };

function paragraphs(source: string): Paragraph[] {
  const found: Paragraph[] = [];
  let open: Paragraph | undefined;
  source.split("\n").forEach((line, i) => {
    const words = line.replace(OPENER, "").replace(CLOSER, "");
    if (words === "") {
      open = undefined;
      return;
    }
    if (!open) found.push((open = { firstLine: i + 1, lines: [] }));
    open.lines.push(words);
  });
  return found;
}

// Which of `lines`, joined with a space, holds the character at `index`.
function lineAt(lines: string[], index: number): number {
  let end = 0;
  return lines.findIndex((line) => (end += line.length + 1) > index);
}
