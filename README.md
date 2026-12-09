# 8x Skills

Portable agent skills for **building**, **publishing**, and **remixing** games on
[Paean Apps Square](https://clide.app) (`*.clide.app` / `8x.gg`) — usable from **Zero CLI**,
**Claude Code**, **Codex**, **Gemini CLI**, **Cursor**, **Antigravity**, and **DeepSeek Harness**
(or any agent that can read a `SKILL.md` and run a Node script).

Write skill descriptions, instructions, rubrics and reference guides in English. Preserve exact localized UI labels, test inputs and dialogue samples when their wording matters.

For Xiaohongshu creators, the dedicated **[Red Skill edition](redskill/README.md)** combines
an English-language creation guide with the existing conversion, recording, SDK, publishing and remix
workflows in one installable package. It produces an offline mini-tool by default and adds an
8x platform version when requested. Build it with `node scripts/build-redskill.mjs`; upload the
generated skill ZIP to **Red Skill**, and generated *work* ZIPs to **Mini-tools**.

| Skill | What it does |
|-------|--------------|
| **paean-skills-update** | Update this repository and reinstall Paean skills for Zero CLI, Claude Code, Codex, Gemini CLI, Cursor, Antigravity, or DeepSeek Harness. |
| **[paean-cloud-computer](claude-code/paean-cloud-computer/SKILL.md)** | Give your Personal Agent a creative cloud computer: manage personal environments, delegate durable cloud tasks, retrieve private results, and open Harness for human observation. Portable CLI and remote MCP guide included. |
| **[paean-zero-setup](claude-code/paean-zero-setup/SKILL.md)** | Manage Paean accounts with Paean CLI, query credits and quotas, renew sessions, and configure the optional Zero coding host or 8x.gg MCP client. |
| **paean-game-create** | Create or substantially upgrade a commercially polished, mobile-first Paean web game. Defines the production standard for art, gameplay, attract-mode previews, responsive UI, pure-JS architecture, compact assets, and Playwright release validation. |
| **[paean-pixel-game-create](claude-code/paean-pixel-game-create/SKILL.md)** | Create a pixel-art game or refine its sprites. Use frame animation for poses and optional pure-Canvas sprite stacking for rotating props. Full games use the shared Paean production and validation workflow. |
| **[paean-3d-create](claude-code/paean-3d-create/SKILL.md)** | Create editable 3D objects, scenes and game assets with pinned 3DCodeVerse build, geometry-check and render instruments. Loads only the selected language; optional Python, Node/Chrome or Blender setup stays outside the host application. |
| **paean-tts** | Generate game dialogue, spoken tutorials, pronunciation samples, and demo-video narration through Paean TTS using the creator's login. Includes a local CLI, resumable WAV output, and optional pitch-preserving speed adjustment. |
| **paean-sdk** | Design and integrate cloud save, ranking, paid access/IAP, rewarded ads/IAA, multiplayer rooms, AI including runtime TTS/read-aloud, shared data, and sharing. One entry routes to focused capability design guides; includes an integration module and offline mock host. |
| **paean-publish** | Deploy a static frontend (top-level `index.html`) to `*.clide.app` either as hosting-only (`--hosting-only`, no Apps Square row) or as a public Square listing. Supports custom handles, secret scanning, `--wish <hashKey>` fulfillment linking, and Worker/D1/R2 compatibility checks. Also guides tips (including self-tips), Express Boost, and creator content Boost for existing Square works. |
| **[paean-edit](claude-code/paean-edit/SKILL.md)** | Pull the files of a Square work you own into a local project, make changes, and publish the next version to the same listing and play URL. |
| **[paean-wishes](claude-code/paean-wishes/SKILL.md)** | Pull, search, and fulfill the live online Wish List (`许愿单`) via CLI (`wishes.mjs pull --unfulfilled`) or MCP (`search_wishes` / `get_wish`), `prepare` a local project (`WISH.md` + `clide.json.wish`), or post a new wish (10 credits, no agent job started). |
| **paean-convert-to-ad** | Convert a finished work into an HTML5 playable-ad bundle (Google Ads `MEDIA_BUNDLE`): find the seam that opens straight into core play, tune a showcase run, auto-play then hand over control, exit to the store, and self-check that the bundle is fully offline. |
| **paean-convert-to-rednote** | Convert a finished work into a RedNote (Xiaohongshu) mini-tool: a fully offline zip on a Chrome 61 baseline. Ships the build pipeline, compatibility and artifact audits, plus a release standard for source credit in automatic demos and entry UI, optional virtual landscape with mapped controls, 14-character listing copy, a game-specific icon and a 30-second HD video from the final ZIP. Requires `esbuild`. |
| **[paean-convert-to-weapp](claude-code/paean-convert-to-weapp/SKILL.md)** | Port to native WeChat Mini Games through compatibility layers while preserving original gameplay, renderer, DOM/CSS UI and assets. Includes middleware evaluation, source-integrity checks, native runtime probes and two real source case studies. Full-game and device compatibility require verification; the helpers are not a universal HTML converter. |
| **paean-record-demo** | Record a 20–30 s arcade attract demo reel from a finished work: drives the game into a real session through its own seam, draws an optional title card, timed captions and a CTA end card over it, and exports MP4/WebM/GIF plus a poster frame. Playwright required; ffmpeg optional. |
| **[paean-remix-demo](claude-code/paean-remix-demo/SKILL.md)** | Create a replayable promotional work downstream of a Square game. Direct the real gameplay, camera and captions in code for a mechanic spotlight, a new viewpoint or a specific release. Optionally export the same cut with paean-record-demo. |
| **[paean-work-score](claude-code/paean-work-score/SKILL.md)** | Score a specific version from −10.0 to +10.0 across ten evidence-backed dimensions. Use for games, 3D assets, tools and promotional remixes. |
| **paean-sessions** | Privately back up real JSONL creation records with the project’s committed Git history and link them to the current owned app release; standalone submission and recovery, without platform sharing or training consent. |
| **paean-remix** | Remix one or more published games into a new one. Clones the primary source (full assets) into the user's workspace, reads secondary sources through the 8x.gg MCP server, and scaffolds a project with a multi-parent remix graph (e.g. *h1 gameplay + h2 art + h3 theme*) so every upstream creator is credited exactly once. |

For a player-directed cut, try `/paean-remix-demo <Square link> Show the new block from the defender’s perspective, then demonstrate the counterattack`.
The child carries the shot code and can itself be remixed. Use `/paean-record-demo` to export a video of the same performance.

For capability design, say `paean iap`, `paean iaa`, `paean net`, `paean rank`, or `paean ai`,
or combine them (for example, “use paean rank with an optional paean iaa revive”). These are
natural-language intents routed by [paean-sdk](claude-code/paean-sdk/SKILL.md), not CLI commands
or separately installed skills. Create and Remix select the same guides during their production
brief. Shared SDK contracts remain in one place; detailed design and acceptance live in
`paean-sdk/reference/design-*.md` and are loaded only when relevant.

The publish/remix skills ship as self-contained Node scripts — no npm install, no external
dependencies beyond the Node runtime. Archives are packed and unpacked in-process, so the
scripts run the same on macOS, Linux and Windows. The **paean-game-create** skill
ships a game-production standard plus a static/Playwright validator. The **paean-sdk** skill ships
browser reference files (no server, no build) you copy into your app. **paean-record-demo** needs
Playwright for the capture and uses `ffmpeg` when it is on PATH; **paean-convert-to-rednote** needs
`esbuild`. **paean-tts** needs Node.js 20+ and a Paean login; FFmpeg is only needed
for local speed changes or video mixing.

Every original work and remix should adapt to both portrait and landscape instead of requiring
players to rotate their device. Recompose the playfield and UI for the available screen, preserve
state when orientation changes, and verify actual play in both orientations before release.
Keep UI concise and compact so the playfield stays clear, with readable text and comfortable touch
targets on small screens and layouts that adapt across resolutions. Default to bright, approachable
casual colors and tactile surfaces unless the theme or explicit art direction calls for another style.

```
8x-skills/
├── claude-code/                    # canonical skill content
│   ├── paean-skills-update/
│   ├── paean-zero-setup/
│   ├── paean-cloud-computer/
│   ├── paean-game-create/
│   ├── paean-pixel-game-create/
│   ├── paean-3d-create/
│   ├── paean-tts/
│   ├── paean-sdk/
│   ├── paean-publish/
│   ├── paean-edit/
│   ├── paean-wishes/
│   ├── paean-sessions/
│   ├── paean-work-score/
│   ├── paean-remix/
│   ├── paean-remix-demo/
│   ├── paean-record-demo/
│   ├── paean-convert-to-ad/
│   ├── paean-convert-to-rednote/
│   └── paean-convert-to-weapp/
├── codex/                          # same skills + Codex guidance
├── zero/                           # same skills + Zero CLI guidance
├── gemini/                         # same skills + Gemini CLI guidance
└── cursor/                         # same skills + Cursor guidance
```

All five source variants ship the **same** scripts, reference files and assets; only the `SKILL.md`
packaging differs. Each skill directory contains its entrypoint and any bundled `scripts/`,
`reference/`, `references/`, or `assets/` resources. Every variant includes `name` and `description`
YAML frontmatter for discovery. Gemini and Cursor have native discovery/invocation notes;
Antigravity and DeepSeek Harness install the portable `claude-code/` source.

`claude-code/` is canonical: edit there, then run `node scripts/sync-variants.mjs` to regenerate
`codex/`, `zero/`, `gemini/`, and `cursor/` (`--check` fails when they drift).
Tests: `node --test tests/*.test.mjs`.

Square apps ship three assets at the top level: `favicon.svg`, an 800×400 `banner.jpg` and a
512×512 `icon.jpg`. Paid apps (Steam-style: watch the demo free, buy once to play) are declared
with `paean-publish --price <credits>` and gated in the app with `PaeanSDK.access.require()`;
see `paean-sdk` and its offline mock host `reference/paean-mock.js`.

Standard publishing now defaults to a **server-assigned random handle**, a **public Square listing**,
and **private JSONL creation-session backup and release linking**. Prepare the current work's real
record as `.clide/creation-session.jsonl` or pass `--session-jsonl <path>`; explicit `--no-session`,
`--hosting-only`, and custom-handle requests override the relevant defaults. See the
[publishing workflow](claude-code/paean-publish/references/creation-session.md).
Missing records or unavailable APIs are reported as pending, never as completed proof. The current
label is **Creation session linked**. The same data source feeds independent originality-certification
and traffic-support systems; their final decisions are separate from this API’s linkage status.

## Local Git history for every creation project

When Git is available, run `git rev-parse --show-toplevel` from the creation directory to find
its worktree. If it is outside a worktree, run `git init` in the project root. This applies to every kind of work,
including games, individual sprites and 3D assets, remixes, ports, audio and video. Keep the
repository with the editable sources so rebuilding an output directory preserves the history.

At the end of each creation or revision round that changes the work, run `git commit` once with
a message describing the change, even when several skills contributed to the same round.
Include the source, assets and settings needed to reproduce that version. Review the diff and
commit only this round's changes, leaving unrelated edits, credentials and private session logs
out. If Git is unavailable, continue creating. These checkpoints require no remote or push.

Exclude every `.git` directory and worktree `.git` file at any depth from published files and
delivery archives. Apply the exclusion in the packager or deployment ignore rules and check the
final file list. Private JSONL submissions attach the committed project history using a native Git bundle
when the selected project has commits. The public release excludes the Git directory and history files.
For version review, try `/paean-work-score Score this revision across all ten dimensions and list the supporting evidence and unverified items`.

## Requirements

- **Node.js 18+** for the bundled publish/remix helpers, **20+** for TTS, and **20.12+** for Paean CLI.
- A Paean login for authenticated operations.

The publish/remix/TTS API helpers use only the Node standard library; macOS, Linux and Windows
are supported. The optional capture, conversion, and audio-processing dependencies are listed above.
The `zip` / `unzip` commands are no longer needed — publish/remix archives are built and read
in-process by their bundled `scripts/zip.mjs`.

## Credentials

Use **Paean CLI 0.2.0 or later** on macOS, Linux or Windows. Start with an existing
Paean, Zero or Harness session if one appears in `paean list`.

```sh
npm install -g "@paean-ai/paean-cli@>=0.2.0"
paean list
```

Use `paean name <id> work` to name a discovered session, or `paean login work` to add a
new browser login. `paean use work` selects it for compatible local tools and `paean status`
shows active file-based logins. For credits, rolling usage windows and subscriptions,
run `paean overview --account work`. `paean refresh --due` renews near-expiry sessions.
See [account setup](claude-code/paean-zero-setup/SKILL.md) for individual queries and scheduled renewal.

For CI, inject `PAEAN_AUTH_TOKEN` through the job's secret environment. Publish/remix also
support `PAEAN_API_KEY` and read `PAEAN_CREDENTIALS_FILE`, `$ZERO_CONFIG_DIR/credentials.json`,
`~/.paean/credentials.json` or `~/.zero/credentials.json`. Process credentials take
precedence over file-based switching. On Windows, `~` is the user profile and the
PowerShell process variable is `$env:PAEAN_AUTH_TOKEN`. Keep JWTs out of chat and logs.
Publish/remix default to `https://api.paean.ai`. Override the endpoint with `PAEAN_API_BASE`.
The fallback settings `ZERO_API_BASE` and `ZERO_CLI_BASE_URL` apply only to Paean hosts.

The TTS helper accepts `PAEAN_AUTH_TOKEN`, then the legacy `PAEAN_TOKEN`, then
`~/.paean/credentials.json` (`paean_token` / `token`) or `~/.zero/credentials.json` (`token`).
An explicit credentials file takes precedence. An empty or expired explicit environment token
fails instead of silently changing identity. TTS uses the fixed official API origin; the API-base
overrides above apply to publish/remix, not to the speech helper.

## Install and update local skills

Run the bundled installer from the checkout (Node.js 18+, no dependencies or network):

```bash
node scripts/install-skills.mjs --target claude-code,codex,zero,gemini,cursor,antigravity,deepseek-harness --dry-run
node scripts/install-skills.mjs --target claude-code,codex,zero,gemini,cursor,antigravity,deepseek-harness
node scripts/install-skills.mjs --target claude-code,codex,zero,gemini,cursor,antigravity,deepseek-harness --check
```

Choose only the clients you want to install. The same commands work in PowerShell. Every skill
is installed directly as `<skills-root>/paean-*/SKILL.md`, with its scripts and references beside
it. The installer updates all repository skills, including TTS and the recorder. It backs up
changed existing files under the destination's parent `.8x-skills-backups/`, preserves unrelated
skills and extra local metadata, and refuses symlinks inside a skill destination. Review a backup
before restoring custom edits; `--check` compares repository-owned files, not extra local files.
Both `--check` and `--dry-run` write nothing; `--check` exits 1 when an update is needed.
Installation neither logs in nor copies account credentials or changes model/proxy settings.

### Client directories

Gemini and Cursor paths checked on **2026-10-15**; other clients on **2026-10-05**.
`~` is your user home on macOS, Linux, or Windows. Use `--dest` for one selected target to
override the default or install into a project. Do not install a second copy in an alias root
when the first is already discovered.

| Installer target | Global destination | Project destination / notes |
|---|---|---|
| `claude-code` | `~/.claude/skills/` | `.claude/skills/` |
| `codex` | `~/.agents/skills/` | `.agents/skills/`; existing clients using `$CODEX_HOME/skills/` / `~/.codex/skills/` can update in place with `--dest` |
| `zero` | `~/.zero/skills/` | `.zero/skills/` |
| `gemini` | `~/.gemini/skills/` | `.gemini/skills/`; `.agents/skills/` is also supported and takes precedence within a scope |
| `cursor` | `~/.cursor/skills/` | `.cursor/skills/`; also discovers `.agents/skills/` and compatible Claude/Codex roots; inspect existing copies first |
| `antigravity` | `~/.gemini/config/skills/` | `.agents/skills/`; desktop 2.0 and standalone IDE; IDE also supports legacy `~/.gemini/antigravity/skills/` |
| `antigravity-cli` | `~/.gemini/antigravity-cli/skills/` | `.agents/skills/`; select this separately if using the CLI |
| `deepseek-harness` | `$DSH_HOME/skills/`, otherwise `~/.dsh/skills/` | `.dsh/skills/`; also supports `.agents/skills/`, `$DSH_AGENTS_HOME/skills/` (default `~/.agents/skills/`), and configured custom roots |

Sources: [Codex local skills](https://learn.chatgpt.com/docs/build-skills#where-to-save-skills),
[Gemini CLI skills](https://geminicli.com/docs/cli/skills/),
[Cursor skills](https://cursor.com/docs/skills),
[Antigravity skills by surface](https://antigravity.google/docs/skills/#skills-by-surface), and
[DeepSeek Harness filesystem provider](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/skill/skill-filesystem/README.md).
Harness discovers direct skill directories, not arbitrarily nested copies of the repository.
A Harness fork may choose a different home; inspect its configured home and use `--dest`.

```bash
# Update an existing Codex installation without adding a duplicate in ~/.agents/skills
node scripts/install-skills.mjs --target codex --dest "$HOME/.codex/skills"
# Install only in a Gemini project
node scripts/install-skills.mjs --target gemini --dest /path/to/project/.gemini/skills
# Install only in a Cursor project
node scripts/install-skills.mjs --target cursor --dest /path/to/project/.cursor/skills
# Explicit custom Harness home (no global environment change)
node scripts/install-skills.mjs --target deepseek-harness --dest /path/to/harness-home/skills
```

Gemini: inspect `gemini skills list` or `/skills list`, and use `/skills reload` after an update.
Cursor: inspect Customize → Skills, or type `/paean-publish` in Agent chat; start a new session
if updated skills have not appeared.
Antigravity IDE: inspect the Customizations menu; for desktop, start a fresh chat if needed.
Harness: the filesystem provider watches skills; verify the skill is in its catalog and can load.
Codex detects changes automatically; restart if they do not appear. Copying files verifies an
installation, not a running client's catalog or permission grants. You can also reference any
`SKILL.md` directly from a prompt or a project instruction file.

### Gemini and Cursor quick start

Install both native variants, or select just the client you use:

```bash
node scripts/install-skills.mjs --target gemini,cursor --dry-run
node scripts/install-skills.mjs --target gemini,cursor
node scripts/install-skills.mjs --target gemini,cursor --check
```

The default destinations are `~/.gemini/skills/paean-*/` and `~/.cursor/skills/paean-*/`.
The installer updates older Gemini copies from the generic source in place and backs up changed
files. If a shared `.agents/skills/` copy is already active, update that verified destination
with `--dest` instead of adding an inactive duplicate. Gemini's alias takes precedence within
the same scope; Cursor can also discover existing Claude/Codex skill copies.

In Gemini, ask “Use paean-publish to preview this project's release” and check `/skills list`.
In Cursor, invoke `/paean-publish` and request a dry-run, or describe the task normally for
automatic skill selection. Keep all bundled resources beside `SKILL.md`; the repo's
`gemini/` and `cursor/` folders are distribution sources, not discovery roots on their own.
Skills load on demand; no extra `GEMINI.md` or `.cursorrules` is required.

Cursor's global skills stay local until explicitly synced for Cloud Agents. For remote work,
use project skills committed to that project's repository or your chosen Cursor sync setup.
Installing this repository's skills does not configure that sync or transfer credentials.

For 8x.gg discovery, the [Gemini/Cursor MCP guide](claude-code/paean-zero-setup/references/gemini-cursor-mcp.md)
includes JSON templates for Gemini `settings.json` and Cursor `mcp.json`, using each client's
own environment-variable syntax. MCP registration is separate from installing skills; preserve
existing settings and use your Paean login. Node and optional workflow dependencies must be
available in the environment where the agent actually runs.

## Speech during creation

Say “use Paean TTS for this game's tutorial”, “add Mandarin narration to the demo video”, or `paean tts`.
Create, Remix, Record Demo, and the Red Skill edition route fixed speech assets to
[paean-tts](claude-code/paean-tts/SKILL.md). Dynamic in-app read-aloud uses
[paean-sdk's AI guide](claude-code/paean-sdk/reference/design-ai.md#speech-with-paean-tts)
and the player's host session. No upstream DashScope key is required: the local helper authenticates
with the creator's **Paean JWT**, while Paean manages upstream credentials. This is authenticated
account access, not anonymous or unlimited service. **Never ship that JWT in frontend code,
build-time environment variables, browser storage, Git, logs, or a ZIP.** Runtime apps use the
player's SDK host session and must not request or store their JWT. Follow the TTS skill's security
requirements and inspect the final artifact for credentials before sharing or publishing.

```bash
# Public availability / voices; no synthesis
node <skill-dir>/scripts/paean_tts.mjs status
# Validate an authored UTF-8 script without credentials, network, or output writes
node <skill-dir>/scripts/paean_tts.mjs synthesize --text-file narration.txt --voice Cherry --out audio/narration --dry-run
# Generate when narration is part of the requested work; may consume platform usage
node <skill-dir>/scripts/paean_tts.mjs synthesize --text-file narration.txt --voice Cherry --out audio/narration
```

Save returned audio locally and reuse it; temporary audio URLs are not permanent assets.
RedNote offline mini-tools cannot call cloud TTS or directly bundle WAV/MP3 under their current
whitelist. Their separate demo videos can use generated narration. The skill documents status,
voices, segmentation, authentication, supported fields, and bounded recovery from errors.

## Usage

Published work titles, descriptions, discovery tags, and player-facing READMEs default to
**English** unless the user explicitly requests another language. Use specific, accurate keywords
for gameplay, play style, art style, theme, setting/background, and distinctive design features;
keep technical implementation language in separate developer documentation. This applies to new
works, remixes, and release updates. See the
[release-copy standard](claude-code/paean-publish/references/release-copy.md).

Before a Square publish, save the reviewed `title`, `summary`, `category`, and complete `tags` in
the project's `clide.json`, and check the dry-run's resolved metadata against its README.

From the project you want to publish:

```bash
# Prepare and locally review this work’s real creation record; keep it private
mkdir -p .clide
node <skill-dir>/scripts/sessions.mjs prepare --file /path/to/actual-session.jsonl --out .clide/creation-session.jsonl

# Preview, then publish publicly with a random first handle and private session linking
node <skill-dir>/scripts/publish.mjs --dry-run
node <skill-dir>/scripts/publish.mjs --yes

# Preview, then deploy to Clide hosting without an Apps Square listing
node <skill-dir>/scripts/publish.mjs --dry-run --hosting-only --dir dist
node <skill-dir>/scripts/publish.mjs --yes --hosting-only --dir dist
```

Square publish results return `url` and `shareUrl` as `https://www.8x.gg/apps/{hashKey}`.
Use this canonical link when sharing the work. `playUrl` preserves the runtime address;
`shellUrl` is an optional diagnostic address. Hosting-only projects retain their actual
Clide URL because they have no Square listing. Dry-runs do not produce a published link.

### Continue editing your own Square work

In agent chat, use `/paean-edit <Square link> Increase the menu text size`. The skill
checks ownership and pulls the work's files for local editing. You can also start with its
Square hash. The edit keeps the work's existing workspace and remix lineage.

When ready to publish, run the publisher from the checked-out project directory.
Set `PUBLISH_SKILL_DIR` to your `paean-publish` skill directory and `SQUARE_HASH` to the
original listing's Square hash.

```bash
node "$PUBLISH_SKILL_DIR/scripts/publish.mjs" --dry-run --update "$SQUARE_HASH"
node "$PUBLISH_SKILL_DIR/scripts/publish.mjs" --yes --update "$SQUARE_HASH"
```

### Submit a creation record independently

Use `paean-sessions` for “submit this work’s JSONL creation record for an originality review” or “attach a missing creation backup”.
It can upload a new private record or link an already ready asset without republishing:

```bash
node <paean-sessions-dir>/scripts/sessions.mjs submit --file /private/path/creation-session.jsonl --project . --app OWNED_APP_HASH
node <paean-sessions-dir>/scripts/sessions.mjs bind --asset ASSET_ID --app OWNED_APP_HASH
```

This supplies the common data source for independent originality-certification and traffic-support
systems. Report submission/linkage separately from their final decisions. The helper does not
opt into platform research sharing or model training.

### Tip and Boost an existing work

Use `paean-publish` for “tip this work 100 credits”, “tip my own work 100 credits”,
or “give this work a 500-credit instant Boost”, together with the actual work link.
These are example requests, not default spending amounts. You can also sign in and use
**Tip** or **Boost** on `https://www.8x.gg/apps/{hashKey}`; no republish is needed.

Self-tips are supported and still follow the platform/remix revenue split. The work-page
Boost is Express Boost, available for your own or another creator's listed work; creator
content Boost instead reserves a USD budget for feed delivery on your own listed work.
See the [Tip and Boost guide](claude-code/paean-publish/references/tip-boost.md) for page steps,
quotes, payment APIs, receipts, and duplicate-charge recovery. `publish.mjs` has no tip/boost
flags, and publishing does not automatically buy either operation.

Tip support and Boost can help a work attract players' attention; content Boost can increase
opportunities for display and traffic. Results depend on the work, audience response, and
platform distribution. Tips are not a fixed ranking multiplier, and Express Boost counters
are not evidence of organic reach.

### Pull and fulfill community Wishes

Creators can pull open wishes from the live backend queue (`paean-wishes`), scaffold a workspace
around the selected wish, build the work, and link it automatically at publish time:

```bash
# 1. Pull open unfulfilled community wishes (no login needed)
node <paean-wishes-dir>/scripts/wishes.mjs pull --unfulfilled --limit 20

# 2. Scaffold WISH.md + clide.json.wish in your new or existing project directory
node <paean-wishes-dir>/scripts/wishes.mjs prepare <wishHashKey> --dir my-wish-game

# 3. Publish as usual — clide.json.wish links the Square listing to the wish automatically
node <paean-publish-dir>/scripts/publish.mjs --yes
```

### Validate and remix games

Before publishing a newly created or remixed game, validate its self-contained project and browser
runtime (Playwright must be installed in the working environment):

```bash
node <paean-game-create-skill-dir>/scripts/validate-game.mjs <game-dir> \
  --screenshots <temporary-screenshot-dir>
```

To remix existing games into a new one:

```bash
# h1 is the primary: cloned server-side (full assets) into the user's workspace.
# h2/h3 are read through the 8x.gg MCP server (text sources, no workspace).
# Then build the new game and publish it — every parent is credited exactly once.
node <skill-dir>/scripts/remix.mjs --yes h1=gameplay h2=art h3=theme --dir my-remix
```

## The 8x.gg MCP server

`https://api.paean.ai/8x/mcp` is the discovery/study half of remixing and wish fulfillment: `find_app` /
`search_apps` resolve any 8x.gg or clide.app URL, title or description to an app;
`get_app` / `get_remix_lineage` / `get_app_growth` say whether it is worth remixing;
`list_app_files` / `read_app_file` let the agent read source without cloning anything; and
`search_wishes` / `get_wish` let creators pull and inspect live community wishes.
The scripts are the delivery half (full assets, local scaffold, publish). `paean-zero-setup`
documents host registration, including Gemini/Cursor templates that resolve a secret from
the client environment. The Paean Mac app registers the server automatically as `8xgg`.

Run any script with `--help` for full usage. See each skill's `SKILL.md` for the complete
workflow the agent should follow.

## The remix graph (`clide.json`)

`paean-remix` writes a `clide.json` manifest that records lineage in two compatible shapes at
once:

```jsonc
{
  "schemaVersion": 1,
  "title": "Neon Drift Racer",
  "summary": "Chase high scores in a fast-paced drift racer through a neon-noir cyberpunk city. Chain slides around rain-slick corners, choose branching shortcuts, and keep your combo alive beneath glowing skylines.",
  "category": "racing",
  "tags": ["drift-racing", "score-attack", "fast-paced", "neon-noir", "cyberpunk", "city-at-night", "branching-shortcuts", "drift-combos"],
  "license": "MIT",
  "remix": {
    "parent": "h1",                                  // tree form: primary upstream
    "parents": [                                     // graph form: the remix DAG
      { "hashKey": "h1", "role": "gameplay", "weight": 1 },
      { "hashKey": "h2", "role": "art",      "weight": 1 },
      { "hashKey": "h3", "role": "theme",    "weight": 1 }
    ]
  }
}
```

`remix.parent` keeps tree-only consumers (and the backend `remixOfHashKey` primary-parent
field) working, while `remix.parents[]` is the adjacency list of the multi-parent remix DAG —
each direct upstream with the aspect it contributed and a suggested revenue `weight`.
`paean-publish` forwards the direct parent hashKeys as `remixOfHashKeys`, so zero-api records
`SquareRemixEdge` rows for the full graph.

## Safety

- Both modes create a **publicly reachable site**. The scripts require explicit confirmation
  (or `--yes`); hosting-only never creates a workspace or Apps Square listing.
- Wrangler/Worker/D1/R2 projects are reported as runtime-incompatible and blocked before
  upload unless the user explicitly accepts a frontend-only deployment with
  `--allow-static-only`.
- Published games should include the standard paean.ai copyright comment in `index.html` and
  carry a project `LICENSE`; remixes should also record direct parents in `clide.json`.
- Games should ship a top-level `favicon.svg` and an 800x400 `banner.jpg`. The publish script
  warns when either is missing or the banner size is wrong, but does not block publishing.
- Credentials are read from the environment / a credentials file only — never hard-coded, and
  never written into the published output.
- A high-confidence secret scanner blocks publishing files that look like private keys or API
  tokens.
- Raw downloaded upstream sources (`.remix-sources/`) and the `clide.json` manifest are
  excluded from the published site by default.
- `paean-publish --delete` is mode-aware: Square projects are unlisted before their Clide files are
  removed, while hosting-only projects delete only their site. It can resolve a missing Square hash
  from the saved/explicit handle and refuses cleanup when the Square identity cannot be established
  safely.

## License

MIT — see [LICENSE](./LICENSE).
