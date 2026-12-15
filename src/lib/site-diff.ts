import { getElementsByTagName, getOuterHTML } from "domutils";
import { parseDocument } from "htmlparser2";

// Compares two builds of the site (`out/`), for a refactor that should leave
// it as main builds it (scripts/site-compare.ts). The files alone can't say:
// the build ID changes with every build, and React can stream its <script>
// data in another order, moving a tag within <head> (#247). Anything else
// that differs is reported, since code and page data can change what a
// visitor sees as much as a page's HTML does.

/** A built site: each file's path within `out/`, and its bytes as latin1. */
export type Site = ReadonlyMap<string, string>;

export type SiteDiff = {
  // How many files are the same byte for byte, build ID aside.
  identical: number;
  // Pages, and the data Next fetches for them, holding the same things in
  // another order.
  reordered: string[];
  // Every other file that differs, with which part of a page does, or which
  // side alone has it.
  different: string[];
};

export function compareSites(before: Site, after: Site): SiteDiff {
  const a = withoutBuildId(before, "before");
  const b = withoutBuildId(after, "after");
  const diff: SiteDiff = { identical: 0, reordered: [], different: [] };
  for (const path of [...new Set([...a.keys(), ...b.keys()])].sort()) {
    const was = a.get(path);
    const is = b.get(path);
    if (was === undefined) diff.different.push(`${path} (only after)`);
    else if (is === undefined) diff.different.push(`${path} (only before)`);
    else if (was === is) diff.identical++;
    else if (path.endsWith(".html")) {
      const part = changedPart(was, is);
      if (part) diff.different.push(`${path} (${part})`);
      else diff.reordered.push(path);
    } else if (isPageData(path, a) && sorted(was) === sorted(is)) {
      diff.reordered.push(path);
    } else diff.different.push(path);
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

// The data Next fetches to move between pages: a page's own .txt, and the
// pieces of it named __next.*.txt. robots.txt, say, is neither.
function isPageData(path: string, site: Site): boolean {
  if (/(?:^|\/)__next\.[^/]*\.txt$/.test(path)) return true;
  return path.endsWith(".txt") && site.has(path.replace(/\.txt$/, ".html"));
}

const sorted = (text: string) => text.split("\n").sort().join("\n");

const PARTS = ["body", "head", "scripts"] as const;

// The first part of a page that changed, order aside, if one did.
function changedPart(before: string, after: string) {
  const was = partsOf(before);
  const is = partsOf(after);
  return PARTS.find((part) => was[part] !== is[part]);
}

// Every script but the JSON-LD that search engines read, which stays in its
// place as the page's text does.
const SCRIPT =
  /<script\b(?![^>]*type="application\/ld\+json")[^>]*>[\s\S]*?<\/script>/g;

// A page's body in order; its head's tags in one order, with what comes
// before them (the doctype and <html>'s attributes); and its scripts and
// their preloads, in one order.
function partsOf(html: string): Record<(typeof PARTS)[number], string> {
  const rest = html.replace(SCRIPT, "");
  const document = parseDocument(rest);
  const [head] = getElementsByTagName("head", document);
  const [body] = getElementsByTagName("body", document);
  const tags = (head?.children ?? []).map((tag) => getOuterHTML(tag));
  const isPreload = (tag: string) => /^<link\b[^>]*\bas="script"/.test(tag);
  return {
    body: body ? getOuterHTML(body) : "",
    head: [
      rest.split("<head", 1)[0],
      ...tags.filter((tag) => !isPreload(tag)).sort(),
    ].join("\n"),
    scripts: [...(html.match(SCRIPT) ?? []), ...tags.filter(isPreload)]
      .sort()
      .join("\n"),
  };
}
