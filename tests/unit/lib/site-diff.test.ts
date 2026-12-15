/**
 * @jest-environment node
 */
import { compareSites } from "@/lib/site-diff";

// Build IDs as Next makes them.
const BEFORE = "hCrNpYhxvPHYcJBthznjU";
const AFTER = "v-X9zpOHXBnTubhDmTvL_";

const page = (body: string, head = "<title>A page</title>") =>
  `<!DOCTYPE html><html><head>${head}</head><body>${body}</body></html>`;

/** A built site's files: its build ID's own folder, and `files`. */
const site = (buildId: string, files: Record<string, string> = {}) =>
  new Map(
    Object.entries({
      [`_next/static/${buildId}/_buildManifest.js`]: "self.x=1",
      ...files,
    })
  );

describe("compareSites", () => {
  it("finds two builds of the same site the same, whatever their build IDs", () => {
    const build = (id: string) =>
      site(id, { "about.html": page(`<p>About</p><script>"${id}"</script>`) });
    expect(compareSites(build(BEFORE), build(AFTER))).toEqual({
      identical: 2,
      sameToVisitors: [],
      nextFiles: [],
      different: [],
    });
  });

  it("names a page whose body changed, and one whose head did", () => {
    const before = site(BEFORE, {
      "about.html": page("<p>About</p>"),
      "index.html": page("<p>Home</p>"),
    });
    const after = site(AFTER, {
      "about.html": page("<p>About us</p>"),
      "index.html": page("<p>Home</p>", "<title>Home</title>"),
    });
    expect(compareSites(before, after).different).toEqual([
      "about.html (body)",
      "index.html (head)",
    ]);
  });

  // React streams its <script> data in no fixed order, and a chunk's name
  // holds its hash (#247).
  it("sets apart a page that differs only in scripts and head order", () => {
    const before = site(BEFORE, {
      "about.html": page(
        '<p>About</p><script src="/_next/static/chunks/1.js"></script>',
        '<title>A</title><meta name="b"><link rel="preload" as="script" href="/1.js">'
      ),
    });
    const after = site(AFTER, {
      "about.html": page(
        '<script src="/_next/static/chunks/2.js"></script><p>About</p>',
        '<link rel="preload" as="script" href="/2.js"><meta name="b"><title>A</title>'
      ),
    });
    expect(compareSites(before, after)).toMatchObject({
      sameToVisitors: ["about.html"],
      different: [],
    });
  });

  it("names a page whose data for search engines changed", () => {
    const data = (name: string) =>
      page(`<script type="application/ld+json">{"name":"${name}"}</script>`);
    expect(
      compareSites(
        site(BEFORE, { "a.html": data("One") }),
        site(AFTER, { "a.html": data("Two") })
      ).different
    ).toEqual(["a.html (body)"]);
  });

  it("names a head tag that came twice", () => {
    const before = site(BEFORE, { "a.html": page("", '<meta name="b">') });
    const after = site(AFTER, {
      "a.html": page("", '<meta name="b"><meta name="b">'),
    });
    expect(compareSites(before, after).different).toEqual(["a.html (head)"]);
  });

  it("names any other file that changed, or that one side lacks", () => {
    const before = site(BEFORE, { "robots.txt": "A", "old.png": "1" });
    const after = site(AFTER, { "robots.txt": "B", "new.png": "1" });
    expect(compareSites(before, after).different).toEqual([
      "new.png (only after)",
      "old.png (only before)",
      "robots.txt",
    ]);
  });

  it("lists Next's code and page data apart, changed or on one side", () => {
    const before = site(BEFORE, {
      "about.html": page("<p>About</p>"),
      "about.txt": "1:data",
      "about/__next._full.txt": "1:data",
      "_next/static/chunks/1.js": "one",
    });
    const after = site(AFTER, {
      "about.html": page("<p>About</p>"),
      "about.txt": "2:data",
      "about/__next._full.txt": "2:data",
      "_next/static/chunks/2.js": "two",
    });
    expect(compareSites(before, after)).toMatchObject({
      nextFiles: [
        "_next/static/chunks/1.js (only before)",
        "_next/static/chunks/2.js (only after)",
        "about.txt",
        "about/__next._full.txt",
      ],
      different: [],
    });
  });

  it("leaves the version and commit out of the build manifest", () => {
    const manifest = (version: string, commit: string, guid: string) => ({
      "build-manifest.json": JSON.stringify({
        newestEpisodeGuid: guid,
        commit,
        version,
      }),
    });
    const before = site(BEFORE, manifest("1.1.8", "c1", "guid-1"));
    expect(
      compareSites(before, site(AFTER, manifest("1.1.9", "c2", "guid-1")))
    ).toMatchObject({ identical: 2, different: [] });
    expect(
      compareSites(before, site(AFTER, manifest("1.1.9", "c2", "guid-2")))
        .different
    ).toEqual(["build-manifest.json"]);
  });

  it("refuses a folder that isn't a built site", () => {
    expect(() => compareSites(site(BEFORE), new Map([["a.html", ""]]))).toThrow(
      "The after folder isn't a built site: it has no _next/static/<build ID>/_buildManifest.js"
    );
  });
});
