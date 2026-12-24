// Asks whoever runs a script to type something. The one way for a script here
// to (ESLint refuses node:readline elsewhere in scripts/), since it refuses
// where there's no keyboard: Claude Code's `!` prefix gives none, and #368's
// eval read that as "no" without saying why. The wizards check the same in
// bash (`-t 0`).
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";

export const hasKeyboard = () => process.stdin.isTTY === true;

// What was typed, or "" when it was closed with nothing typed.
async function ask(question: string, hidden: boolean): Promise<string> {
  if (!hasKeyboard()) {
    throw new Error("Run this in your own terminal: it needs typed input");
  }
  // Readline shows what's typed by writing it to its output.
  const nowhere = new Writable({ write: (_chunk, _encoding, done) => done() });
  const lines = createInterface({
    input: process.stdin,
    output: hidden ? nowhere : process.stdout,
    terminal: true,
  });
  const closed = new Promise<string>((resolve) =>
    lines.once("close", () => resolve(""))
  );
  const typed = lines.question(question);
  // Only now: until readline has the terminal, it echoes what's typed itself.
  if (hidden) process.stdout.write(question);
  const answer = await Promise.race([typed, closed]);
  lines.close();
  if (hidden) process.stdout.write("\n");
  return answer.trim();
}

/** Anything but "yes" is no. */
export const askYes = async (question: string): Promise<boolean> =>
  (await ask(`${question} Type yes to go on: `, false)).toLowerCase() === "yes";

/** For a key: nothing typed is shown. */
export const askHidden = (question: string): Promise<string> =>
  ask(`${question} (hidden): `, true);
