---
name: paean-remix
description: Remix one or more published Paean Apps Square games into a new game. Download source projects by hash and scaffold a multi-parent remix graph. Use for remixing, forking, combining or studying published clide.app games with the 8x.gg MCP tools find_app and read_app_file.
---

# Paean Remix (Cursor)

Download the source of one or more published `*.clide.app` games (by hash) and use them as
the basis for a new game, recording the full remix lineage so upstream creators are credited.

> **Using this skill in Cursor.** Install this directory under `~/.cursor/skills/`
> or the project's `.cursor/skills/`. Cursor also discovers `.agents/skills/` and
> compatible Claude/Codex roots; avoid duplicate installations of the same skill.
> Find it in Customize → Skills, or type `/paean-remix` in Agent chat.
> Keep scripts and references beside this file and resolve their paths from this directory.
> Run commands in the project directory when the workflow requires project files.
> Local global skills are not automatically available to Cloud Agents; use project skills
> or the user's chosen Cursor sync setup for remote work.

When the creator wants to continue their own published Square work, use `/paean-edit`
with the existing work's link or hash. It pulls the files for local editing and keeps
the next release on the original listing.

This skill bundles a self-contained Node script — `scripts/remix.mjs`. It needs Node 18+
(global `fetch`) and nothing else; source archives are unpacked in-process by
`scripts/zip.mjs`, so it runs the same on macOS, Linux and Windows.

When Git is available, reuse the worktree containing the new remix project or run `git init` in its
root. Make one local commit at the end of each round with changes, including only that round’s
source, assets and settings. Exclude all `.git` directories and worktree pointer files from
releases.

## Source references

For a player-directed trailer or version showcase, use [paean-remix-demo](../paean-remix-demo/SKILL.md).
It uses this skill's clone and lineage steps, then builds the autoplay performance in the child.

Each source must resolve to a published Square app `hashKey`. Accepted forms: a bare
hashKey, `https://8x.gg/<hashKey>` (also `8x.gg/pub/<hashKey>` and
`https://www.8x.gg/apps/<hashKey>`), `<hashKey>.8x.gg`, or `hashKey=role` to tag the aspect
you want from it (e.g. `h1=gameplay h2=art h3=theme`). A `*.clide.app` play URL contains the
deployed site handle, not necessarily the Square `hashKey`. If the user gives only a play URL,
a title or a description, resolve it with the MCP `find_app` / `search_apps` tools first (they
accept any 8x.gg / clide.app URL or a title); without the MCP server, ask for the hashKey from
the publish result or Square app detail before running the script.

## Paid sources

A source that is a paid app (`remixable: false`, `remixDisabledReason: "not_owned"`) must be
bought before it can be remixed — the purchase unlocks both the full app and remixing. The
script says where to buy (`https://www.8x.gg/apps/{hashKey}`). Remixes of a paid app are published as
paid apps: the script writes the inherited `access` (parent's price, `standalone: demo`) into
the new `clide.json`; the publisher may raise the price with `paean-publish --price`, but
`--free` is rejected by the server (`ACCESS_MODEL_INHERITED`). Tell the user this before
remixing a paid source.

## Credentials

Install `@paean-ai/paean-cli` with `npm install -g @paean-ai/paean-cli` if needed.
Use `paean login work` to sign in. `paean list` shows available accounts and
`paean status` shows which account each client is using. `paean use work` selects
the account that will own the remix. To inspect an account without switching, use
`paean overview --account work`. Run `paean refresh --due` to renew sessions nearing expiry.

The helper accepts `PAEAN_AUTH_TOKEN` or `PAEAN_API_KEY` for automation. Set
`PAEAN_CREDENTIALS_FILE` to pin a specific credential file. Otherwise the helper checks
`$ZERO_CONFIG_DIR/credentials.json`, `~/.paean/credentials.json`, then
`~/.zero/credentials.json`. Never paste tokens into chat.

## Two tools, one flow: the 8x.gg MCP server and this script

The `8xgg` MCP server (`https://api.paean.ai/8x/mcp`, configured in your agent as described in **paean-setup**) and `scripts/remix.mjs` are complementary. Use both, in this order:

| Step | Use | Creator credit |
|---|---|---|
| Find the app from a URL, title or description | MCP `find_app` / `search_apps` | none |
| Decide whether it is worth remixing (metrics, lineage, existing remixes) | MCP `get_app` / `get_remix_lineage` / `get_app_growth` | none |
| Study the source, choose what to borrow | MCP `list_app_files` / `read_app_file` | none now; the read is recorded so a later publish is attributed |
| Primary parent: full source incl. binary assets + local scaffold | `remix.mjs` (first source → `/remix` clone) | once — publish reuses the clone workspace |
| Secondary parents: borrow code / config / level data | `remix.mjs` (other sources → MCP text read) | once, at publish, via `clide.json` |
| Publish and declare every parent | **paean-publish** | — |

Rules:

- The **first** source passed to the script is the primary. Put the game whose loop,
  structure and assets the new game builds on first; only it is cloned server-side.
- Secondary sources arrive as **text only** (`read_app_file` decodes UTF-8; binaries and
  files over 256KB are listed in `.remix-sources/<hash>/REMIX-FETCH.json`, not downloaded).
  Recreate such assets. Only if the remix genuinely needs a secondary's binaries as-is,
  re-run with `--clone-all` — each secondary is then counted twice for its creator (once
  for the throwaway clone, once at publish), so say so to the user first.
- Never call MCP `remix_app` or `POST /remix` just to *look at* a game: it creates a
  workspace in the user's account and credits the creator for a remix that may never exist.
  Reading is what `read_app_file` is for. `remix_app` is for "give me a working copy in the
  cloud, I will edit it there" — not for this local flow.
- Without the MCP server, `remix.mjs` still works (it calls `/8x/mcp` itself with the same
  token). Only URL/title discovery is lost: ask the user for hashKeys.

## Run

Let `$SKILL_DIR` be the directory containing this SKILL.md. Run from the directory where you
want the new project created.

Before running anything, if the `8xgg` MCP server is available, study the candidates:
`get_app` / `get_remix_lineage` for each (what it is, how it performs, who already remixed
it), then `read_app_file` on the entrypoint to see what each game actually contributes. That
is how you pick the primary and assign roles honestly.

1. **Inspect the plan (no downloads, no writes):**
   ```bash
   node "$SKILL_DIR/scripts/remix.mjs" --dry-run <primary> [<source> ...]
   ```
   This resolves each hash to its Square app and prints title/category/author, the target
   directory, and per source `fetch` (`remix-clone` or `mcp-read`) and `credit` (when its
   creator is counted). The **first source is the primary** — the game whose loop, structure
   and assets the new game builds on.

2. **Confirm with the user.** The primary is cloned into the user's Paean workspace and its
   creator is credited now; every other source is credited once, at publish. Get explicit
   confirmation.

3. **Download + scaffold:**
   ```bash
   node "$SKILL_DIR/scripts/remix.mjs" --yes h1=gameplay h2=art h3=theme [--dir <target>] [--title "<Name>"]
   ```
   After it finishes, the target directory contains:
   - `.remix-sources/<h1>/` — the primary's full source (zip export, binary assets included).
   - `.remix-sources/<h2>/`, `<h3>/` — each secondary's **text** sources read through the MCP
     server, plus `REMIX-FETCH.json` listing anything not downloaded (binaries, files over
     256KB). Recreate such assets; `--clone-all` is the double-credit fallback described above.
   - `clide.json` — the project manifest with the remix graph (`remix.parent` for the
     primary upstream + `remix.parents[]` for every contributing source, each with its
     `role` and a revenue `weight`).
   - `.clide/publish.json` — the primary's clone workspace hashKey. **paean-publish reuses
     this workspace**, which is what keeps the primary from being counted a second time.
     Do not delete it, and publish from this directory.
   - `LICENSE` and `.clideignore` (which excludes `.remix-sources/` and `.clide/` from
     publishing).

4. **Build the new game with the `paean-game-create` production standard.** Read its `SKILL.md`
   and `references/production-standard.md`, then inspect the relevant files under each
   `.remix-sources/<hash>/` and compose a genuinely new game at the target directory's top
   level, honoring the aspect the user assigned to each source (the classic recipe is
   "h1 gameplay + h2 art/visual style +
   h3 theme/subject"). Do NOT ship the upstream sources verbatim — synthesize a new
   `index.html` (and assets) that combines the chosen aspects. Keep the remix standalone:
   no runtime imports from `.remix-sources/`, parent folders, or remote assets unless their
   license explicitly allows it and attribution is recorded. Keep `.remix-sources/` for
   reference only; it is not published. Include top-level `favicon.svg` and `banner.jpg`;
   `banner.jpg` should be exactly 800x400.
   Adapt the new work to both portrait and landscape using the production standard's responsive
   composition rules. Replace inherited orientation locks or blocking rotate prompts with adaptive
   camera, playfield, HUD, and control layouts that keep both orientations playable.
   Simplify inherited UI for small screens: retain essential status and play controls, move
   occasional actions into contextual panels, and remove oversized headers or redundant cards.
   Apply the production standard's bright, approachable casual palette and tactile surface
   treatment unless the remix's theme or explicit art brief calls for another direction; preserve
   legibility and comfortable touch targets as the UI reflows across resolutions.
   If the remix uses vector/skeletal art, resolve it into one coherent cartoon family and explicit
   head-to-body proportion system for the new game. Rebuild crude source rigs or linework as needed;
   do not inherit thick black contours, mixed anatomy, or rigid paper-doll animation.
   Keep English as the primary/fallback language and replace inherited hard-coded display strings
   with semantic locale keys. A future language must be addable through locale configuration and a
   new catalog without editing the remixed gameplay or scene logic.
   Follow the production standard's banner workflow: use image generation when available only with
   enough finished-game references to preserve the remix's actual identity; otherwise compose it
   from the UI-free attract scene or a dedicated in-game promotional camera capture.
   Reassess platform features for the new loop rather than copying a parent's integration blindly.
   Use `paean-sdk`'s capability router and selected IAP/IAA/Net/Rank/AI design guides. Record the
   benefit, entry point, state/recovery, and tests for the new work; reassess inherited product SKUs,
   score rules, room protocols, and AI prompts against its new identity and app namespace.
   Prefer the current `paean-sdk` when its documented storage, leaderboard, payment, advertising,
   multiplayer, or social capabilities suit the remix; never invent unavailable APIs, and preserve
   graceful local play for optional capabilities.
   If the remix needs new dialogue, spoken tutorials, or narration, use
   [paean-tts](../paean-tts/SKILL.md) to generate and save fixed speech in the new work's language
   and identity. For dynamic speech use the SDK AI guide. Preserve valid source credits; an
   inherited character voice is not permission or an API facility to clone that voice.

5. **Finalize `clide.json`.** Set a fitting `title`, `summary`, `category`, and `tags` for the
   new game and update its player-facing README. Use English unless the user explicitly requests
   another language, regardless of the parents' language. Follow
   [the release-copy standard](../paean-publish/references/release-copy.md): use accurate keywords
   and tags for the new gameplay, play style, art style, theme, setting, and design features; remove
   inherited claims that no longer apply and keep technical details out of descriptions and README.
   Set each `remix.parents[].role` to the aspect actually borrowed. Adjust
   `weight` if the user wants an uneven upstream split. If the remix keeps a parent gameplay
   loop, save keys, storage namespaces, and visible title/identity must be changed so it does
   not collide with or impersonate the parent.

6. **Validate** with `paean-game-create/scripts/validate-game.mjs`, including Playwright runtime
   checks and full-size visual review at its phone, tablet, and desktop viewports in both mobile
   orientations. Play in both orientations and rotate during attract mode, play, pause, and results
   to verify preserved state, reachable controls, and accurate touch mapping without forced rotation.
   Inspect active HUD, menus, pause, and results at 320x568 and 568x320 CSS pixels and through
   intermediate sizes; check concise UI, unobscured action, text contrast, and usable touch targets.
   Confirm every initial load automatically reaches the UI-free core-play highlight, and inspect
   the banner at full 800x400 size and listing-thumbnail size.

7. **Publish** with the **paean-publish** skill from the target directory. It reads
   `clide.json` for naming, metadata, and the remix lineage automatically, publishes into the
   workspace saved in `.clide/publish.json`, and on that first publish removes any clone-only
   files that are no longer in your project, so nothing upstream ships unintentionally.

## Remix graph (clide.json)

The manifest records lineage in two compatible shapes at once:

- `remix.parent` — a single upstream hashKey. This is sent as backend `remixOfHashKey`,
  populates the legacy source/root columns, and should be the parent with the strongest
  structural contribution (usually gameplay). Always the first parent.
- `remix.parents[]` — the full *graph* form: every direct upstream, each with the borrowed
  aspect (`role`) and a suggested revenue `weight`. This is the adjacency list of the remix
  DAG (this game → each parent). On publish these hashKeys are sent as backend
  `remixOfHashKeys`, which creates `SquareRemixEdge` rows for the full graph.

Keeping both in sync means tree-only consumers keep working while graph-aware consumers get
the complete multi-parent picture. Do not include transitive ancestors unless the new work
directly used them as sources.

## Copyright and attribution

- Keep or add the standard `index.html` copyright comment near `<head>`:
  `Copyright (c) 2026 paean.ai and the game's creator(s).`
- Keep a project `LICENSE`. Default to `MIT` only for original/local code. If upstream code or
  assets impose a stricter license, preserve that license and attribution.
- Ship top-level `favicon.svg` and an 800x400 `banner.jpg` for Square presentation.
- Add concise factual creator/source credits in the README when the remix materially keeps a
  parent loop, art direction, asset, or system. Keep required notices intact and technical lineage
  details in `clide.json.remix` or `DEVELOPING.md`; the listing summary remains player-facing.
- Never publish `.remix-sources/`; `.clideignore` excludes it.

## Flags

`--dir <dir>`, `--title <t>`, `--summary <t>`, `--category <c>`, `--license <spdx>`,
`--role <aspect>` (applies to the preceding source), `--clone-all` (clone every source with
`/remix` — full assets for all, but each secondary is credited twice), `--dry-run`, `--yes`.
Run with `--help`.

## Failure handling

- Missing credentials → run `paean login`, or configure `PAEAN_AUTH_TOKEN` in the local process.
- A source that is not found / not listed / not remixable → the script reports which hash
  failed before any download. Fix or drop that source and re-run.
- `MCP list_app_files HTTP 401` → check `paean status` and sign in again with `paean login`.
  If the script uses an environment credential, update that override.
  `HTTP 429` → the MCP server allows 120 requests per minute per user; wait and re-run.
- A secondary's `REMIX-FETCH.json` lists files you truly need as-is → recreate them, or re-run
  with `--clone-all` after telling the user that source will be credited twice.
- `Failed to extract source archive` → the download was truncated or the workspace export is
  not a plain zip; re-run, and report the message as-is if it repeats.

When reporting source works, use their returned `url` / `shareUrl` canonical 8x link.
Keep `playUrl` for runtime/source inspection. The local remix has no public link until it
is published; after publishing, return the new work's canonical URL from paean-publish.
