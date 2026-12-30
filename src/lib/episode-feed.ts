// The Episode feed: what the build knows of the show's Episodes, each Episode's
// Transcript, AI-written pieces, book covers and Listen links. It asks a source
// (the live feed or a fixture, each an adapter) once per build, before
// `next build`, and saves the answer as one snapshot (`lookUp`, written by
// `npm run snapshot`). Pages and the build manifest then read only that
// snapshot: Next renders them in several worker processes, and a network read
// made in each could succeed in one and fail in another, leaving a page that
// disagrees with the manifest the feed check compares against
// (CODING_STANDARDS.md).
import { fittingBooks, type SavedBook } from "./book-cards";
import {
  findCovers,
  parseCovers,
  type CoverFetch,
  type CoverFiles,
  type Covers,
  type ShownBook,
} from "./book-covers";
import { buildRecord, type BuildRecord } from "./build-manifest";
import { chaptersProblem, type Chapter } from "./chapters";
import type { Site } from "./content";
import { errorMessage, type Fetch } from "./download";
import {
  APP_NAMES,
  EPISODE_LISTEN_APPS,
  episodeListenLinks,
  lookUpApple,
  parseLookups,
  serializeLookups,
  type AppLookup,
  type EpisodeListenApp,
  type EpisodeListenLink,
  type Lookups,
} from "./episode-listen-links";
import {
  americanSpellingsIn,
  loadPieces,
  parseSavedPieces,
  type EpisodePieces,
  type SavedPieces,
} from "./episode-pieces";
import { parseFeed, type Episode } from "./feed";
import {
  noteIdentity,
  noteName,
  noteProblem,
  type ShownNote,
} from "./margin-notes";
import { esvUrl } from "./passage";
import { cardOf, personNamed, type Person } from "./people";
import type { SavedFile } from "./saved-file";
import { placedNotes, withoutDroppedLinks, type ShowNotes } from "./show-notes";
import { lookUpSpotify, type SpotifyKey } from "./spotify-lookup";
import {
  loadTranscriptTexts,
  parseCues,
  parseTranscript,
  parseTranscriptTexts,
  serializeTranscriptTexts,
  type ShownTranscript,
  type TranscriptText,
  type TranscriptTexts,
} from "./transcript";

// Where the feed and what it links to come from (src/lib/feed-source.ts).
export type FeedSourceAdapter = {
  // The feed's public address, which podcast apps subscribe to and the page
  // head links to.
  readonly address: string;
  // A fixture's Episodes are draft copy.
  readonly draft?: true;
  // The feed's RSS. Throws when it can't be had, failing the build so the
  // last good deploy stays live (ADR 0001).
  feedText(): Promise<string>;
  // Downloads the Transcript the feed links to.
  hostTranscript: Fetch;
  // The file of this name on the `transcripts` branch, which holds the site's
  // own Transcripts (ADR 0003) and the AI-written pieces (ADR 0006), or null
  // when there is none. Throws when the branch can't be read, failing the
  // build as `feedText` does.
  savedFile: SavedFile;
  // Answers Apple's lookup of the show's Episodes.
  appleLookup: Fetch;
  // Answers Open Library's search and gives its covers, for the Book cards.
  openLibrary: CoverFetch;
  // Asks Spotify for the show's Episodes; only the live feed can.
  spotify?: SpotifyAccess;
};

export type SpotifyAccess = {
  fetch: Fetch;
  // The key to ask with; going without it is a failed lookup (`spotifyKey`).
  key(): SpotifyKey;
};

// Everything a build reads of the feed, asked once.
export type FeedSnapshot = {
  feed: string;
  transcripts: TranscriptTexts;
  pieces: SavedPieces;
  covers: Covers;
  lookups: Lookups;
};

export type SnapshotStore = {
  read(): Promise<FeedSnapshot>;
  write(snapshot: FeedSnapshot): Promise<void>;
};

export type EpisodeFeed = {
  readonly address: string;
  readonly draft?: true;
  // Every Episode, newest first, from the snapshot, each opening with its
  // Recap where it has one.
  episodes(): Promise<Episode[]>;
  // An Episode's Transcript, the cleaned one where it has one, or null when it
  // has none (the snapshot's log said why). With it come the Episode's
  // Chapters, none when they don't fit it, and its Margin notes, less any
  // that doesn't, each person's with their Person card if they have one.
  transcript(episode: Pick<Episode, "guid">): Promise<ShownTranscript | null>;
  // An Episode's Show notes: the AI's, or, when it has none, its Feed notes
  // without the links the site already shows.
  showNotes(episode: Pick<Episode, "guid">): Promise<ShowNotes>;
  // An Episode's Book cards, less any whose link can't be shown; none when it
  // has none saved.
  bookCards(episode: Pick<Episode, "guid">): Promise<ShownBook[]>;
  // The Episode's Listen link in each app the show is on; the feed's `warn`
  // names each one that opens the show for want of the Episode's own.
  listenLinks(
    episode: Pick<Episode, "guid" | "title">
  ): Promise<EpisodeListenLink[]>;
  // The build record of the snapshot, which the build manifest publishes.
  record(): Promise<BuildRecord>;
  // Asks the source afresh for everything a build reads. Throws when the feed
  // or a saved file can't be read or breaks a rule (#412). A saved file that's
  // missing, a piece marked failed, a host's Transcript that can't be had and a
  // failed lookup never throw: `warn` names each Episode left without its
  // Transcript, Recap, Show notes, Chapters, Margin notes or Book cards, each
  // note that doesn't fit its Transcript, each person noted who is left
  // without a Person card, unless src/content/people.ts says that Episode means
  // someone else, each book without a cover, each whose cleaned Transcript
  // failed, each whose Feed notes keep their footer, and each app whose lookup
  // failed. Covers are looked up only with `covers` to save them in, so the
  // feed check, which shows none, asks for none.
  lookUp(options?: {
    warn?: (message: string) => void;
    covers?: CoverFiles;
  }): Promise<FeedSnapshot>;
  // The feed's Episodes read afresh, for a run with no snapshot that needs
  // nothing else (Transcribe).
  freshEpisodes(): Promise<Episode[]>;
};

export function createEpisodeFeed(
  source: FeedSourceAdapter,
  store: SnapshotStore,
  {
    listen,
    droppedLinks,
    people,
    warn = (message) => console.warn(message),
  }: {
    listen: Site["listen"];
    // The links no Show notes hold (src/content/dropped-links.ts).
    droppedLinks: readonly RegExp[];
    // Whoever has a Person card (src/content/people.ts).
    people: readonly Person[];
    warn?: (message: string) => void;
  }
): EpisodeFeed {
  let snapshot: Promise<FeedSnapshot> | undefined;
  const read = () => (snapshot ??= store.read());
  let episodes: Promise<Episode[]> | undefined;
  const readEpisodes = () =>
    (episodes ??= read().then(({ feed, pieces }) =>
      parseFeed(feed).map((episode) => {
        const recap = pieces.get(episode.guid)?.recap;
        return recap?.status === "written"
          ? { ...episode, opening: { text: recap.text, byAi: true } }
          : episode;
      })
    ));

  const notesOf = (
    guid: string,
    text: TranscriptText | undefined,
    pieces: EpisodePieces | undefined
  ) => fittingNotes(text, pieces, (name) => personNamed(people, name, guid));

  async function lookUpApps(found: readonly Episode[]): Promise<Lookups> {
    const lookups: { [A in EpisodeListenApp]?: AppLookup } = {};
    const apple = listen["apple-podcasts"];
    if (apple) {
      lookups["apple-podcasts"] = await lookUpApple(apple, source.appleLookup);
    }
    const spotify = listen.spotify;
    if (spotify && source.spotify) {
      lookups.spotify = await lookUpSpotify(
        spotify,
        source.spotify.key(),
        found,
        source.spotify.fetch
      );
    }
    return lookups;
  }

  return {
    address: source.address,
    draft: source.draft,
    episodes: async () => [...(await readEpisodes())],
    async transcript(episode) {
      const { transcripts, pieces } = await read();
      const text = transcripts.get(episode.guid);
      if (text === undefined) return null;
      const saved = pieces.get(episode.guid);
      const { chapters } = fittingChapters(text, saved);
      return {
        paragraphs: parseTranscript(text.vtt, chapters),
        cleaned: text.cleaned,
        chapters,
        notes: notesOf(episode.guid, text, saved).notes,
      };
    },
    async showNotes({ guid }) {
      const { transcripts, pieces } = await read();
      const saved = pieces.get(guid);
      const { notes } = notesOf(guid, transcripts.get(guid), saved);
      const placed = placedShowNotes(saved, notes);
      if (placed !== null) {
        return { html: placed.html, byAi: true, notes: placed.notes };
      }
      const episode = (await readEpisodes()).find((e) => e.guid === guid);
      if (!episode) {
        throw new Error(`The feed has no Episode with guid "${guid}"`);
      }
      return {
        html: withoutDroppedLinks(episode.feedNotesHtml, droppedLinks),
        byAi: false,
        notes: [],
      };
    },
    async bookCards({ guid }) {
      const { pieces, covers } = await read();
      return booksOf(pieces.get(guid)).books.map(({ title, author, url }) => ({
        title,
        author: author ?? null,
        url,
        cover: covers.get(url) ?? null,
      }));
    },
    async listenLinks(episode) {
      return episodeListenLinks(episode, listen, (await read()).lookups, warn);
    },
    record: async () => buildRecord(await read()),
    async lookUp({ warn: lookUpWarn = warn, covers: files } = {}) {
      const feed = await source.feedText();
      const found = parseFeed(feed, { warn: lookUpWarn });
      const saved = (fileName: string) => source.savedFile(fileName);
      const [transcripts, pieces, lookups] = await Promise.all([
        loadTranscriptTexts(found, {
          fetch: source.hostTranscript,
          saved,
          warn: lookUpWarn,
        }),
        loadPieces(found, { saved, warn: lookUpWarn }),
        lookUpApps(found),
      ]);
      for (const { guid, title } of found) {
        const failure = pieces.get(guid)?.transcript;
        const text = transcripts.get(guid);
        const american = americanSpellingsIn(pieces.get(guid) ?? {});
        if (american.length > 0) {
          const each = american.map(
            ({ american: word, british }) => `${word} (${british})`
          );
          lookUpWarn(
            `Episode "${title}" has American spellings in its AI-written pieces: ${each.join(", ")}`
          );
        }
        const { problem } = fittingChapters(text, pieces.get(guid));
        if (problem !== null) {
          lookUpWarn(
            `Episode "${title}" left without its Chapters, which don't fit its Transcript: ${problem}`
          );
        }
        const { notes, problems, cardless } = notesOf(
          guid,
          text,
          pieces.get(guid)
        );
        for (const problem of problems) {
          lookUpWarn(`Episode "${title}" left without its ${problem}`);
        }
        if (cardless.length > 0) {
          lookUpWarn(
            `Episode "${title}" names people without a Person card: ${cardless.join(", ")}`
          );
        }
        for (const problem of booksOf(pieces.get(guid)).problems) {
          lookUpWarn(`Episode "${title}" left without its ${problem}`);
        }
        const placed = placedShowNotes(pieces.get(guid), notes);
        for (const { said, reason } of placed?.unplaced ?? []) {
          lookUpWarn(
            `Episode "${title}" left without its Show notes' Margin note on ${said}: ${reason}`
          );
        }
        if (failure && text?.cleaned === false) {
          lookUpWarn(
            `Episode "${title}" shows its Transcript uncleaned, as the cleanup failed: ${failure.reason}`
          );
        }
      }
      for (const app of EPISODE_LISTEN_APPS) {
        const lookup = lookups[app];
        if (lookup?.kind === "failed") {
          lookUpWarn(
            `${APP_NAMES[app]} lookup failed, so no Episode has its ${APP_NAMES[app]} Listen link: ${lookup.reason}`
          );
        }
      }
      const covers: Covers = files
        ? await findCovers(
            found.flatMap(({ guid }) => booksOf(pieces.get(guid)).books),
            { files, openLibrary: source.openLibrary, warn: lookUpWarn }
          )
        : new Map();
      return { feed, transcripts, pieces, covers, lookups };
    },
    freshEpisodes: async () => parseFeed(await source.feedText()),
  };
}

// The Episode's Chapters, if they fit the Transcript it shows, and otherwise
// none and why: a hand edit to either can move one off its cue. Which names a
// title holds is the Episode writer's to check, not an edit's.
function fittingChapters(
  text: TranscriptText | undefined,
  pieces: EpisodePieces | undefined
): { chapters: Chapter[]; problem: string | null } {
  const saved = pieces?.chapters;
  if (text === undefined || saved?.status !== "written") {
    return { chapters: [], problem: null };
  }
  const problem = chaptersProblem(saved.chapters, parseCues(text.vtt), []);
  return { chapters: problem === null ? saved.chapters : [], problem };
}

// The Episode's Margin notes that fit the Transcript it shows, in order, and
// why each other one doesn't: a hand edit can move one off its cue, write a
// reference the passage route refuses, or give a link that isn't a web
// address. The ESV isn't asked again, nor are a name's sources. `whoIs` finds
// the person a person note names, and `cardless` lists each it can't, and why,
// but for one the file says is someone else.
function fittingNotes(
  text: TranscriptText | undefined,
  pieces: EpisodePieces | undefined,
  whoIs: (name: string) => ReturnType<typeof personNamed>
): { notes: ShownNote[]; problems: string[]; cardless: string[] } {
  const saved = pieces?.marginNotes;
  if (text === undefined || saved?.status !== "written") {
    return { notes: [], problems: [], cardless: [] };
  }
  const cues = parseCues(text.vtt);
  const notes = new Map<string, ShownNote>();
  const cardless = new Set<string>();
  const problems: string[] = [];
  for (const note of saved.notes) {
    const key = noteIdentity(note);
    const problem =
      noteProblem(note, cues) ??
      (notes.has(key) ? "it repeats a note on the same cue" : null);
    if (problem !== null) {
      problems.push(`Margin note on ${noteName(note)}: ${problem}`);
      continue;
    }
    if (note.kind === "scripture") {
      notes.set(key, { ...note, url: esvUrl(note.reference) });
      continue;
    }
    const { startSeconds, name, url = null } = note;
    if (note.kind === "book") {
      notes.set(key, { kind: "book", startSeconds, name, url });
      continue;
    }
    const { person, problem: noCard } = whoIs(name);
    if (noCard !== null) cardless.add(`${name} (${noCard})`);
    notes.set(key, {
      kind: "person",
      startSeconds,
      name,
      url,
      ...(person && { card: cardOf(person) }),
    });
  }
  return {
    notes: [...notes.values()].sort((a, b) => a.startSeconds - b.startSeconds),
    problems,
    cardless: [...cardless],
  };
}

// The Episode's books that can be shown, and why each other can't.
function booksOf(pieces: EpisodePieces | undefined): {
  books: SavedBook[];
  problems: string[];
} {
  const saved = pieces?.bookCards;
  return fittingBooks(saved?.status === "written" ? saved.books : []);
}

// The AI's Show notes, with the Margin notes in them that the Transcript's
// fitting notes repeat, or null when it has none saved.
function placedShowNotes(
  pieces: EpisodePieces | undefined,
  notes: readonly ShownNote[]
): ReturnType<typeof placedNotes> | null {
  const written = pieces?.showNotes;
  if (written?.status !== "written") return null;
  return placedNotes(written.text, notes);
}

// The snapshot as a file: `.feed-snapshot.json` in a build (gitignored).
export function fileSnapshotStore(
  path: string,
  io: {
    readFile: (path: string) => Promise<string>;
    writeFile: (path: string, text: string) => Promise<void>;
  }
): SnapshotStore {
  const named = `The feed snapshot ${path}`;
  return {
    async read() {
      let text: string;
      try {
        text = await io.readFile(path);
      } catch (error: unknown) {
        throw new Error(
          `${named} can't be read, so run \`npm run snapshot\` before \`next build\` (npm run build does): ${errorMessage(error)}`
        );
      }
      let value: unknown;
      try {
        value = JSON.parse(text);
      } catch {
        throw new Error(`${named} isn't JSON`);
      }
      return parseSnapshot(named, value);
    },
    write: (snapshot) =>
      io.writeFile(
        path,
        JSON.stringify({
          feed: snapshot.feed,
          transcripts: serializeTranscriptTexts(snapshot.transcripts),
          pieces: Object.fromEntries(snapshot.pieces),
          covers: Object.fromEntries(snapshot.covers),
          lookups: serializeLookups(snapshot.lookups),
        })
      ),
  };
}

function parseSnapshot(named: string, value: unknown): FeedSnapshot {
  if (
    typeof value !== "object" ||
    value === null ||
    !("feed" in value) ||
    typeof value.feed !== "string" ||
    !("transcripts" in value) ||
    !("pieces" in value) ||
    !("covers" in value) ||
    !("lookups" in value)
  ) {
    throw new Error(
      `${named} must hold the feed's text, its Transcripts, its AI-written pieces, their books' covers and the apps' lookups`
    );
  }
  return {
    feed: value.feed,
    transcripts: parseTranscriptTexts(value.transcripts),
    pieces: parseSavedPieces(value.pieces),
    covers: parseCovers(value.covers),
    lookups: parseLookups(value.lookups),
  };
}
