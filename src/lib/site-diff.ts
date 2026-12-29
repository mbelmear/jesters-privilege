import { isTag, isText, type ChildNode } from "domhandler";
import { getElementsByTagName, getOuterHTML, textContent } from "domutils";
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

/** Pages whose words changed alike, with each word that went or came. */
export type WordChange = { pages: string[]; gone: string[]; came: string[] };

/**
 * The words a change to copy takes from each page and gives it, punctuation
 * included, however many files repeat them: its text, its alt text and labels,
 * its titles and descriptions, its structured data, and the web manifest.
 * Words only moved don't show, nor do those outside the HTML: in a script, such
 * as a form's error messages, or drawn in a link-preview image.
 */
export function changedWords(before: Site, after: Site): WordChange[] {
  const changes = new Map<string, WordChange>();
  for (const path of [...new Set([...before.keys(), ...after.keys()])].sort()) {
    if (!/\.(?:html|webmanifest)$/.test(path)) continue;
    const was = before.get(path);
    const is = after.get(path);
    if (was === is) continue;
    const old = countWords(path, was);
    const now = countWords(path, is);
    const gone = extra(old, now);
    const came = extra(now, old);
    if (gone.length + came.length === 0) continue;
    const page =
      was === undefined
        ? `${path} (only after)`
        : is === undefined
          ? `${path} (only before)`
          : path;
    const key = JSON.stringify([gone, came]);
    const alike = changes.get(key);
    if (alike) alike.pages.push(page);
    else changes.set(key, { pages: [page], gone, came });
  }
  return [...changes.values()];
}

type Count = ReadonlyMap<string, number>;

// The words `some` has more of than `others`, with how many more past one.
function extra(some: Count, others: Count): string[] {
  return [...some].flatMap(([word, count]) => {
    const more = count - (others.get(word) ?? 0);
    if (more <= 0) return [];
    return more === 1 ? word : `${word} ×${more}`;
  });
}

function countWords(path: string, latin1 = ""): Count {
  const source = Buffer.from(latin1, "latin1").toString("utf8");
  const texts = path.endsWith(".html")
    ? textsIn(parseDocument(source).children)
    : textsInJson(JSON.parse(source || "null"));
  const count = new Map<string, number>();
  for (const word of texts.join(" ").split(/\s+/)) {
    if (word) count.set(word, (count.get(word) ?? 0) + 1);
  }
  return count;
}

// The attributes a visitor reads or hears, and the <meta> tags whose content is
// copy: "description", "og:title", "twitter:image:alt".
const SPOKEN = ["alt", "aria-label", "title", "placeholder"];
const COPY_META = /(?:^|:)(?:title|description|site_name|alt)$/;

function textsIn(nodes: readonly ChildNode[]): string[] {
  return nodes.flatMap((node) => {
    if (isText(node)) return node.data;
    if (!isTag(node)) return [];
    const { name, attribs, children } = node;
    if (name === "style") return [];
    if (name === "script") {
      return attribs.type === "application/ld+json"
        ? textsInJson(JSON.parse(textContent(node)))
        : [];
    }
    if (name === "meta") {
      return COPY_META.test(attribs.name ?? attribs.property ?? "")
        ? (attribs.content ?? "")
        : [];
    }
    return [...SPOKEN.map((key) => attribs[key] ?? ""), ...textsIn(children)];
  });
}

// Every string in some JSON but addresses, paths and colors.
function textsInJson(value: unknown): string[] {
  if (typeof value === "string") {
    return /^(?:https?:\/\/|\/|#)/.test(value) ? [] : [value];
  }
  return typeof value === "object" && value !== null
    ? Object.values(value).flatMap(textsInJson)
    : [];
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
 * Every value in the data React streams, with its name if it has one, however
 * React arranged them. React numbers a row as it finishes, and may give a
 * value a row of its own, named elsewhere by its id, or write it in place. So
 * a lone value's row is read where it's named, and ids themselves don't count.
 * Nor do order and nesting, or which list or object an id stands for.
 */
function values(stream: string): string {
  const rows = rowsOf(stream);
  const lone = new Map(
    rows.filter(({ data }) => LONE.test(data)).map((row) => [row.id, row.data])
  );
  const named = new Set<string>();
  const found = rows
    .filter(({ data }) => !LONE.test(data))
    .flatMap(({ data }) =>
      [...data.matchAll(VALUE)].flatMap(([all, name = "", after]) => {
        const value = name ? after : all;
        if (!value) return [name];
        const id = REFERENCE.exec(value)?.[1];
        if (id === undefined) return [name + value];
        const there = lone.get(id);
        if (there === undefined) return name ? [name] : [];
        named.add(id);
        return [name + there];
      })
    );
  const unnamed = [...lone].flatMap(([id, data]) =>
    named.has(id) ? [] : data
  );
  return [...found, ...unnamed].sort().join("\n");
}

// The stream's rows: "<id>:<JSON>\n", or "<id>:T<length in hex>,<text>" with
// nothing after it, whose text is given here as JSON too.
function rowsOf(stream: string): { id: string; data: string }[] {
  const rows: { id: string; data: string }[] = [];
  let rest = stream;
  while (rest !== "") {
    const [start, id = ""] = /^(?:([0-9a-f]*):)?/.exec(rest) ?? [""];
    const text = /^T([0-9a-f]+),/.exec(rest.slice(start.length));
    const from = start.length + (text?.[0].length ?? 0);
    const line = rest.indexOf("\n");
    const to = text
      ? from + parseInt(text[1], 16)
      : line === -1
        ? rest.length
        : line;
    const data = rest.slice(from, to);
    rows.push({ id, data: text ? JSON.stringify(data) : data });
    rest = rest.slice(text ? to : to + 1);
  }
  return rows;
}

// A row that is one value: a string, number or word.
const LONE = /^(?:"(?:[^"\\]|\\.)*"|[\w.+-]+)$/;
// Each value in a row, after the name an object gives it, if any. The name of
// a list or an object comes alone.
const VALUE =
  /("(?:[^"\\]|\\.)*":)("(?:[^"\\]|\\.)*"|[\w.+-]+)?|"(?:[^"\\]|\\.)*"|[\w.+-]+/g;
// The row "$2", "$L1f", "$@3" or "$4:props:children" names.
const REFERENCE = /^"\$[A-Z@]?([0-9a-f]+)(?::[^"]*)?"$/;

const PARTS = ["body", "head", "scripts", "data"] as const;

// The first part of a page that changed, its arrangement aside, if one did.
function changedPart(before: string, after: string) {
  const was = partsOf(before);
  const is = partsOf(after);
  return PARTS.find((part) => was[part] !== is[part]);
}

// Scripts loaded by address, which are Next's code and Cloudflare's analytics,
// and the ones that carry React's stream of data.
const CODE = /<script\b[^>]*\bsrc="[^>]*><\/script>/g;
const STREAM =
  /<script\b[^>]*>(?:\(self\.__next_f=[^<]*|self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\))<\/script>/g;
const CODE_PRELOAD = /^<link\b[^>]*\bas="script"/;
// Tags whose order can matter: a stylesheet, and a script the site writes.
const KEEPS_PLACE = /^<(?:(?:script|style)\b|link\b[^>]*\brel="stylesheet")/;

// A page's body, in order, scripts the site writes included; its head, with
// what comes before it (the doctype and <html>'s attributes); its scripts
// loaded by address; and the streamed data.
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
