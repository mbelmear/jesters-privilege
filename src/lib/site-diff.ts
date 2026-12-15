import { getElementsByTagName, getOuterHTML } from "domutils";
import { parseDocument } from "htmlparser2";

// Compares two builds of the site (`out/`) as a visitor gets them, for a
// refactor that should leave it as main builds it (scripts/site-compare.ts).
// The files alone can't say: the build ID and chunk hashes can change with
// every build, and React's streamed <script> data can arrive in another
// order, moving a tag within <head> (#247).

/** A built site: each file's path within `out/`, and its bytes as latin1. */
export type Site = ReadonlyMap<string, string>;

export type SiteDiff = {
  // How many files are the same byte for byte, build ID aside.
  identical: number;
  // Pages that differ only in scripts or the order of their head's tags.
  sameToVisitors: string[];
  // Next's code and page data, whose names and contents hold hashes.
  nextFiles: string[];
  // Everything else that changed, with which part of a page did, or which
  // side alone has it.
  different: string[];
};

export function compareSites(before: Site, after: Site): SiteDiff {
  const a = withoutBuildId(before, "before");
  const b = withoutBuildId(after, "after");
  const diff: SiteDiff = {
    identical: 0,
    sameToVisitors: [],
    nextFiles: [],
    different: [],
  };
  for (const path of [...new Set([...a.keys(), ...b.keys()])].sort()) {
    const was = a.get(path);
    const is = b.get(path);
    const others = isNextFile(path, a, b) ? diff.nextFiles : diff.different;
    if (was === undefined) others.push(`${path} (only after)`);
    else if (is === undefined) others.push(`${path} (only before)`);
    else if (was === is) diff.identical++;
    else if (path.endsWith(".html")) {
      const part = changedPart(was, is);
      if (part) diff.different.push(`${path} (${part})`);
      else diff.sameToVisitors.push(path);
    } else others.push(path);
  }
  return diff;
}

// The site with its build ID, in file names and contents, made the same for
// every build.
function withoutBuildId(site: Site, side: "before" | "after"): Site {
  const id = [...site.keys()]
    .map((path) => /^_next\/static\/([^/]+)\/_buildManifest\.js$/.exec(path))
    .find((match) => match)?.[1];
  if (!id) {
    throw new Error(
      `The ${side} folder isn't a built site: it has no _next/static/<build ID>/_buildManifest.js`
    );
  }
  return new Map(
    [...site].map(([path, text]) => [
      path.replaceAll(id, "BUILD_ID"),
      withoutRelease(path, text.replaceAll(id, "BUILD_ID")),
    ])
  );
}

// The build manifest says which version and commit it is, which every PR
// changes (ADR 0005).
function withoutRelease(path: string, text: string): string {
  return path === "build-manifest.json"
    ? text.replace(/"(version|commit)":(?:"[^"]*"|null)/g, '"$1":"-"')
    : text;
}

// Code and styles under _next/, and the data Next fetches to move between
// pages: a page's own .txt, and the pieces of it named __next.*.txt.
function isNextFile(path: string, before: Site, after: Site): boolean {
  if (path.startsWith("_next/")) return true;
  if (/(?:^|\/)__next\.[^/]*\.txt$/.test(path)) return true;
  const page = path.replace(/\.txt$/, ".html");
  return page !== path && (before.has(page) || after.has(page));
}

function changedPart(before: string, after: string) {
  const was = visitorsView(before);
  const is = visitorsView(after);
  if (was.body !== is.body) return "body";
  return was.head === is.head ? undefined : "head";
}

// A page's body without the scripts it runs, and its head's tags in one
// order, without those scripts or their preloads.
function visitorsView(html: string): { head: string; body: string } {
  const document = parseDocument(html.replace(SCRIPT, ""));
  const [head] = getElementsByTagName("head", document);
  const [body] = getElementsByTagName("body", document);
  return {
    head: (head?.children ?? [])
      .map((tag) => getOuterHTML(tag))
      .filter((tag) => !/^<link\b[^>]*\bas="script"/.test(tag))
      .sort()
      .join("\n"),
    body: body ? getOuterHTML(body) : "",
  };
}

// Every script but the JSON-LD that search engines read.
const SCRIPT =
  /<script\b(?![^>]*type="application\/ld\+json")[^>]*>[\s\S]*?<\/script>/g;
