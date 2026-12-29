/**
 * @jest-environment node
 */
import { codeOnly } from "@/lib/code-only";

const CODE =
  "const width: number = 336;\nexport const url = 'https://x.y/z';\n";

describe("codeOnly", () => {
  it("is the same whatever the comments and spacing say", () => {
    const commented = `// Makes images.\n\nconst width: number = 336; // px\n/** A link. */\nexport   const url = 'https://x.y/z';\n`;
    expect(codeOnly(commented)).toBe(codeOnly(CODE));
  });

  it("differs when the code does", () => {
    expect(codeOnly(CODE.replace("336", "337"))).not.toBe(codeOnly(CODE));
  });

  it("keeps what only looks like a comment", () => {
    expect(codeOnly(CODE)).toContain("https://x.y/z");
  });
});
