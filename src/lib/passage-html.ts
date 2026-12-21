// The passage panel shows Crossway's markup from the Passage endpoint
// (src/lib/passage.ts), which passes it on from the ESV API. Before it goes on
// the page it keeps only what a passage is made of: paragraphs, verse and
// chapter numbers, poetry's lines, the divine name, and Crossway's "(ESV)"
// link to esv.org. So a changed or tampered answer can't run a script on the
// site, or link a visitor anywhere else. Runs in the browser, on its DOMParser.

// Elements a passage is made of, which keep their words and their class.
const KEPT = new Set([
  "P",
  "B",
  "I",
  "EM",
  "STRONG",
  "SPAN",
  "BR",
  "SUP",
  "SMALL",
  "A",
]);

// Elements that hold no words of a passage, dropped with all they hold.
// Anything else (a heading, a div) gives up its markup and keeps its words.
const DROPPED = new Set([
  "SCRIPT",
  "STYLE",
  "TEMPLATE",
  "IFRAME",
  "OBJECT",
  "EMBED",
  "IMG",
  "SVG",
  "MATH",
  "NOSCRIPT",
  "LINK",
  "META",
  "AUDIO",
  "VIDEO",
  "FORM",
  "INPUT",
  "BUTTON",
  "TEXTAREA",
  "SELECT",
]);

// Only a link to esv.org stays a link.
const ESV_LINK = /^https?:\/\/(?:www\.)?esv\.org(?:\/|$)/;

export function passageHtml(html: string): string {
  const { body } = new DOMParser().parseFromString(
    `<!DOCTYPE html><body>${html}</body>`,
    "text/html"
  );
  keepPassage(body);
  return body.innerHTML;
}

function keepPassage(parent: Element): void {
  for (const element of [...parent.children]) {
    if (DROPPED.has(element.tagName)) {
      element.remove();
      continue;
    }
    keepPassage(element);
    const href = element.getAttribute("href") ?? "";
    const isLink = element.tagName === "A" && ESV_LINK.test(href);
    if (!KEPT.has(element.tagName) || (element.tagName === "A" && !isLink)) {
      element.replaceWith(...element.childNodes);
      continue;
    }
    for (const { name } of [...element.attributes]) {
      if (name !== "class" && !(isLink && name === "href")) {
        element.removeAttribute(name);
      }
    }
  }
}
