---
name: paean-zero-setup
description: Manage Paean login, named accounts, switching, credit and subscription queries, and JWT renewal with Paean CLI. Also use to install the optional Zero CLI coding host or configure the 8x.gg MCP server (8xgg) for remix and wish discovery.
---

# Paean account and host setup (Cursor)

Set up the creator’s Paean account for 8x skills. Configure a coding host or MCP client when the task needs one.

> **Using this skill in Cursor.** Install this directory under `~/.cursor/skills/`
> or the project's `.cursor/skills/`. Cursor also discovers `.agents/skills/` and
> compatible Claude/Codex roots; avoid duplicate installations of the same skill.
> Find it in Customize → Skills, or type `/paean-zero-setup` in Agent chat.
> Keep scripts and references beside this file and resolve their paths from this directory.
> Run commands in the project directory when the workflow requires project files.
> Local global skills are not automatically available to Cloud Agents; use project skills
> or the user's chosen Cursor sync setup for remote work.

## Find an existing login

Use **Paean CLI 0.2.0 or later** (`@paean-ai/paean-cli`, Node.js 20.12+).
Check `paean --version`. Install or update if needed.

```sh
npm install -g "@paean-ai/paean-cli@>=0.2.0"
paean list
paean status
```

`list` discovers saved JWTs in Paean and Zero credential files and supported Paean Harness stores.
`status` shows the active account in each file. Both work offline and accept `--json`.
If the session exists only in Harness or the CLI store, run `paean use <id>` once to make it
available to the standalone skill scripts. To name it first, run `paean name <id> work`, then `paean use work`.

## Sign in, switch and check an account

Use `paean login work` to select an account in the browser and activate it under a new name.
For another account use a distinct name, for example `paean login personal`.
`paean use work` switches writable client files to that session. `paean use` opens a picker.
For an existing JWT supplied securely on stdin, `paean add <name>` saves it for later selection.

| Need | Command |
| --- | --- |
| Check spendable credits | `paean credits --account work` |
| Inspect 5-hour and 7-day rolling windows | `paean usage --account work` |
| Check subscription status and renewal terms | `paean subscription --account work` |
| Get all three in JSON | `paean overview --account work --json` |
| Renew a valid session now | `paean refresh work` |
| Renew eligible sessions due within seven days | `paean refresh --due` |

Selecting an account for a query leaves the active selection in place. Queries and switches can
renew near-expiry JWTs in matching writable files. An expired or revoked session needs a fresh
`paean login`. On macOS, `paean auto-refresh enable` enables daily renewal. Use
`paean auto-refresh status` to inspect it and `paean auto-refresh disable` to remove it. On Linux and Windows, schedule
`paean refresh --due` with the system scheduler when requested.

## Existing scripts and CI

Publish/remix accept a secret-injected `PAEAN_AUTH_TOKEN` or `PAEAN_API_KEY`. They also check
`PAEAN_CREDENTIALS_FILE`, `$ZERO_CONFIG_DIR/credentials.json`, `~/.paean/credentials.json`,
then `~/.zero/credentials.json`. A process token takes precedence over file-based switching.
On Windows, `~` is the user profile and PowerShell exposes the process token as
`$env:PAEAN_AUTH_TOKEN`. Keep tokens out of arguments, chat, logs and source control.

These scripts default to `https://api.paean.ai`. Override the endpoint with `PAEAN_API_BASE`.
The fallback settings `ZERO_API_BASE` and `ZERO_CLI_BASE_URL` apply only to Paean hosts.

## Zero CLI coding host

Install Zero when the user wants the coding agent or its MCP client. The Zero package
declares Node.js 18+ and its executable runs with Bun. Check `bun --version` first.

```sh
npm install -g @paean-ai/zero-cli
zero --version
```

Bun users can install it with `bun add -g @paean-ai/zero-cli`. The account commands above
work independently of Zero's configured model provider.

## Register the 8x.gg MCP server (remix & wish discovery)

The **paean-remix** and **paean-wishes** flows pair with the 8x.gg MCP server at `https://api.paean.ai/8x/mcp`.
It gives the agent `find_app` / `search_apps` (resolve any 8x.gg or clide.app URL, a title or a
description to an app), `get_app` / `get_remix_lineage` / `get_app_growth` (decide whether a
remix is worth doing), `list_app_files` / `read_app_file` (study source without cloning
anything), plus **`search_wishes`** and **`get_wish`** for pulling and inspecting live community
Wishes (`许愿单`). It accepts a Paean bearer credential.

Register the server in the agent that will use it. For Gemini CLI or Cursor, merge the
`8xgg` entry from the appropriate [client MCP template](references/gemini-cursor-mcp.md).
For Zero CLI, run the following from a trusted directory. For Claude Code, substitute
`claude` for `zero` in both commands.

```sh
zero mcp add --transport http --scope user 8xgg https://api.paean.ai/8x/mcp --header 'Authorization: Bearer ${PAEAN_AUTH_TOKEN}'
zero mcp list
```

The quoted placeholder stays in the config. Supply `PAEAN_AUTH_TOKEN` to the client process
through its secret environment. A file-based `paean use` or renewal cannot update a running
process's environment. To change its MCP identity, reload the intended credential into that
environment and reconnect. Keep project-scoped MCP config free of literal tokens.

Verify that `8xgg` connects, then try a read-only discovery tool. To remove this registration
in Zero, use `zero mcp remove --scope user 8xgg`. Without a connected MCP client, the remix
script can still use known Square hashKeys.

## Verify for Paean skills

From the project or target working directory, dry-run the relevant skill:

```bash
node "<paean-publish-skill-dir>/scripts/publish.mjs" --dry-run
node "<paean-remix-skill-dir>/scripts/remix.mjs" --dry-run <hash>
# Optional public wish pull check (no auth required)
node "<paean-wishes-skill-dir>/scripts/wishes.mjs" pull --limit 5
```

If the script reports missing credentials, use `paean status` and check the script's process environment.
