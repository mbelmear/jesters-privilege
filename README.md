# Transcripts

The site's own Episode Transcripts, one WebVTT file per Episode, named
after its feed GUID (encoded). The Transcribe workflow writes them
(.github/workflows/transcribe.yml on main, ADR 0003) and builds read
them. An Episode with a file here is never transcribed again, so a
hand fix to its file sticks. Beside it, .cleaned.vtt holds the
Transcript as AI cleaned it, which the site shows instead, and .json
the Episode's other AI-written pieces (ADR 0006). A hand fix to either
sticks too; delete one and the next run started by hand writes it
again. A piece marked "failed" in .json is tried again until its
"tries" reach 3.
