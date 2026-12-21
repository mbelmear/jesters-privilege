// The outside services the Worker's endpoints take as injected dependencies:
// the Turnstile verifier and email sender for src/lib/submit.ts, and the ESV
// API for src/lib/passage.ts.

import { site } from "@/content/site";
import type { Fetch as TextFetch } from "@/lib/download";
import type { LookUpPassage, Verse } from "@/lib/passage";
import type { Email, SubmitDeps } from "@/lib/submit";

// Where Submissions go. Cloudflare's send_email binding only delivers to a
// verified destination address in Email Routing, so this is the show's Gmail,
// not the hello@ alias that forwards to it (wrangler.jsonc pins the binding to
// the same address).
export const SUBMISSION_INBOX = "thejestersprivilegepodcast@gmail.com";

const SITEVERIFY_URL =
  "https://challenges.cloudflare.com/turnstile/v0/siteverify";

const FROM = {
  email: "submit@jestersprivilegepodcast.com",
  name: `${site.name} site`,
};

// siteverify answers success:false for a bad secret too. That's our fault, not
// the listener's, so it fails loudly instead of reading as a rejected token.
const SECRET_ERRORS = ["missing-input-secret", "invalid-input-secret"];

// The structured form of Cloudflare's send_email binding.
export type SendEmailBinding = {
  send(message: {
    from: { email: string; name: string };
    to: string;
    subject: string;
    text: string;
  }): Promise<unknown>;
};

type Fetch = (url: string, init: RequestInit) => Promise<Response>;

export function turnstileVerifier(
  secret: string,
  fetch: Fetch
): SubmitDeps["verifyTurnstile"] {
  return async (token, ip) => {
    const form = new URLSearchParams({ secret, response: token });
    if (ip !== null) form.set("remoteip", ip);
    const response = await fetch(SITEVERIFY_URL, {
      method: "POST",
      body: form,
    });
    if (!response.ok) {
      throw new Error(`Turnstile siteverify answered ${response.status}`);
    }
    const verdict: unknown = await response.json();
    if (
      typeof verdict !== "object" ||
      verdict === null ||
      !("success" in verdict) ||
      typeof verdict.success !== "boolean"
    ) {
      throw new Error("Turnstile siteverify answered without a success flag");
    }
    const codes =
      "error-codes" in verdict && Array.isArray(verdict["error-codes"])
        ? verdict["error-codes"].filter((c) => typeof c === "string")
        : [];
    const secretErrors = codes.filter((c) => SECRET_ERRORS.includes(c));
    if (secretErrors.length > 0) {
      throw new Error(
        `Turnstile siteverify refused TURNSTILE_SECRET_KEY: ${secretErrors.join(", ")}`
      );
    }
    return verdict.success;
  };
}

export function emailSender(
  binding: SendEmailBinding
): SubmitDeps["sendEmail"] {
  return async (email: Email) => {
    await binding.send({ from: FROM, to: SUBMISSION_INBOX, ...email });
  };
}

const ESV_URL = "https://api.esv.org/v3/passage/html/";

// The words alone: no headings, footnotes or player, nor the reference, which
// the answer gives apart. The short copyright, "(ESV)" after the text, stays.
const ESV_OPTIONS = {
  "include-headings": "false",
  "include-subheadings": "false",
  "include-footnotes": "false",
  "include-passage-references": "false",
  "include-audio-link": "false",
};

// The Worker passes its own fetch; the Episode writer, a step of Transcribe,
// passes fetchWithTimeout (src/lib/download.ts), so a hung ESV API fails its
// notes rather than the run.
export function esvLookup(key: string, fetch: TextFetch): LookUpPassage {
  return async (reference) => {
    const query = new URLSearchParams({ q: reference, ...ESV_OPTIONS });
    const response = await fetch(`${ESV_URL}?${query}`, {
      headers: { Authorization: `Token ${key}` },
    });
    // A refused key is a 403, not a 401 (asked on 2026-12-15).
    if (!response.ok) {
      throw new Error(`The ESV API answered ${response.status}`);
    }
    let answer: unknown;
    try {
      answer = JSON.parse(await response.text());
    } catch {
      throw new Error("The ESV API answered with something other than JSON");
    }
    return readEsvAnswer(answer);
  };
}

// The ESV API's docs don't say how it reports a reference it can't resolve.
// Asked on 2026-12-15 for "Hezekiah 1:1", it answered 200 with an empty
// `canonical`, `parsed` and `passages`. A chapter or verse that doesn't exist
// in a real book gets a passage all the same: isWhatWasAsked
// (src/lib/passage.ts) catches those.
function readEsvAnswer(answer: unknown): Awaited<ReturnType<LookUpPassage>> {
  if (
    typeof answer !== "object" ||
    answer === null ||
    !("canonical" in answer && "parsed" in answer && "passages" in answer) ||
    typeof answer.canonical !== "string" ||
    !Array.isArray(answer.parsed) ||
    !Array.isArray(answer.passages)
  ) {
    throw new Error("The ESV API answered without a list of passages");
  }
  if (answer.passages.length === 0) return null;
  const html = answer.passages[0];
  const range = answer.parsed[0];
  if (typeof html !== "string" || !Array.isArray(range)) {
    throw new Error("The ESV API answered with a passage it didn't place");
  }
  return {
    reference: answer.canonical,
    html,
    first: readVerse(range[0]),
    last: readVerse(range[1]),
  };
}

// The ESV API numbers a verse by its book, chapter and verse: Ephesians 2:8 is
// 49002008.
function readVerse(id: unknown): Verse {
  if (typeof id !== "number") {
    throw new Error("The ESV API answered with a verse that isn't a number");
  }
  return { chapter: Math.floor(id / 1000) % 1000, verse: id % 1000 };
}
