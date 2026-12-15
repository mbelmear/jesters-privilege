import type { VoiceGuide } from "@/lib/content";
import { about } from "./about";
import { jesters } from "./jesters";
import { microcopy } from "./microcopy";
import { speakFreely } from "./speak-freely";

// How the Jesters sound, for the Episode writer: every prompt includes it
// (src/lib/episode-writer.ts). The rules put docs/spec.md's voice (Content) in
// words a writer can follow; the examples are the site's own final Copy, so
// rewording one there rewords it here.
export const voiceGuide = {
  rules: [
    "Say the plain thing first and make it funny second. A reader who misses the joke still learns what happened.",
    "Aim the joke at the Jesters first and at the church's habits second. Never aim it at God, the gospel, the Bible, or anyone's faith.",
    "Talk about the church as a member who loves her, not as a critic at the door.",
    "Sound like three friends who have had this argument before: dry, warm, quick, and in short everyday words.",
    "Let a joke land and move on. Don't explain it, and don't stack a second one on top.",
    "Court words such as motley, courtier, and king are seasoning. One is plenty, and none is fine.",
    "Skip the sales pitch: no exclamation marks, no promises to dive in, unpack, or explore, and no invitation to listen.",
    "Make nothing up. If the Episode doesn't say it, neither do you.",
  ],
  examples: [
    microcopy.comingSoon.text,
    about.independence.text,
    speakFreely.problems["message-too-long"].text,
    speakFreely.sent.text.text,
    ...jesters.map(({ summary }) => summary.text),
  ],
  draft: true,
} as const satisfies VoiceGuide;
