import ts from "typescript";

// A script's TypeScript with its comments, blank lines and spacing evened out,
// so what is stamped with it changes only when its code does
// (scripts/images.ts).
export function codeOnly(source: string): string {
  return ts
    .createPrinter({ removeComments: true })
    .printFile(
      ts.createSourceFile("script.ts", source, ts.ScriptTarget.Latest)
    );
}
