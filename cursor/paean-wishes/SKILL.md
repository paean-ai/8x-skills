---
name: paean-wishes
description: Browse, search, post and fulfill live community wishes on Paean and 8x.gg. Use to find unfulfilled wishes, inspect a wish, prepare a local project for fulfillment or post a new wish for 10 credits.
---

# Paean Wishes (Cursor) — Pull, Post & Fulfill Community Wishes

Paean Wishes (`许愿单`) connects players and creators directly across **paean.ai** and **8x.gg**.
While the public Web Wish Board is accumulating early wishes (Web currently focuses on `Make a Wish`
and personal `My Wishes`), **creators pull the full live online Wish List directly through this skill
(`wishes.mjs pull`) or via the `8xgg` MCP server (`search_wishes` / `get_wish`)**.
Anyone signed in can post a wish for **10 credits** (without starting an automated agent job), and
**anyone**—including the wisher themselves—can build an app in Web Studio, Cloud Computer,
Paean Harness, or CLI and link it when publishing. A single wish can collect an unlimited number
of fulfilling apps; each Square app can link to at most one wish (`0..1`).

> **Using this skill in Cursor.** Install this directory under `~/.cursor/skills/`
> or the project's `.cursor/skills/`. Cursor also discovers `.agents/skills/` and
> compatible Claude/Codex roots; avoid duplicate installations of the same skill.
> Find it in Customize → Skills, or type `/paean-wishes` in Agent chat.
> Keep scripts and references beside this file and resolve their paths from this directory.
> Run commands in the project directory when the workflow requires project files.
> Local global skills are not automatically available to Cloud Agents; use project skills
> or the user's chosen Cursor sync setup for remote work.

When a user invokes this skill, check whether they want to pull/search/inspect live wishes (`pull` /
`list` / `search` / `get`), post a new wish (`create`), or set up a workspace to implement a specific
wish (`prepare`).

## 1. Pull the Live Online Wish List

Use `pull` (or `list` / `search`) and `get` without requiring credentials for open community wishes:

```bash
# Pull all open unfulfilled community wishes (newest first, no login needed)
node "$SKILL_DIR/scripts/wishes.mjs" pull --unfulfilled

# Filter by category or keyword
node "$SKILL_DIR/scripts/wishes.mjs" pull --category game --q "pixel pinball" --limit 20

# Inspect a full wish brief (accepts bare hashKey or https://paean.ai/wishes/<key> / https://8x.gg/wishes/<key>)
node "$SKILL_DIR/scripts/wishes.mjs" get <hashKey|url>

# Machine-readable JSON output for agents
node "$SKILL_DIR/scripts/wishes.mjs" pull --unfulfilled --json
node "$SKILL_DIR/scripts/wishes.mjs" get <hashKey|url> --json
```

Public wishes can be browsed without signing in. For `--mine`, `--fulfilled-by-me`, or
posting a wish, install the account manager with `npm install -g @paean-ai/paean-cli`
if needed and run `paean login work`. `paean list` shows available accounts,
`paean status` shows the active login, and `paean use work` selects the posting account.
Check its balance with `paean credits --account work`. Use `paean refresh --due` to
renew sessions nearing expiry.

For automation, the helper first checks `PAEAN_AUTH_TOKEN` and `PAEAN_API_KEY`. Set
`PAEAN_CREDENTIALS_FILE` to pin a specific credential file. The default search checks
`$ZERO_CONFIG_DIR/credentials.json`, `~/.paean/credentials.json`, then `~/.zero/credentials.json`.

## 2. Prepare a Workspace to Fulfill a Wish

Before building a game or app for a wish, prepare the workspace directory so the brief and link
metadata are persisted locally:

```bash
node "$SKILL_DIR/scripts/wishes.mjs" prepare <hashKey|url> --dir . [--note "Added CRT shader & 2-player mode"]
```

This does two things:
1. Writes `WISH.md` with the wish title, creator, full prompt, tags, and reference image URLs.
2. Updates `clide.json` with `"wish": { "hashKey": "...", "title": "...", "note": "..." }`.

When Git is available, use the project's worktree or run `git init` in the creation directory.
Include the brief and manifest in the first round's local commit. Make one commit for each
subsequent round with changes and exclude all `.git` entries from release bundles.

Once `clide.json.wish` is set, **paean-publish** automatically sends `wishHashKey` and `wishNote`
when publishing to Apps Square (unless overridden with `--wish` or detached with `--no-wish`).

## 3. Create a Wish (10 Credits, No Agent Job)

Posting a wish consumes **10 credits** from the caller's Paean account and lists the idea
publicly—no AI build job is started. Always preview with `--dry-run` and confirm the 10-credit
cost with the user before submitting:

```bash
# Preview payload & credit cost (no network write)
node "$SKILL_DIR/scripts/wishes.mjs" create \
  --title "Retro Cyber Pinball" \
  --prompt "A synthwave pixel-art pinball machine with multi-ball combos and leaderboard" \
  --category game \
  --tags "pinball,pixel,arcade" \
  --dry-run

# Submit for real (charges 10 credits)
node "$SKILL_DIR/scripts/wishes.mjs" create \
  --title "Retro Cyber Pinball" \
  --prompt "A synthwave pixel-art pinball machine with multi-ball combos and leaderboard" \
  --category game \
  --tags "pinball,pixel,arcade"
```

## 4. MCP Tools (`8x-gg` Server)

If the `8xgg` MCP server is connected, read-only tools **`search_wishes`** and **`get_wish`** are
also available alongside `search_apps`, `find_app`, `get_app`, and `read_app_file`.
