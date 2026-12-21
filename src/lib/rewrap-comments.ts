// Comments wrap at 80 columns, indent included, which Prettier leaves to the
// writer (#338's retro). The pre-commit hook refills, through
// scripts/rewrap-comments.ts, each `//` paragraph that has a line past the
// width, so a scripted edit's long line never fails a commit (retro of #364:
// three rounds of #364 each failed on one). tests/unit/comment-width.test.ts
// still holds every comment, block and JSX ones too, which this leaves alone.
export const WIDTH = 80;

// Lines that can't wrap: one holding a URL or an eslint-disable directive, a
// `Usage:` line, and a command indented three spaces past the comment marker,
// as under a `Usage:`.
const UNWRAPPABLE = /https?:\/\/|eslint-disable/;
const USAGE = /^\s*(?:\/\/|\*) Usage:/;
const COMMAND = /^\s*(?:\/\/|\*) {3}(?:npm|npx|tsx|node|gh|git|scripts\/)\b/;

export function isExempt(line: string): boolean {
  return UNWRAPPABLE.test(line) || USAGE.test(line) || COMMAND.test(line);
}

const COMMENT = /^(\s*)\/\/ (\S.*)$/;
const LIST_ITEM = /^((?:[-*]|\d+\.) )(.*)$/;

type Paragraph = { first: string; rest: string; lines: string[] };

// The paragraph starting at `lines[start]`, or null when that line isn't one
// that starts a paragraph: a blank `//`, an exempt or indented line, code.
function paragraphAt(lines: string[], start: number): Paragraph | null {
  const line = lines[start] ?? "";
  const opened = COMMENT.exec(line);
  if (!opened || isExempt(line)) return null;
  const indent = opened[1] ?? "";
  const item = LIST_ITEM.exec(opened[2] ?? "");
  const first = `${indent}// ${item?.[1] ?? ""}`;
  const rest = `${indent}// ${" ".repeat(item?.[1]?.length ?? 0)}`;
  const taken = [line];
  for (const next of lines.slice(start + 1)) {
    const body = next.startsWith(rest) ? next.slice(rest.length) : "";
    if (!/^\S/.test(body) || isExempt(next)) break;
    if (!item && LIST_ITEM.test(body)) break;
    taken.push(next);
  }
  return { first, rest, lines: taken };
}

function refill({ first, rest, lines }: Paragraph): string[] {
  const words = lines
    .map((line, i) => line.slice((i === 0 ? first : rest).length))
    .join(" ")
    .split(/\s+/)
    .filter(Boolean);
  const filled: string[] = [];
  let current = first;
  let empty = true;
  for (const word of words) {
    if (!empty && current.length + 1 + word.length > WIDTH) {
      filled.push(current);
      current = rest;
      empty = true;
    }
    current += empty ? word : ` ${word}`;
    empty = false;
  }
  filled.push(current);
  return filled;
}

/** `source` with each `//` paragraph that has a line past WIDTH refilled. */
export function rewrapComments(source: string): string {
  const lines = source.split("\n");
  const out: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const paragraph = paragraphAt(lines, i);
    if (paragraph === null) {
      out.push(lines[i] ?? "");
      i += 1;
      continue;
    }
    const long = paragraph.lines.some((line) => line.length > WIDTH);
    out.push(...(long ? refill(paragraph) : paragraph.lines));
    i += paragraph.lines.length;
  }
  return out.join("\n");
}
