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
        failures.push(
          `${path}:${line}: the \`\`\`mermaid fence is never closed`
        );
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

function mermaidBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  let open: { line: number; body: string[] } | null = null;
  for (const [index, content] of text.split("\n").entries()) {
    if (open === null) {
      if (content.trim() === "```mermaid") open = { line: index + 1, body: [] };
    } else if (content.trim() === "```") {
      blocks.push({ line: open.line, source: open.body.join("\n") });
      open = null;
    } else {
      open.body.push(content);
    }
  }
  if (open !== null) blocks.push({ line: open.line, source: null });
  return blocks;
}
