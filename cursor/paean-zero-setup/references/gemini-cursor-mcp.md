# 8x.gg MCP in Gemini CLI and Cursor

Use this reference when the user wants 8x.gg discovery in one of these clients. Skill
installation and MCP registration are separate: the installer copies skills only. Manage local accounts with `paean` from
`@paean-ai/paean-cli` 0.2.0 or later. MCP reads the host process's secret environment.

## Gemini CLI

Merge the `mcpServers.8xgg` entry from [gemini-mcp.json](gemini-mcp.json) into
`~/.gemini/settings.json` (user) or the requested project's `.gemini/settings.json`.
Preserve existing settings and other servers. `httpUrl` selects Streamable HTTP;
Gemini expands `${PAEAN_AUTH_TOKEN}` in the header when loading settings.

Start Gemini in an environment with `PAEAN_AUTH_TOKEN` available, then check
`gemini mcp list` or `/mcp`. For skills, use `gemini skills list` or `/skills list`,
and `/skills reload` after updating files. Ask Gemini to use `paean-remix` to discover
a work. Normal skill activation and tool approval remain controlled by the client.

## Cursor

Merge the `mcpServers.8xgg` entry from [cursor-mcp.json](cursor-mcp.json) into
`~/.cursor/mcp.json` (user) or the requested project's `.cursor/mcp.json`.
Preserve other servers. Cursor uses `url` for the remote server and expands
`${env:PAEAN_AUTH_TOKEN}` in headers; the Gemini placeholder is not interchangeable.

Ensure the **Cursor process** has the environment variable. A desktop app already running
may not inherit a new terminal export; restart it from the prepared environment if needed.
Check `8xgg` in Cursor's MCP tools settings, then inspect its available discovery tools.
Find installed skills in Customize → Skills or invoke `/paean-remix` in Agent chat.

## Credentials and verification

Check active local logins with `paean status`. To switch local tools to another login,
run `paean use <name-or-id>`. For these remote MCP
headers, inject `PAEAN_AUTH_TOKEN` into the client process from a secret store. If binding
to the local login, load the selected credential file in a private launcher and pass its
`token` field directly in the child environment. Keep the template's variable reference
in config. Restart the client with a fresh environment after switching or renewing that JWT.

For a cloud/remote client, configure credentials in that client's own secret environment
only when requested. Copying local skills does not transfer the token or establish a remote
MCP connection. Report separately whether files were installed and whether `8xgg` connected.

Verify with a read-only `find_app`/`search_apps` request when needed. Do not publish, tip,
boost, or clone a paid work just to test connectivity. If authentication fails, check
`paean status`. Renew a valid JWT with `paean refresh <name-or-id>` or sign in again
with `paean login`, then reload the client environment.
Without MCP discovery, the remix script can still use known Square hashKeys.

Checked against official documentation on 2026-10-15:
[Gemini MCP](https://geminicli.com/docs/tools/mcp-server/),
[Gemini settings and variable expansion](https://geminicli.com/docs/reference/configuration/),
[Cursor MCP configuration](https://cursor.com/docs/mcp).
