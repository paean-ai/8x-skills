---
name: paean-setup
description: Set up Paean CLI, sign in, switch named accounts, check credits and subscriptions, and renew sessions. Also use to connect an agent to the 8x.gg MCP server for remix and wish discovery.
---

# Paean account setup (Cursor)

Use the `paean` command from `@paean-ai/paean-cli` to initialize and manage the creator's account for 8x skills.

> **Using this skill in Cursor.** Install this directory under `~/.cursor/skills/`
> or the project's `.cursor/skills/`. Cursor also discovers `.agents/skills/` and
> compatible Claude/Codex roots; avoid duplicate installations of the same skill.
> Find it in Customize → Skills, or type `/paean-setup` in Agent chat.
> Keep scripts and references beside this file and resolve their paths from this directory.
> Run commands in the project directory when the workflow requires project files.
> Local global skills are not automatically available to Cloud Agents; use project skills
> or the user's chosen Cursor sync setup for remote work.

## Install and select an account

Check `paean --version`. Install the package with Node.js 20.12+ if the command is missing or the installed version is older than 0.2.0.

```sh
npm install -g @paean-ai/paean-cli
```

Run `paean list` to discover saved sessions. Choose the path that matches the result.

- **First login**. Run `paean login work` to sign in through the browser. This saves the account as `work` and selects it for the local tools. The name is optional.
- **Existing login**. Run `paean use <id>` with an ID from the list. To give it a name, run `paean name <id> work` and then `paean use work`.
- **Another account**. Run `paean login personal` to save a second browser login. Switch back with `paean use work`, or run `paean use` for the interactive picker.

Verify the selection with `paean status`. Both `list` and `status` work offline and accept `--json`. A switch syncs the selected session to writable client credential files, including `~/.paean/credentials.json` used by the skill scripts.

To import an existing JWT, pass it on stdin to `paean add <name>` and select it with `paean use <name>`. `paean remove <name>` forgets the saved entry. A session held by another client can still appear in `paean list`.

## Query and renew

| Need | Command |
| --- | --- |
| Check spendable credits | `paean credits --account work` |
| Inspect rolling usage windows | `paean usage --account work` |
| Check subscription status and renewal terms | `paean subscription --account work` |
| Get all three in JSON | `paean overview --account work --json` |
| Renew a valid session now | `paean refresh work` |
| Renew eligible sessions due within seven days | `paean refresh --due` |

`--account` selects the account for that query only. Queries and switches can renew near-expiry JWTs in matching writable files. For an expired or revoked session, sign in again with `paean login`.

If the user requests scheduled renewal on macOS, use `paean auto-refresh enable`. Inspect it with `paean auto-refresh status` and remove it with `paean auto-refresh disable`. On Linux and Windows, the system scheduler can run `paean refresh --due`.

## Scripts and CI

Publish and remix read the selected local credentials on each run. To pin one file, set `PAEAN_CREDENTIALS_FILE`. A secret-injected `PAEAN_AUTH_TOKEN` or `PAEAN_API_KEY` takes precedence over files, including after a switch. If a script uses an unexpected account, check `paean status` and which overrides its process has set. Keep credential values out of arguments, chat and logs.

## Optional 8x.gg MCP connection

For remix or wish discovery, register `https://api.paean.ai/8x/mcp` as `8xgg` in the agent that will use it. Supply `PAEAN_AUTH_TOKEN` through that agent's environment. Choose the instructions for the active client.

- **Codex**. Run `codex mcp add 8xgg --url https://api.paean.ai/8x/mcp --bearer-token-env-var PAEAN_AUTH_TOKEN`.
- **Claude Code**. For the current user, run `claude mcp add --transport http --scope user 8xgg https://api.paean.ai/8x/mcp --header 'Authorization: Bearer ${PAEAN_AUTH_TOKEN}'`. Keep the placeholder quoted so the config stores the variable reference. [Claude Code MCP configuration](https://code.claude.com/docs/en/mcp#environment-variable-expansion-in-mcpjson)
- **Gemini CLI or Cursor**. Merge the entry for the active client from the [MCP configuration guide](references/gemini-cursor-mcp.md).
- **Other MCP clients**. Use the client's remote HTTP server settings and its secret mechanism for the bearer header.

After switching or renewing the account, reload the credential in the MCP client's environment and reconnect. Verify the connection with a read-only call such as `find_app` or `search_wishes`.
