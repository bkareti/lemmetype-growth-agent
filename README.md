# LemmeType Growth Agent

Makes the day's promotional content for LemmeType, waits for Babu's approval, and (from
Phase 3 on) posts approved items to Instagram and YouTube Shorts. It runs on Babu's Mac
when he runs it. There is no server, and it costs nothing to run: the copy is written by the
Claude Code CLI signed in with your Claude Pro plan.

**Status: Instagram connected (@lemmetype_global); YouTube built, waiting on setup.** Nothing is
scheduled: you run `npm run daily` when you want, and approving an item posts it immediately. With
`PUBLISH_MODE=dry-run` (the default) nothing is ever posted.

## Setup (Mac)

```bash
cd "~/Documents/VS Code Projects/lemmetype-growth-agent"
npm install                              # Node 22 or later
npm install -g @anthropic-ai/claude-code # if `claude` isn't installed yet
claude                                   # once: log in with your Claude account, then /exit
cp .env.example .env
```

The first render downloads Remotion's headless Chrome (about 100 MB, once).

## Your daily routine

```bash
npm run daily          # writes + renders today's package, opens the approval page
                       # then per item: Edit caption / Reject, or "Approve & post", which posts it
                       # right away to the platforms in LIVE_PLATFORMS (only when PUBLISH_MODE=live)
```

Anything not approved by 23:59 IST expires and can never be published. `npm run daily`
also expires yesterday's leftovers.

## Commands

| Command | What it does |
| --- | --- |
| `npm run daily` | Today's (IST) package + opens `http://127.0.0.1:4321`. Flags: `--date`, `--provider`, `--no-render`, `--no-dashboard` |
| `npm run dashboard` | Opens the approval page only |
| `npm run publish` | Posts approved items that haven't gone out yet (a retry from the terminal; asks for `yes`). `--date` picks a day |
| `npm run expire` | Marks unapproved items from finished days as expired |
| `npm run ig:check` | Read-only Instagram check: token, account, posts left today, token age. `--media` also tests the media link without posting |
| `npm run ig:refresh-token` | Prints a fresh 60-day Instagram token for you to paste into `.env` |
| `npm run yt:auth` | One-time Google sign-in; prints the YouTube refresh token for `.env` |
| `npm run yt:check` | Read-only: which channel uploads will go to |
| `npm run dry-run -- --date 2026-12-05 --days 3 --provider fixture` | Builds packages from recorded copy (no Claude call) |
| `npm test` / `npm run typecheck` | Tests / TypeScript check |
| `npm run remotion:studio` | Poster and reel templates in Remotion Studio |

## Who writes the copy (`COPY_PROVIDER` in `.env`)

| Value | Uses | Cost |
| --- | --- | --- |
| `claude-code` (default) | `claude -p` signed in with your Claude plan. Tools off, MCP off, output forced to the package schema | Counts toward your Pro usage limits; no extra bill |
| `anthropic` | Claude API with `ANTHROPIC_API_KEY` (for a server later) | About $0.10–0.20 a day on Opus 5.5 |
| `fixture` | Recorded copy in `fixtures/llm/` | Free, for tests |

`claude-code` never sees your API key: the agent removes `ANTHROPIC_API_KEY` before starting it.

## Approval rules (enforced in code, covered by `test/approval-gate.test.ts`)

- Each day has 3 items: poster/carousel (Instagram), reel (Instagram + YouTube), article (website, copied by hand).
- `src/publish/publish.ts` is the only path to a publisher. Right before sending it checks that
  the item's **current revision** has an `approve` decision in the database and that the day has not ended.
- Editing a caption creates a new revision and puts the item back to pending.
- Publishing is idempotent: an item goes to each platform once; every post is logged with its approval id.
- The approval page listens on 127.0.0.1 only and every button needs a per-run form token.
- Live Instagram: the media link serves only the approved files, under a random path, and only
  while posting. The token goes in request bodies or headers, never in URLs or logs.

## Where things are kept

- `data/agent.db` (SQLite): packages, items, every decision, posts, idea history, job runs.
- `outbox/<date>/`: `poster-N.jpg`, `reel.mp4`, `caption.txt`, `youtube.txt`, `article.md`, `package.json`.

## How claims are kept honest

- `knowledge/product_facts.md` is the only source of product statements. Each fact has an id (`F01`…).
- Claude must list every product statement in `claims` with the fact ids behind it; the approval page shows them.
- `src/copy/validate.ts` rejects a package if any claim cites an unknown fact, any text cites an
  undeclared claim, or any text contains user counts, ratings, awards, percentages, prices,
  competitor names, languages or platforms not in the facts, or says Android is available.
  The errors go back to Claude for up to 3 attempts.

## Music for reels

Put licensed tracks in `assets/music/` and list them in `assets/music/tracks.json` (see the
README there). Reels get one track at low volume with fade in/out; attribution goes into the
caption when the license asks for it. With no tracks, reels are silent.

## Story videos with AI characters

Every `npm run daily` also writes a short story for AI-generated characters (a junior and senior at work, a student, a day-in-the-life, or a clearly-labelled skit), picked at random from `src/story/situations.ts`, never the same two days running.

1. Open `outbox/<date>/story/prompts.md`. It has one prompt per 8-second clip. Each prompt repeats the same characters and setting, every line finishes inside its clip, and each clip starts where the last one ended.
2. Make the clips in the Gemini app, in order. From clip 2 on, attach the last frame of the previous clip as the starting image.
3. Save them as `outbox/<date>/story/clips/clip-1.mp4`, `clip-2.mp4`, ...
4. Run `npm run story`. It joins them with short dissolves, burned-in captions, a hook and an end card, and adds the video to the approval page.
5. Approve it to post. Instagram gets the "AI info" label and YouTube the altered/synthetic disclosure, as both platforms require for realistic AI people.

`npm run story -- --write` writes a new script for today. `STORY=off` in `.env` skips it.

## The mascot's voice

The mic mascot says the hook's shout and the demo line in the reel while the app types it, then the clean text lands. The voice is made free on your Mac with the built-in `say` voices: no API, no cost. Files go to `public/vo/` (not committed).

- It picks an Indian voice when one is installed: en_IN (e.g. Rishi) for English, and hi_IN / te_IN / kn_IN for lines written in Hindi, Telugu or Kannada.
- Add voices in System Settings → Accessibility → Read & Speak (older macOS: Spoken Content) → System voice → Manage Voices. Check with `say -v '?' | grep _IN`.
- Choose a voice: `VO_VOICE_EN=Rishi` (also `VO_VOICE_HI`, `VO_VOICE_TE`, `VO_VOICE_KN`). Speed: `VO_RATE=185`. Turn it off: `VOICEOVER=off`.
- With a screen recording, the recording is the demo and only the shout is voiced.

## Adding screen recordings

See [docs/screen-recordings.md](docs/screen-recordings.md) for the shot list. Recordings go in
`public/screens/`; `npm run samples` uses them inside the animated phone and falls back to the
drawn demo when one is missing.

## Folder map

```
knowledge/        product_facts.md, faq.md, brand.json   (you own these)
src/pillars.ts    7 content pillars and the idea bank
src/ideas.ts      pillar rotation + 14-day no-repeat
src/copy/         prompt, providers (claude-code, anthropic, fixture), validator
src/remotion/     Poster and Reel templates
src/render/       renders templates to JPEG / MP4
src/music/        licensed background tracks for reels
src/daily.ts      builds one day's package and queues it for approval
src/db/           SQLite schema
src/approval/     items, decisions, approval of record, expiry
src/dashboard/    the local approval page
src/publish/      the approval-gated publish step and the dry-run publisher
src/instagram/    Instagram API client and publisher (image, carousel, reel)
src/youtube/      Google sign-in, YouTube upload client and Shorts publisher
src/media/        temporary media link for Instagram (local server + cloudflared quick tunnel)
docs/             instagram-setup.md, youtube-setup.md
src/cli/          daily, dashboard, publish, expire, dry-run
fixtures/llm/     recorded copy used for offline dry runs and tests
```
