// Finds a phrase in a file's text even where it wraps onto the next line, for
// the tests that keep a retired or avoided phrase out of the repo. Comments
// wrap at 80 columns, so a search line by line misses one that happens to
// break there, as scripts/fonts.ts's old name for the Feed notes did (#358).

// What a comment or quote puts before each line's words: "//", "/**", "{/*",
// "*", "#", ">" or "<!--". "#" and "*" need a space after them, so "#342" and
// Markdown's "**bold**" stay whole.
const MARKER = /^\s*(?:\/\/+|\{?\/\*+|[*#>]+(?=\s|$)|<!--)?\s*/;

/**
 * Each place `phrase` appears in `source`, with the number of the line it
 * starts on. Lines join with a space into a paragraph, which ends at a blank
 * line or a comment line with no words; a match stays inside one.
 */
export function phraseHits(
  source: string,
  phrase: RegExp
): { line: number; text: string }[] {
  const everywhere = new RegExp(phrase, `${phrase.flags}g`);
  return paragraphs(source).flatMap(({ text, lines }) =>
    [...text.matchAll(everywhere)].map((hit) => ({
      line: lines.findLast(({ start }) => start <= hit.index)?.number ?? 0,
      text: hit[0],
    }))
  );
}

// Each paragraph's lines joined, with where in that text each one starts.
type Paragraph = { text: string; lines: { number: number; start: number }[] };

function paragraphs(source: string): Paragraph[] {
  const found: Paragraph[] = [];
  let open: Paragraph | undefined;
  source.split("\n").forEach((line, i) => {
    const words = line.replace(MARKER, "").trimEnd();
    if (words === "") {
      open = undefined;
      return;
    }
    if (!open) found.push((open = { text: "", lines: [] }));
    open.lines.push({ number: i + 1, start: open.text.length });
    open.text += `${words} `;
  });
  return found;
}
