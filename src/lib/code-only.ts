import ts from "typescript";

// A script's TypeScript without its comments and blank lines, so an edit to
// those doesn't change what is stamped with it (scripts/images.ts). An object
// or list broken over more lines still does.
export function codeOnly(source: string): string {
  return ts
    .createPrinter({ removeComments: true })
    .printFile(
      ts.createSourceFile("script.ts", source, ts.ScriptTarget.Latest)
    );
}
