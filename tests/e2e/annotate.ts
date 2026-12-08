/**
 * What a reporter's `onEnd` does with the tests it names: prints each as a
 * ::warning::, or, where they fail the run, as an ::error::.
 */
export function annotate(lines: readonly string[], fails: boolean) {
  for (const line of lines) {
    console.log(`::${fails ? "error" : "warning"}::${line}`);
  }
  if (fails && lines.length) return { status: "failed" as const };
}
