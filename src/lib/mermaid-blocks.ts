// Mermaid diagrams in the repo's Markdown, checked before GitHub draws them
// (`npm run diagrams`, scripts/diagrams.ts). #301's two diagrams could be
// seen only once the PR was open, in its rich diff.

export type MarkdownFile = { path: string; text: string };

/** Parses one diagram, throwing what Mermaid makes of a diagram it rejects. */
export type ParseDiagram = (source: string) => Promise<unknown>;

/**
 * Each Mermaid diagram the parser rejects, as `path:line: error`, where the
 * line is the diagram's opening fence.
 */
export async function diagramFailures(
  files: readonly MarkdownFile[],
  parse: ParseDiagram
): Promise<string[]> {
  const failures: string[] = [];
  for (const { path, text } of files) {
    for (const { line, source } of mermaidBlocks(text)) {
      if (source === null) {
        failures.push(`${path}:${line}: this mermaid fence is never closed`);
        continue;
      }
      try {
        await parse(source);
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        failures.push(`${path}:${line}: ${message}`);
      }
    }
  }
  return failures;
}

// A diagram's source is null when its fence is never closed.
type Block = { line: number; source: string | null };

// A fenced code block as CommonMark has it: three or more backticks or
// tildes, indented at most three spaces, then an info string whose first
// word names the language. It closes on a line of the same character, at
// least as long, with only spaces after it. Deeper indents are code, not
// fences. Only fences outside lists and blockquotes are found; a diagram
// inside one goes unchecked.
const OPENING = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const CLOSING = /^ {0,3}(`{3,}|~{3,})\s*$/;

type Fence = { marker: string; line: number; body: string[] | null };

function mermaidBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  // body is null for a fence of another language: its lines are only code.
  let open: Fence | null = null;
  for (const [index, content] of text.split(/\r?\n/).entries()) {
    if (open === null) {
      const [, marker, info] = OPENING.exec(content) ?? [];
      // A backtick fence's info string can't hold a backtick.
      if (!marker || (marker.startsWith("`") && info?.includes("`"))) continue;
      const language = info?.trim().split(/\s+/)[0];
      open = {
        marker,
        line: index + 1,
        body: language === "mermaid" ? [] : null,
      };
      continue;
    }
    const [, closing] = CLOSING.exec(content) ?? [];
    if (
      closing &&
      closing[0] === open.marker[0] &&
      closing.length >= open.marker.length
    ) {
      if (open.body)
        blocks.push({ line: open.line, source: open.body.join("\n") });
      open = null;
    } else {
      open.body?.push(content);
    }
  }
  if (open?.body) blocks.push({ line: open.line, source: null });
  return blocks;
}
