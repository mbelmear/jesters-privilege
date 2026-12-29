<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/brand/horizontal-tagline-dark.png">
    <img src="public/brand/horizontal-tagline.png" alt="Jester's Privilege: Theology in the Motley" width="420">
  </picture>
</p>

<p align="center">
  <b>A weekly theology-and-humour podcast from three Jesters who serve the King.</b><br>
  <a href="https://jestersprivilegepodcast.com">jestersprivilegepodcast.com</a>
</p>

<p align="center">
  <a href="https://github.com/mbelmear/jesters-privilege/actions/workflows/deploy.yml"><img src="https://github.com/mbelmear/jesters-privilege/actions/workflows/deploy.yml/badge.svg?branch=main" alt="Deploy"></a>
  <a href="https://github.com/mbelmear/jesters-privilege/actions/workflows/ci.yml"><img src="https://github.com/mbelmear/jesters-privilege/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI"></a>
  <a href="https://github.com/mbelmear/jesters-privilege/actions/workflows/nightly.yml"><img src="https://github.com/mbelmear/jesters-privilege/actions/workflows/nightly.yml/badge.svg" alt="Nightly"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/code-MIT-blue" alt="Code: MIT"></a>
</p>

# Jester's Privilege

The show's website: a fast, static, mobile-first site built with Next.js and served from a Cloudflare Worker. New Episodes arrive from the Spreaker feed on their own, so nobody touches the site when an Episode is published. What it does and why is in [`docs/spec.md`](docs/spec.md); the words it uses are in [`GLOSSARY.md`](GLOSSARY.md).

You’re welcome to run, fork, and reuse the [MIT-licensed code](LICENSE). The Jesters maintain the upstream project in-house.

<p align="center">
  <img src="docs/readme/episode-desktop.png" alt="Episode 1, Celebrity Pastors, on a desktop: its Recap with a note that AI wrote it, Play and Share buttons, links to the podcast apps, and the first Chapters" width="68%">
  &nbsp;
  <img src="docs/readme/gallery-phone.jpg" alt="The Fools' Gallery on a phone: its title, introduction, and a painting of a holy fool in a Russian winter crowd" width="22%">
</p>

## What's on the site

- **Home**: the jester story, the latest Episode, a glimpse of the Fools' Gallery, and the Jesters
- **Episodes**: every Episode, playable in place. Each gets a page with a Recap, Chapters to jump to, Show notes, cards for the books it links, and a Transcript with Margin notes for the Scripture, books and people mentioned. AI writes these from the Episode itself and cleans up the Transcript, and the page says so ([how](docs/episode-writer.md))
- **Fools' Gallery**: the history of court jesters and holy fools as a timeline, each Fool with a public-domain painting
- **About**: why the show is called "Jester's Privilege", and who the Jesters are
- **Speak Freely**: where listeners send Questions, Confessions, and Topic ideas
- A persistent player that keeps playing while you browse

## How it's built

How the platform fits together, from the feed to the live site, is in [`docs/architecture.md`](docs/architecture.md).

The site is built agent-first. The Jesters' brief became [`docs/spec.md`](docs/spec.md) in a grilling session, the spec became tickets on GitHub Issues, and coding agents build each ticket test-first in its own git worktree. Every pull request is reviewed against [`CODING_STANDARDS.md`](CODING_STANDARDS.md) and its ticket before it merges, and GitHub's merge button stays shut until a required `PR gate` status says the pull request's head has passed that review. Anything a visitor sees waits for a Jester's approval on a preview deploy. After a ticket ships, a retro turns what went wrong into a check, a script, or a coding standard, so the next ticket starts from a better place. The full rules are in [`AGENTS.md`](AGENTS.md) and [`docs/merging.md`](docs/merging.md).

Three test layers guard it: Jest with React Testing Library and jest-axe for logic and components, Playwright on Chromium and WebKit at phone and desktop sizes, and a Lighthouse CI budget for mobile performance.

## Getting started

Use Node 24, the version in `.nvmrc`: newer versions fail a unit test that passes in CI.

```bash
nvm use
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Commands

| Command                    | What it does                              |
| -------------------------- | ----------------------------------------- |
| `npm run dev`              | Start the dev server                      |
| `npm run build`            | Export the static site to `out/`          |
| `npm test`                 | Unit and component tests (Jest)           |
| `npm run test:e2e`         | Browser tests against `out/` (Playwright) |
| `npm run lighthouse`       | Mobile performance budget against `out/`  |
| `npm run typecheck`        | Type-check the project                    |
| `npm run format`           | Format everything with Prettier           |
| `npm run pr-status -- <n>` | Wait for PR `<n>`'s checks and previews   |

How each test layer works and how to run it locally: [`docs/testing.md`](docs/testing.md).

## Start here

| To follow                                           | Start with                                                                                                                                                                     |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| An Episode from the feed to its page                | [Feed-to-site walkthrough](docs/architecture.md#from-feed-to-live-site) · [snapshot script](scripts/snapshot.ts) · [Episode route](src/app/episodes/%5B...address%5D/page.tsx) |
| A Speak Freely Submission from the form to the show | [Form](src/components/submit-form.tsx) · [Worker entry point](src/worker/index.ts) · [validation and delivery](src/lib/submit.ts)                                              |
| A change from pull request to production            | [How changes ship](docs/architecture.md#how-changes-ship) · [CI workflow](.github/workflows/ci.yml) · [deploy workflow](.github/workflows/deploy.yml)                          |

## Documentation

| Document                                           | What it covers                                                                   |
| -------------------------------------------------- | -------------------------------------------------------------------------------- |
| [`docs/architecture.md`](docs/architecture.md)     | How the platform is built and how it works                                       |
| [`docs/spec.md`](docs/spec.md)                     | What the site does, page by page, and why                                        |
| [`docs/adr/`](docs/adr/)                           | Architecture decisions that are hard to reverse                                  |
| [`docs/deploy.md`](docs/deploy.md)                 | Deploys, the feed check, Transcripts, Submit, rolling back                       |
| [`docs/episode-writer.md`](docs/episode-writer.md) | The pieces AI writes for an Episode's page, their guards, and fixing one by hand |
| [`docs/testing.md`](docs/testing.md)               | Each test layer and CI                                                           |
| [`docs/merging.md`](docs/merging.md)               | Review, the PR gate, and merging a pull request                                  |
| [`CODING_STANDARDS.md`](CODING_STANDARDS.md)       | How code here is written                                                         |
| [`GLOSSARY.md`](GLOSSARY.md)                       | The project's vocabulary                                                         |
| [`AGENTS.md`](AGENTS.md)                           | The working rules coding agents follow                                           |
| [`CONTRIBUTING.md`](CONTRIBUTING.md)               | Why outside contributions aren't taken, and where to go instead                  |
| [`SECURITY.md`](SECURITY.md)                       | How to report a vulnerability privately                                          |

## Listening, questions, and feedback

To ask the Jesters a Question, send a Confession, or suggest a Topic idea, use [Speak Freely](https://jestersprivilegepodcast.com/speak-freely) on the site, not GitHub Issues. Issues here are the build's own tickets, and the repo doesn't take outside contributions ([`CONTRIBUTING.md`](CONTRIBUTING.md)). If a Transcript gets something wrong, Speak Freely is the place for that too. Report a security problem privately, as [`SECURITY.md`](SECURITY.md) describes.

## Contributors

[Claude Code](https://claude.com/claude-code) co-authored most of the commits here: the spec, drawn from the Jesters' brief in a grilling session; the tickets; the site and its three test layers; the deploy, feed check, and Transcribe workflows; the PR gate; the architecture guide; and the retros that keep changing how the site is built.

[OpenAI Codex](https://github.com/apps/chatgpt-codex-connector) contributed the repository assessment, release and deployment hardening, and this code tour.

## License

The code is under the [MIT License](LICENSE). The show's name, logos and artwork (`public/brand/`), the Jesters' photos (`public/jesters/`), the site's copy, and the Episodes themselves are © the Jesters, all rights reserved. The logos of apps and social networks (one is in `public/icons/`) are their owners' trademarks. The Fools' paintings (`public/paintings/`) are public domain, each with its source in `src/content/paintings.ts`. The Person cards' pictures in `public/people/` keep their own terms, some a Creative Commons licence, each with its maker, source and rights in `src/content/people.ts`. The fonts keep their own SIL Open Font License.
