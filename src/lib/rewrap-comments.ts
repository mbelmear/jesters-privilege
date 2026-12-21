// Comments wrap at 80 columns, indent included, which Prettier leaves to the
// writer (#338's retro). The pre-commit hook refills, through
// scripts/rewrap-comments.ts, each `//` paragraph that has a line past the
// width, so a scripted edit's long line never fails a commit (retro of #364:
// three rounds of #364 each failed on one). tests/unit/comment-width.test.ts
// still holds every comment, block and JSX ones too, which this leaves alone.
import ts from "typescript";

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
// A list item stays as written, and ends the paragraph above it: its hanging
// indent is the writer's, and comment-width.test.ts holds a long one.
const LIST_ITEM = /^(?:[-*]|\d+\.) /;
// A directive applies to the line below it, so it never joins a paragraph.
const DIRECTIVE =
  /^(?:prettier-ignore|@ts-(?:expect-error|ignore|nocheck)|eslint-|@jsx)/;
// A code span in backticks, spaces and all, with what's glued to it, is one
// word: it goes on a line of its own rather than split.
const WORD = /(?:[^\s`]*`[^`]*`)+[^\s`]*|\S+/g;

export type SourceKind = "ts" | "tsx" | "js";

// Lines that are part of a string, a template, a regex or JSX text, where a
// `//` is the text's own and not a comment.
function literalLines(source: string, kind: SourceKind): Set<number> {
  const file = ts.createSourceFile(
    `source.${kind}`,
    source,
    ts.ScriptTarget.Latest,
    true,
    { ts: ts.ScriptKind.TS, tsx: ts.ScriptKind.TSX, js: ts.ScriptKind.JS }[kind]
  );
  const lines = new Set<number>();
  const visit = (node: ts.Node) => {
    if (
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node) ||
      ts.isTemplateLiteralToken(node) ||
      ts.isRegularExpressionLiteral(node) ||
      ts.isJsxText(node)
    ) {
      const from = file.getLineAndCharacterOfPosition(node.getStart()).line;
      const to = file.getLineAndCharacterOfPosition(node.getEnd()).line;
      for (let line = from; line <= to; line += 1) lines.add(line);
    }
    node.forEachChild(visit);
  };
  visit(file);
  return lines;
}

// The comment's text when `line` can start or continue a paragraph.
function prose(line: string): { indent: string; text: string } | null {
  const comment = COMMENT.exec(line);
  const text = comment?.[2] ?? "";
  if (!comment || isExempt(line) || LIST_ITEM.test(text)) return null;
  if (DIRECTIVE.test(text)) return null;
  return { indent: comment[1] ?? "", text };
}

function refill(indent: string, texts: string[]): string[] {
  const prefix = `${indent}// `;
  const words = texts.join(" ").match(WORD) ?? [];
  const filled: string[] = [];
  let current = "";
  for (const word of words) {
    if (current && prefix.length + current.length + 1 + word.length > WIDTH) {
      // A line can't open on what would read as a list item or a directive,
      // or the next run would leave it be: the word before goes down with it.
      const last = current.lastIndexOf(" ");
      const opener = LIST_ITEM.test(`${word} `) || DIRECTIVE.test(word);
      if (opener && last > 0) {
        filled.push(prefix + current.slice(0, last));
        current = current.slice(last + 1);
      } else {
        filled.push(prefix + current);
        current = "";
      }
    }
    current = current ? `${current} ${word}` : word;
  }
  filled.push(prefix + current);
  return filled;
}

/**
 * `source` with each `//` paragraph that has a line past WIDTH refilled.
 * `kind` says how to read it, so a `//` inside a string is left alone.
 */
export function rewrapComments(
  source: string,
  kind: SourceKind = "ts"
): string {
  const lines = source.split("\n");
  const literal = literalLines(source, kind);
  const out: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const start = literal.has(i) ? null : prose(lines[i] ?? "");
    if (start === null) {
      out.push(lines[i] ?? "");
      i += 1;
      continue;
    }
    const paragraph = [lines[i] ?? ""];
    const texts = [start.text];
    for (let j = i + 1; j < lines.length && !literal.has(j); j += 1) {
      const next = prose(lines[j] ?? "");
      if (next === null || next.indent !== start.indent) break;
      paragraph.push(lines[j] ?? "");
      texts.push(next.text);
    }
    const long = paragraph.some((line) => line.length > WIDTH);
    out.push(...(long ? refill(start.indent, texts) : paragraph));
    i += paragraph.length;
  }
  return out.join("\n");
}
