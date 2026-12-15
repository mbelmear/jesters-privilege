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

/** What compareSites finds between two builds holding these files. */
const compare = (
  before: Record<string, string>,
  after: Record<string, string>
) => compareSites(site(BEFORE, before), site(AFTER, after));

describe("compareSites", () => {
  it("finds two builds of the same site the same, whatever their build IDs", () => {
    const about = (id: string) => ({
      "about.html": page(`<p>About</p><script>"${id}"</script>`),
    });
    expect(compare(about(BEFORE), about(AFTER))).toEqual({
      identical: 2,
      reordered: [],
      different: [],
    });
  });

  // React can stream its <script> data in another order, moving a tag within
  // <head> (#247).
  it("sets apart a page whose scripts and head tags only moved", () => {
    expect(
      compare(
        {
          "a.html": page(
            "<p>A</p><script>1</script><script>2</script>",
            '<title>A</title><meta name="b">'
          ),
          "a.txt": "1:one\n2:two\n",
        },
        {
          "a.html": page(
            "<script>2</script><p>A</p><script>1</script>",
            '<meta name="b"><title>A</title>'
          ),
          "a.txt": "2:two\n1:one\n",
        }
      )
    ).toEqual({ identical: 1, reordered: ["a.html", "a.txt"], different: [] });
  });

  const LD = '<script type="application/ld+json">';
  it.each([
    ["body", page("<p>One</p>"), page("<p>Two</p>")],
    ["body", page(`${LD}1</script>`), page(`${LD}2</script>`)],
    ["head", page("", "<title>1</title>"), page("", "<title>2</title>")],
    [
      "head",
      page("", '<meta name="b">'),
      page("", '<meta name="b"><meta name="b">'),
    ],
    ["head", page(""), page("").replace("<html>", '<html lang="fr">')],
    ["head", page(""), page("").replace("<!DOCTYPE html>", "")],
    ["scripts", page("<script>theme()</script>"), page("")],
    [
      "scripts",
      page("", '<link rel="preload" as="script" href="/1.js">'),
      page("", '<link rel="preload" as="script" href="/2.js">'),
    ],
  ])("says a page's %s changed", (part, before, after) => {
    expect(
      compare({ "a.html": before }, { "a.html": after }).different
    ).toEqual([`a.html (${part})`]);
  });

  it("names any other file that changed, or that one side lacks", () => {
    expect(
      compare(
        {
          "_next/static/chunks/1.js": "one",
          "a.txt": "1:one",
          "old.png": "1",
          "robots.txt": "A\nB",
        },
        {
          "_next/static/chunks/1.js": "two",
          "a.txt": "1:two",
          "new.png": "1",
          "robots.txt": "B\nA",
        }
      ).different
    ).toEqual([
      "_next/static/chunks/1.js",
      "a.txt",
      "new.png (only after)",
      "old.png (only before)",
      "robots.txt",
    ]);
  });

  it("leaves the version and commit out of the build manifest", () => {
    const manifest = (
      version: string,
      commit: string | null,
      guid: string
    ) => ({
      "build-manifest.json": JSON.stringify({
        newestEpisodeGuid: guid,
        commit,
        version,
      }),
    });
    const before = manifest("1.1.8", "c1", "guid-1");
    expect(compare(before, manifest("1.1.9", null, "guid-1"))).toMatchObject({
      identical: 2,
      different: [],
    });
    expect(
      compare(before, manifest("1.1.9", null, "guid-2")).different
    ).toEqual(["build-manifest.json"]);
  });

  it("refuses a folder that isn't a built site", () => {
    expect(() => compareSites(site(BEFORE), new Map([["a.html", ""]]))).toThrow(
      "The after folder isn't a built site: it has no _next/static/<build ID>/_buildManifest.js"
    );
  });
});
