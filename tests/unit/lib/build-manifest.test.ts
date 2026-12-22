import { compareRecords, parseBuildManifest } from "@/lib/build-manifest";
import { EPISODE_1, EPISODE_2, record } from "../../build-records";

describe("parseBuildManifest", () => {
  it("reads the newest Episode, commit, version, and Transcripts a deploy was built with", () => {
    expect(
      parseBuildManifest({
        newestEpisodeGuid: "https://www.spreaker.com/episode/61234567",
        commit: "7c625bc",
        version: "1.1.0",
        episodeListenLinks: {
          "apple-podcasts": ["https://www.spreaker.com/episode/61234567"],
        },
        transcripts: ["https://www.spreaker.com/episode/61234567"],
        pieces: { "https://www.spreaker.com/episode/61234567": "a1" },
        cleanedTranscripts: {
          "https://www.spreaker.com/episode/61234567": "b2",
        },
      })
    ).toEqual({
      newestEpisodeGuid: "https://www.spreaker.com/episode/61234567",
      commit: "7c625bc",
      version: "1.1.0",
      episodeListenLinks: {
        "apple-podcasts": ["https://www.spreaker.com/episode/61234567"],
      },
      transcripts: ["https://www.spreaker.com/episode/61234567"],
      pieces: { "https://www.spreaker.com/episode/61234567": "a1" },
      cleanedTranscripts: {
        "https://www.spreaker.com/episode/61234567": "b2",
      },
    });
  });

  it("accepts a deploy built before the first Episode, outside CI", () => {
    expect(
      parseBuildManifest({
        newestEpisodeGuid: null,
        commit: null,
        version: "1.1.0",
        episodeListenLinks: {},
        transcripts: [],
        pieces: {},
        cleanedTranscripts: {},
      })
    ).toEqual({
      newestEpisodeGuid: null,
      commit: null,
      version: "1.1.0",
      episodeListenLinks: {},
      transcripts: [],
      pieces: {},
      cleanedTranscripts: {},
    });
  });

  it("rejects something that isn't a manifest, such as an HTML error page", () => {
    expect(() => parseBuildManifest("<!doctype html>")).toThrow(
      "Build manifest must be an object"
    );
  });

  it("names the field that is missing", () => {
    const links = { version: "1.1.0", episodeListenLinks: {}, transcripts: [] };
    expect(() => parseBuildManifest({ commit: "7c625bc", ...links })).toThrow(
      "Build manifest is missing newestEpisodeGuid"
    );
    expect(() =>
      parseBuildManifest({ newestEpisodeGuid: null, ...links })
    ).toThrow("Build manifest is missing commit");
    // A live site built before 1.1.0 (#338) has none.
    expect(() =>
      parseBuildManifest({
        newestEpisodeGuid: null,
        commit: null,
        episodeListenLinks: {},
        transcripts: [],
      })
    ).toThrow("Build manifest is missing version");
    expect(() =>
      parseBuildManifest({
        newestEpisodeGuid: null,
        commit: null,
        version: "1.1.0",
        transcripts: [],
      })
    ).toThrow("Build manifest is missing episodeListenLinks");
    expect(() =>
      parseBuildManifest({
        newestEpisodeGuid: null,
        commit: null,
        version: "1.1.0",
        episodeListenLinks: {},
      })
    ).toThrow("Build manifest is missing transcripts");
    // A live site built before the pieces were recorded (#367) has neither.
    const older = { newestEpisodeGuid: null, commit: null, ...links };
    expect(() => parseBuildManifest(older)).toThrow(
      "Build manifest is missing pieces"
    );
    expect(() => parseBuildManifest({ ...older, pieces: {} })).toThrow(
      "Build manifest is missing cleanedTranscripts"
    );
  });

  it("names the field with the wrong type", () => {
    const valid = {
      newestEpisodeGuid: null,
      commit: null,
      version: "1.1.0",
      episodeListenLinks: {},
      transcripts: [],
      pieces: {},
      cleanedTranscripts: {},
    };
    expect(() =>
      parseBuildManifest({ ...valid, newestEpisodeGuid: 61234567 })
    ).toThrow("Build manifest newestEpisodeGuid must be a string or null");
    expect(() => parseBuildManifest({ ...valid, commit: false })).toThrow(
      "Build manifest commit must be a string or null"
    );
    // Always package.json's, so never null.
    expect(() => parseBuildManifest({ ...valid, version: null })).toThrow(
      "Build manifest version must be a string"
    );
    expect(() =>
      parseBuildManifest({ ...valid, episodeListenLinks: [] })
    ).toThrow(
      "Build manifest episodeListenLinks must map apps to lists of Episode GUIDs"
    );
    expect(() =>
      parseBuildManifest({
        ...valid,
        episodeListenLinks: { "apple-podcasts": [76161078] },
      })
    ).toThrow(
      "Build manifest episodeListenLinks must map apps to lists of Episode GUIDs"
    );
    expect(() => parseBuildManifest({ ...valid, transcripts: {} })).toThrow(
      "Build manifest transcripts must be a list of Episode GUIDs"
    );
    expect(() =>
      parseBuildManifest({ ...valid, transcripts: [76161078] })
    ).toThrow("Build manifest transcripts must be a list of Episode GUIDs");
    for (const field of ["pieces", "cleanedTranscripts"]) {
      for (const wrong of [null, [], { "ep-1": 76161078 }]) {
        expect(() => parseBuildManifest({ ...valid, [field]: wrong })).toThrow(
          `Build manifest ${field} must map Episode GUIDs to digests`
        );
      }
    }
  });

  it("names an app it doesn't know", () => {
    expect(() =>
      parseBuildManifest({
        newestEpisodeGuid: null,
        commit: null,
        version: "1.1.0",
        episodeListenLinks: { rss: [] },
        transcripts: [],
        pieces: {},
        cleanedTranscripts: {},
      })
    ).toThrow(
      'Build manifest episodeListenLinks has "rss", which isn\'t an app with Episode Listen links'
    );
  });
});

describe("compareRecords", () => {
  it("leaves the site alone when its newest Episode is the feed's", () => {
    expect(compareRecords(record(EPISODE_1), record(EPISODE_1))).toEqual({
      rebuild: false,
      reason: `The live site already has the newest Episode (${EPISODE_1}) and every Episode Listen link, Transcript and AI-written piece`,
    });
  });

  it("rebuilds when the feed has a newer Episode than the live site", () => {
    expect(compareRecords(record(EPISODE_1), record(EPISODE_2))).toEqual({
      rebuild: true,
      cause: "new-episode",
      reason: `The feed's newest Episode (${EPISODE_2}) isn't on the live site, which has ${EPISODE_1}`,
    });
  });

  it("rebuilds when an Episode has gained an Episode Listen link since the deploy", () => {
    const live = record(EPISODE_2, {
      episodeListenLinks: { "apple-podcasts": [EPISODE_1] },
    });
    const fresh = record(EPISODE_2, {
      episodeListenLinks: { "apple-podcasts": [EPISODE_2, EPISODE_1] },
    });
    expect(compareRecords(live, fresh)).toEqual({
      rebuild: true,
      cause: "listen-links",
      reason: `Episodes have gained Episode Listen links since the live site was built: ${EPISODE_2} in Apple Podcasts`,
    });
  });

  it("leaves the site alone when an Episode has lost a link, as when a lookup failed", () => {
    const live = record(EPISODE_2, {
      episodeListenLinks: { "apple-podcasts": [EPISODE_2, EPISODE_1] },
    });
    expect(compareRecords(live, record(EPISODE_2)).rebuild).toBe(false);
  });

  it("rebuilds when an Episode has gained a Transcript since the deploy", () => {
    const live = record(EPISODE_2, { transcripts: [EPISODE_1] });
    const fresh = record(EPISODE_2, { transcripts: [EPISODE_2, EPISODE_1] });
    expect(compareRecords(live, fresh)).toEqual({
      rebuild: true,
      cause: "transcripts",
      reason: `Episodes have gained Transcripts since the live site was built: ${EPISODE_2}`,
    });
  });

  it("leaves the site alone when an Episode has lost its Transcript, as when a download failed", () => {
    const live = record(EPISODE_2, { transcripts: [EPISODE_2, EPISODE_1] });
    const fresh = record(EPISODE_2, { transcripts: [EPISODE_1] });
    expect(compareRecords(live, fresh).rebuild).toBe(false);
  });

  it.each(["pieces", "cleanedTranscripts"] as const)(
    "rebuilds when an Episode's %s have changed or arrived since the deploy",
    (which) => {
      const live = record(EPISODE_2, { [which]: { [EPISODE_1]: "a1" } });
      const fresh = record(EPISODE_2, {
        [which]: { [EPISODE_2]: "c3", [EPISODE_1]: "b2" },
      });
      expect(compareRecords(live, fresh)).toEqual({
        rebuild: true,
        cause: "pieces",
        reason: `Episodes' AI-written pieces have changed since the live site was built: ${EPISODE_2}, ${EPISODE_1}`,
      });
    }
  );

  it("names an Episode once when both its files have changed", () => {
    const fresh = record(EPISODE_2, {
      pieces: { [EPISODE_1]: "b2" },
      cleanedTranscripts: { [EPISODE_1]: "c3" },
    });
    expect(compareRecords(record(EPISODE_2), fresh).reason).toMatch(
      new RegExp(`built: ${EPISODE_1}$`)
    );
  });

  it("leaves the site alone when an Episode's pieces are unchanged, or couldn't be read", () => {
    const live = record(EPISODE_2, {
      pieces: { [EPISODE_2]: "a1", [EPISODE_1]: "b2" },
      cleanedTranscripts: { [EPISODE_1]: "c3" },
    });
    const fresh = record(EPISODE_2, { pieces: { [EPISODE_2]: "a1" } });
    expect(compareRecords(live, live).rebuild).toBe(false);
    expect(compareRecords(live, fresh).rebuild).toBe(false);
  });
});
