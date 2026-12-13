/**
 * @jest-environment node
 */
import { diagramFailures } from "@/lib/mermaid-blocks";

// Stands in for Mermaid: rejects any diagram containing "broken".
async function parse(source: string): Promise<void> {
  if (source.includes("broken")) {
    throw new Error(`Parse error: ${source.split("\n")[1]?.trim()}`);
  }
}

describe("diagramFailures", () => {
  it("names the file and line of a diagram Mermaid rejects", async () => {
    const text = [
      "# Guide",
      "",
      "```mermaid",
      "flowchart LR",
      "  broken -->",
      "```",
    ].join("\n");

    await expect(
      diagramFailures([{ path: "docs/guide.md", text }], parse)
    ).resolves.toEqual(["docs/guide.md:3: Parse error: broken -->"]);
  });

  it("passes diagrams Mermaid accepts and leaves other code alone", async () => {
    const text = [
      "```mermaid",
      "flowchart LR",
      "  A --> B",
      "```",
      "",
      "```ts",
      "const broken = true;",
      "```",
    ].join("\n");

    await expect(
      diagramFailures([{ path: "README.md", text }], parse)
    ).resolves.toEqual([]);
  });

  it("names every rejected diagram in every file", async () => {
    const broken = ["```mermaid", "flowchart LR", "  broken", "```"];
    const files = [
      { path: "a.md", text: [...broken, "", ...broken].join("\n") },
      { path: "b.md", text: ["Intro", ...broken].join("\n") },
    ];

    await expect(diagramFailures(files, parse)).resolves.toEqual([
      "a.md:1: Parse error: broken",
      "a.md:6: Parse error: broken",
      "b.md:2: Parse error: broken",
    ]);
  });

  it("finds every fence GitHub draws as Mermaid", async () => {
    const fenced = (open: string, close: string) => [
      open,
      "flowchart LR",
      "  broken",
      close,
    ];
    const text = [
      ...fenced("~~~mermaid", "~~~"),
      ...fenced("``` mermaid", "```"),
      ...fenced("```mermaid title", "```"),
      ...fenced("````mermaid", "````"),
      ...fenced("  ```mermaid", "  ```"),
      ...fenced("```mermaid", "`````"),
    ].join("\n");

    await expect(
      diagramFailures([{ path: "a.md", text }], parse)
    ).resolves.toEqual(
      [1, 5, 9, 13, 17, 21].map((line) => `a.md:${line}: Parse error: broken`)
    );
  });

  it("leaves a Mermaid fence quoted inside a longer fence, or indented as code, alone", async () => {
    const text = [
      "````md",
      "```mermaid",
      "  broken",
      "```",
      "````",
      "",
      "    ```mermaid",
      "      broken",
      "    ```",
    ].join("\n");

    await expect(
      diagramFailures([{ path: "a.md", text }], parse)
    ).resolves.toEqual([]);
  });

  it("reads a file with Windows line endings", async () => {
    const text = ["```mermaid", "flowchart LR", "  broken", "```"].join("\r\n");

    await expect(
      diagramFailures([{ path: "a.md", text }], parse)
    ).resolves.toEqual(["a.md:1: Parse error: broken"]);
  });

  it("names a diagram whose fence is never closed, which GitHub shows as code", async () => {
    const text = ["# Guide", "```mermaid", "flowchart LR", "  A --> B"].join(
      "\n"
    );

    await expect(
      diagramFailures([{ path: "docs/guide.md", text }], parse)
    ).resolves.toEqual(["docs/guide.md:2: this mermaid fence is never closed"]);
  });
});
