/**
 * @jest-environment node
 */
import { tryShowNotes } from "@/lib/try-show-notes";

const rules = {
  droppedLinks: [/^example\.com$/],
  neverNamed: ["Redeemer"],
};
const pastors = {
  title: "Pastors",
  type: "full" as const,
  durationSeconds: 1800,
  feedNotesHtml:
    'Read <a href="https://example.org/">this</a>.<br /><a href="https://example.com">Us</a>',
};
const prophets = {
  title: "Mockery",
  type: "bonus" as const,
  durationSeconds: 300,
  feedNotesHtml: "Elijah mocks.",
};

function run(text: string) {
  const log: string[] = [];
  const code = tryShowNotes(text, [pastors, prophets], rules, (line) =>
    log.push(line)
  );
  return { code, log };
}

describe("tryShowNotes", () => {
  it("shows each Episode's fallback, then what the guard makes of each line", () => {
    const { code, log } = run(
      '["Try <a href=\\"https://example.org/\\">it</a>."]\n\n["Elijah."]\n'
    );
    expect(log).toEqual([
      "Pastors",
      '  without any: Read <a href="https://example.org/" target="_blank" rel="noopener noreferrer">this</a>.',
      '  passes: <p>Try <a href="https://example.org/" target="_blank" rel="noopener noreferrer">it</a>.</p>',
      "  fails, as they lack the link https://example.org/: <p>Elijah.</p>",
      "Mockery",
      "  without any: Elijah mocks.",
      '  fails, as they add the link https://example.org/: <p>Try <a href="https://example.org/" target="_blank" rel="noopener noreferrer">it</a>.</p>',
      "  passes: <p>Elijah.</p>",
    ]);
    expect(code).toBe(0);
  });

  it("holds each Episode to the paragraphs its type and length allow", () => {
    const { log } = run('["Elijah.", "Baal."]');
    expect(log.at(-1)).toBe(
      "  fails, as they have 2 paragraphs, more than 1: <p>Elijah.</p><p>Baal.</p>"
    );
    expect(log[2]).toMatch(/they lack the link/);
  });

  it.each(["nope", "{}", "[1]"])(
    "fails on a line that isn't a list of paragraphs: %s",
    (line) => {
      expect(run(`["One."]\n${line}`)).toEqual({
        code: 1,
        log: ['Line 2 isn\'t Show notes: write ["<paragraph>", "<paragraph>"]'],
      });
    }
  );

  it("fails with nothing to try", () => {
    expect(run(" \n")).toEqual({
      code: 1,
      log: ["No Show notes to try: put some on each line"],
    });
  });
});
