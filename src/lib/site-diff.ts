import { getElementsByTagName, getOuterHTML } from "domutils";
import { parseDocument } from "htmlparser2";

// Compares two builds of the site (`out/`), for a refactor that should leave
// it as main builds it (scripts/site-compare.ts). The files alone can't say.
// The build ID changes with every build, and two builds of the same source can
// arrange a page's scripts, its head's tags and the data React streams into
// it differently (#247; seen again 2026-12-15). Any other change is a
// difference, since code and data can change what a visitor sees as much as
// HTML does.

/** A built site: each file's path within `out/`, and its bytes as latin1. */
export type Site = ReadonlyMap<string, string>;

export type SiteDiff = {
  // How many files are the same byte for byte, the build ID, version and
  // commit aside.
  identical: number;
  // Pages, and the data Next fetches for them, that hold the same things
  // arranged differently.
  rearranged: string[];
  // Every other file that differs, with which part of a page does, or which
  // side alone has it.
  different: string[];
};

export function compareSites(before: Site, after: Site): SiteDiff {
  const a = withoutBuildId(before, "before");
  const b = withoutBuildId(after, "after");
  const diff: SiteDiff = { identical: 0, rearranged: [], different: [] };
  for (const path of [...new Set([...a.keys(), ...b.keys()])].sort()) {
    const was = a.get(path);
    const is = b.get(path);
    if (was === undefined) diff.different.push(`${path} (only after)`);
    else if (is === undefined) diff.different.push(`${path} (only before)`);
    else if (was === is) diff.identical++;
    else if (path.endsWith(".html")) {
      const part = changedPart(was, is);
      if (part) diff.different.push(`${path} (${part})`);
      else diff.rearranged.push(path);
    } else if (isPageData(path, a) && values(was) === values(is)) {
      diff.rearranged.push(path);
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

/**
 * The distinct values in the data React streams, however it arranged them.
 * The data is rows, "<id>:<JSON>\n", or "<id>:T<length in hex>,<text>" with
 * nothing after it. React numbers a row as it finishes, and may give a value
 * a row of its own or write it in place, so row ids and the "$…" strings that
 * refer to them don't count.
 */
function values(stream: string): string {
  const found = new Set<string>();
  let rest = stream;
  while (rest !== "") {
    const text = /^[0-9a-f]*:T([0-9a-f]+),/.exec(rest);
    const end = text
      ? text[0].length + parseInt(text[1], 16)
      : rest.indexOf("\n") + 1 || rest.length;
    if (text) found.add(JSON.stringify(rest.slice(text[0].length, end)));
    else {
      const row = rest.slice(0, end).replace(/^[0-9a-f]*:/, "");
      for (const [value] of row.matchAll(VALUE)) {
        if (!REFERENCE.test(value)) found.add(value);
      }
    }
    rest = rest.slice(end);
  }
  return [...found].sort().join("\n");
}

// A JSON string, or a number or word outside one.
const VALUE = /"(?:[^"\\]|\\.)*"|[\w.+-]+/g;
// "$2", "$L1f", "$@3" or "$4:props:children".
const REFERENCE = /^"\$[A-Z@]?[0-9a-f]+(?::[^"]*)?"$/;

const PARTS = ["body", "head", "scripts", "data"] as const;

// The first part of a page that changed, its arrangement aside, if one did.
function changedPart(before: string, after: string) {
  const was = partsOf(before);
  const is = partsOf(after);
  return PARTS.find((part) => was[part] !== is[part]);
}

// The scripts Next adds: its code's, by address, and the stream of data.
const CODE = /<script\b[^>]*\bsrc="[^>]*><\/script>/g;
const STREAM =
  /<script\b[^>]*>(?:\(self\.__next_f=[^<]*|self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\))<\/script>/g;
const CODE_PRELOAD = /^<link\b[^>]*\bas="script"/;
// Tags whose order can matter: a stylesheet, and a script the site writes.
const KEEPS_PLACE = /^<(?:(?:script|style)\b|link\b[^>]*\brel="stylesheet")/;

// A page's body, in order, scripts the site writes included; its head, with
// what comes before it (the doctype and <html>'s attributes); the addresses of
// Next's code; and the streamed data.
function partsOf(html: string): Record<(typeof PARTS)[number], string> {
  const rest = html.replace(STREAM, "").replace(CODE, "");
  const document = parseDocument(rest);
  const [head] = getElementsByTagName("head", document);
  const [body] = getElementsByTagName("body", document);
  const tags = (head?.children ?? []).map((tag) => getOuterHTML(tag));
  const preloads = tags.filter((tag) => CODE_PRELOAD.test(tag));
  const others = tags.filter((tag) => !CODE_PRELOAD.test(tag));
  return {
    body: body ? getOuterHTML(body) : "",
    head: [
      rest.split("<head", 1)[0],
      ...others.filter((tag) => KEEPS_PLACE.test(tag)),
      ...others.filter((tag) => !KEEPS_PLACE.test(tag)).sort(),
    ].join("\n"),
    scripts: [...(html.match(CODE) ?? []), ...preloads].sort().join("\n"),
    data: values(
      [...html.matchAll(STREAM)]
        .map(([, chunk]) => (chunk ? String(JSON.parse(chunk)) : ""))
        .join("")
    ),
  };
}
