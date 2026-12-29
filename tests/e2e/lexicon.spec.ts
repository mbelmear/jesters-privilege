import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { lexicon } from "@/content/lexicon";
import { people } from "@/content/people";
import { repoRoot } from "../paths";

// The Lexicon is for the site's AI alone (GLOSSARY.md), so nothing the site
// ships holds it: read from out/, pages, scripts and data alike.
const OUT = join(repoRoot, "out");
const shipped = readdirSync(OUT, { recursive: true, withFileTypes: true })
  .filter((file) => file.isFile() && /\.(html|js|json|txt)$/.test(file.name))
  .map((file) => readFileSync(join(file.parentPath, file.name), "utf8"));

// A stretch of a text that HTML and JavaScript both write as it is: up to its
// first quotation mark or apostrophe.
const plainStretch = (text: string) => text.split(/["'’]/)[0].slice(0, 60);
const isShipped = (text: string) => {
  const stretch = plainStretch(text);
  if (stretch.length < 20) throw new Error(`"${stretch}" is too short to find`);
  return shipped.some((file) => file.includes(stretch));
};

test.describe("The built site", () => {
  test("holds none of the Lexicon", () => {
    expect(
      lexicon
        .filter(({ definition }) => isShipped(definition))
        .map(({ term }) => term)
    ).toEqual([]);
  });

  // Shows the check above can find what is there, and that a page carries only
  // the cards its own notes open.
  test("holds the Person cards its notes open, and no others", () => {
    expect(
      people
        .filter(({ about }) => isShipped(about.text[0]))
        .map(({ name }) => name)
    ).toEqual(["Thomas Aquinas"]);
  });
});
