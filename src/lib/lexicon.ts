// The Lexicon (GLOSSARY.md): the theological terms the show uses, curated in
// src/content/lexicon.ts for the AI that writes for the site.
export type LexiconEntry = {
  readonly term: string;
  // Other ways the show says it: "post-mill".
  readonly forms: readonly string[];
  // What Whisper has written for it on the show.
  readonly mishearings: readonly string[];
  // What it means, or what those who hold it believe; never whether they're
  // right.
  readonly definition: string;
};
