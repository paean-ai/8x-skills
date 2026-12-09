---
name: paean-publish
description: Publish a static frontend with a random handle, public Apps Square listing and private JSONL creation-session linking by default, and guide one-off tips or boosts for published Square works, including your own. Use for clide.app deployment, Square listings, custom subdomains, tip, self-tip, or boost requests. For in-game payment UI integration use paean-sdk. Does not deploy server-side Workers or provision D1/R2 bindings.
---

# Paean Publish (Cursor)

Publish a static frontend to a public `*.clide.app` URL using the bundled
`scripts/publish.mjs`. The script needs Node 18+ and nothing else — the upload archive is
built in-process by `scripts/zip.mjs`, so it runs the same on macOS, Linux and Windows.

> **Using this skill in Cursor.** Install this directory under `~/.cursor/skills/`
> or the project's `.cursor/skills/`. Cursor also discovers `.agents/skills/` and
> compatible Claude/Codex roots; avoid duplicate installations of the same skill.
> Find it in Customize → Skills, or type `/paean-publish` in Agent chat.
> Keep scripts and references beside this file and resolve their paths from this directory.
> Run commands in the project directory when the workflow requires project files.
> Local global skills are not automatically available to Cloud Agents; use project skills
> or the user's chosen Cursor sync setup for remote work.

## Choose the mode from the user's intent

| User intent | Mode | Remote effect |
|---|---|---|
| Host/deploy on Clide, keep it out of the gallery | `--hosting-only` | Direct static hosting only; no workspace and no Apps Square row |
| Publish/deploy/share a work without special overrides | default | Server-assigned random handle, public Square listing, Clide site, private JSONL backup and current-release linking |
| Release edits to an owned Square work checked out with `/paean-edit` | `--update <Square hash>` | Publish the next version to the existing workspace, listing and play URL |
| Tip a published work, including your own; boost a work | [Tip and Boost guide](references/tip-boost.md) | A separate, user-authorized payment against an existing Square app; no upload |

For tip/boost requests, go directly to the linked guide. Resolve the existing work and use the
page controls or documented API; `publish.mjs` has no tip/boost flags. The publishing workflow
below is not needed for these operations.

Default to the full public publishing flow unless the user specifies otherwise. If they say
“hosting only” or “do not list in the Square”, `--hosting-only` is mandatory. Both modes create
a public site. A request to publish authorizes the stated destination and the default private
creation-record submission for this work; do not ask for the same authorization again. A request
for preview/dry-run alone does not authorize upload. Honor explicit session opt-out, privacy and
custom-handle choices, and never silently change an explicitly selected mode.

## Credentials

Install the account manager with `npm install -g @paean-ai/paean-cli` if needed. Run
`paean login work` to sign in, `paean list` to see accounts, and `paean status` to check
the active login before publishing. `paean use work` selects the publisher for subsequent
commands. `paean credits --account work` checks its balance without switching accounts.
`paean refresh --due` renews managed sessions approaching expiry. An expired session needs
a new `paean login`.

For automation, `PAEAN_AUTH_TOKEN` or `PAEAN_API_KEY` takes precedence over the selected
local account. Set `PAEAN_CREDENTIALS_FILE` to pin a specific credential file. Otherwise
the helper checks `$ZERO_CONFIG_DIR/credentials.json`, `~/.paean/credentials.json`, then
`~/.zero/credentials.json`. Keep credentials out of chat.

## Workflow

### Prepare release copy before dry-run

For a code-only `--update` release, keep the creator’s existing listing copy and language. The guidance below applies when writing new copy or when the creator asks to revise it.

Use **English by default** for the published title, summary/description, tags, and the work's
README. Use another language only when the user explicitly requests it; the conversation,
source project's language, runtime locale, and target platform are not language overrides.

Read [the release-copy standard](references/release-copy.md) before writing or reviewing these
fields. Descriptions and README copy must convey gameplay, play style, art style, theme,
setting/background, and distinctive design features through specific, accurate tags and natural
player-facing language. Omit technical implementation terms and development claims.

For Square, save the reviewed `title`, `summary`, `category`, and complete `tags` in `clide.json`
in the command's project root. Flags can override values for one publish, but do not reliably
replace existing manifest metadata for later runs. Review the dry-run's resolved `metadata`,
`titleSource`, and `titleWarning`; replace inherited, package, HTML, or directory-name defaults
that do not meet the standard. Keep the work's README consistent with the final metadata.
Hosting-only releases follow the same copy rules for their public title, description, and README,
without requiring a Square manifest or listing assets.

### Choose the Square category

Square categories are backend-defined keys, not free-form labels or tags. Use
`GET /square/categories` on the configured Paean API to discover the supported keys.
The publisher forwards the selected key; the backend validates it. Keep the key unchanged
across languages: the localized display label is separate from `clide.json.category`.

Use **`data_assets`** (Data Assets) for reusable datasets and data resources.
Use `data_viz` when the primary experience is a visualization, or `dashboard` for a dashboard.
Choose based on the work's main purpose. Spell the key `data_assets`, not `data_assests`.

For a data-asset listing, describe its actual contents, coverage, source, reuse terms, and
update cadence where known; do not invent gameplay or data-quality claims. This category
still uses the static publishing flow and requires a top-level `index.html` landing page.

Save the category in the project's `clide.json`, alongside its reviewed release metadata:

```json
{ "category": "data_assets" }
```

For a one-time override, preview the resolved metadata with:

```bash
node "$SKILL_DIR/scripts/publish.mjs" --dry-run --category data_assets
```

The flag takes precedence over the manifest; omitting both falls back to `custom`.
Hosting-only publishing creates no Square listing, so it has no Square category.

### Prepare the creation record

Read [the default creation-session workflow](references/creation-session.md). Select this task’s
real JSONL export, prepare and review a private snapshot, and use `--session-jsonl <path>` or
`.clide/creation-session.jsonl`. Review the work’s committed Git history, including earlier versions. The publisher attaches it privately with the JSONL when available. Use `--no-git` for an explicit log-only submission. Never fabricate a transcript or collect unrelated chats.
The default is private backup plus current-release linking, not research/training consent.
Use `paean-sessions` for standalone submission, verification or repair.

### Run and review the selected mode

Run from the project root. Select the final mode during dry-run so the report describes the
same destination that will be used for the real publish.

When a creator starts with a link to their own published work, use `/paean-edit` to
check out its files. After editing, run the preview and the authorized release from
that directory with `SQUARE_HASH` set to the original listing's Square hash.

```bash
node "$SKILL_DIR/scripts/publish.mjs" --dry-run --update "$SQUARE_HASH"
node "$SKILL_DIR/scripts/publish.mjs" --yes --update "$SQUARE_HASH"
```

Here "project root" means the directory containing the intended `clide.json`
and, when present, `.clide/publish.json`, not necessarily the Git root. `--dir` chooses uploaded
assets; it does **not** change where the script reads `clide.json`. For a nested
app with its own manifest, run from that app directory. Check the dry-run `access`
and product list explicitly: `access: null` means "preserve server configuration",
not "discover the manifest inside the uploaded assets".

```bash
# Standard: public Square + Clide + private JSONL; omit --handle for a random first handle
node "$SKILL_DIR/scripts/publish.mjs" --dry-run [--dir dist] [--session-jsonl /private/path/session.jsonl]

# Only when requested: hosting without a Square listing
node "$SKILL_DIR/scripts/publish.mjs" --dry-run --hosting-only [--dir dist]
```

Keep the work's Git history local. The publisher's built-in `.clideignore` defaults exclude
`.git` directories and worktree pointer files at every depth. Apply the same exclusion to
any ZIP you build separately and verify its entry list before delivery.

Review `metadata` against the release-copy standard, then `publishDir`, file/byte summary,
`secretScan`, `runtimeCompatibility`, destination,
requested/effective handle and `creationSession`. Once validated and authorized by the
user’s publishing request, run the same command without `--dry-run` and add `--yes`.
Do not add `--handle` unless a custom handle was requested; updates retain their existing handle.

Report the returned `url`, handle, file count, mode, and `.clide/publish.json`. Report
workspace/Square hashes only in Square mode. Also report `creationSession.status` and
`workflowComplete`. A published site with a pending backup/link is a partial completion:
retry only the session step and explain what remains. The current API label is “Creation session linked” (`已关联创作记录`),
which confirms submission/linking. Explain that the shared data source is used by independent
originality-certification and traffic-support systems; do not present linking as their final result.

For Square publishes, `url` and `shareUrl` are the canonical public link
`https://www.8x.gg/apps/{squareAppHashKey}`. Use this link in the final reply and anywhere a
user will share or open the published work, including paid apps and remixes. `playUrl`
remains the runtime address and `shellUrl` remains available for technical diagnostics;
only show those alternative URLs when the user asks for them. The same distinction is
saved in `.clide/publish.json` so later updates retain the public link and runtime address.

Hosting-only results have no Square app ID: return their actual hosted `url`. Never invent
an `/apps/` link from a site handle or workspace ID. A dry-run has not published anything;
its `requestedUrl` describes the requested hosting address, not a completed share link.

### Optional support and promotion after a Square publish

After a successful Square publish, briefly mention that the creator can tip their own work or
use Boost, and link the canonical work page. Tip support and Boost can help a work attract
players' attention; content Boost can increase opportunities for feed exposure and traffic.
Do not promise a ranking position, traffic multiplier, or organic audience. Offer this as an
optional next step, without choosing a budget or spending as part of publishing. Read
[Tip and Boost](references/tip-boost.md) when the user wants instructions or execution; it
distinguishes the page's Express Boost from creator content Boost and explains self-tips.
Hosting-only releases have no Square target for this follow-up.

## Full-stack and Worker projects

This skill uploads static browser files. It does not deploy Worker code, execute D1
migrations, create D1/R2/KV/Durable Object resources, or configure Worker bindings/routes.

The script inspects Wrangler configuration. When it detects server runtime or Cloudflare
bindings:

- dry-run returns `runtimeCompatibility.status: "blocked"`;
- a real publish stops before authentication or network mutation;
- `--allow-static-only` bypasses the block only when the user explicitly accepts that the
  backend/API will not be deployed and the uploaded frontend may be non-functional.

Do not use `--allow-static-only` merely to make a deployment succeed. Use the project's
Worker deployment workflow or add an actual Paean full-stack deployment API instead.

## Paid apps and durable products

A Square listing can be sold Steam-style: everyone may watch the demo; entering the full app
needs a one-time purchase in credits. Declare it on publish (Square mode only):

```bash
node "$SKILL_DIR/scripts/publish.mjs" --dry-run --dir dist --price 100 [--standalone allow|demo|shell] \
  [--product season_pass="Season Pass":50]...
```

- `--price <credits>` lists the app as paid (server limits, roughly 10–100000 credits; the
  platform keeps 20%, remix ancestors share the creator's cut). The declaration is written to
  `clide.json` `access`, so a later flag-less publish keeps it. Never invent a price: get the
  user's explicit number and confirmation.
- `--standalone` decides what a bare `https://<handle>.clide.app/` visit (no Paean host) does:
  `allow` = full app, `demo` = stay in demo and offer the 8x.gg shell (default for paid apps),
  `shell` = redirect to `https://<handle>.8x.gg/`. This is the publisher's choice.
- `--product sku=Title:credits` (repeatable) declares durable in-app items; the platform records
  ownership per player and the app reads it via `PaeanSDK.access`.
- A **free base game can sell paid durable products**. Use `model: "free"` with
  `access.products`; an app-entry `--price` is not required for skin sales.
  Product prices, as well as entry prices, need the publisher's explicit approval.
- **Paid is one-way**: `--free` on an app that has sold as paid is rejected
  (`ACCESS_MODEL_LOCKED`). Say so before the first paid publish.
- **Remixes of a paid app are paid**: `paean-remix` writes the inherited `access` into
  `clide.json`; publishing such a remix as free is rejected (`ACCESS_MODEL_INHERITED`), and an
  undeclared one inherits the parent's price.
- The app must ship the SDK gate (`PaeanSDK.access.require()` on the first intentional tap —
  see `paean-sdk`) or paying players never leave the demo. Confirm it exists before a paid
  publish.

Report `access` alongside the canonical `url` from the publish output. Access options are not valid with
`--hosting-only`.

## Fulfilling community Wishes (`--wish`)

If the project fulfills a community wish (`许愿`) from **paean.ai/wishes** or **8x.gg/wishes**,
pass `--wish <hashKey|url>` (plus optional `--wish-note <text>`) or keep `clide.json.wish`
written by `paean-wishes prepare`. Anyone—including the wish author—can fulfill an open wish,
and unlimited apps may link to the same wish:

```bash
node "$SKILL_DIR/scripts/publish.mjs" --dry-run --wish <wishHashKey> [--wish-note "Built with CRT shaders"]
```

Pass `--no-wish` to detach an existing wish link and remove `clide.json.wish`. Wish options
require Apps Square mode and are rejected with `--hosting-only`.

### Register and verify the product catalogue

This section applies to platform-managed `access.require({ sku })` products.
An app-managed `pay.spend` shop keeps its own prices and fulfillment logic and
does not need `access.products`. Check which contract the app actually uses;
an empty platform catalogue alone is not a failure of a direct-spend shop. See
`paean-sdk`'s IAP guide for receipt persistence and restoration requirements.

The tool reads `clide.json` in the command's working directory and sends its
resolved `access` as JSON in `POST /square/publish`. Merely uploading changed
HTML, models or `clide.json` leaves the listing's product catalogue unchanged.
`/paean-app.json` is generated from the platform listing; do not replace it to
pretend that products have been registered.

For an existing app needing only a catalogue update, the owner-authorized
`PATCH /square/apps/:hashKey` accepts `{ "access": ... }`. Resolve the exact
existing app and preserve its model, standalone policy and full intended product
list: `access` is a replacement, not a per-SKU merge. Verify the deployed endpoint
and ownership before use. A metadata-only administrator editor is not necessarily
a product editor. Do not recreate the listing to evade an ownership failure.

After an authorized update, verify `access.products` in the server response and
a fresh hosted `(await PaeanSDK.access.status()).products` against the intended catalogue.
The hosted `/paean-app.json` should also reflect it after its cache expires.
If products are absent, report incomplete catalogue activation even if the page
and local mock shop work. When the user defers publishing, provide the exact
declaration and state that the products are not yet live; do not activate prices.

## Custom subdomains

`--handle <subdomain>` requests `https://<subdomain>.clide.app/`. The server is authoritative
for availability and validation. Current server rules are approximately 9–32 lowercase
letters, digits, and dashes, starting with a letter or digit; some names are reserved.

- Claiming a new custom handle requires an active paid subscription and may cost more credits.
- A taken handle returns 409; a malformed/reserved handle returns 400; an ineligible account
  returns 402. Do not retry unchanged after these responses.
- Hosting-only re-publishes automatically reuse the handle saved in `.clide/publish.json`.
- If a hosting-only project already has a saved handle, passing a different handle is blocked
  instead of silently creating a second site. Rename or delete the old deployment explicitly.

## Packaging and safety

- Publish directories must contain top-level `index.html`. Auto-detection prefers `dist`,
  `build`, `out`, `.output/public`, `public`, then project root; a build runs when needed.
- `.clideignore` safety defaults exclude credentials, local state, source maps, dependency
  folders, editor files, logs, and common key formats. Included text assets receive a
  high-confidence secret scan.
- `--allow-secrets` is an exceptional override that requires the user to accept the concrete
  finding. Prefer excluding the file.
- Square mode ensures `clide.json` and `LICENSE` and uses listing metadata/remix lineage.
  Hosting-only mode does not create a Square row or require listing metadata/assets.
- Square listings expect three assets at the top level: `favicon.svg`, `banner.jpg` (exactly
  800×400) and `icon.jpg` (exactly 512×512, the square tile). Dry-run reports `assetWarnings`;
  fix them before a real publish rather than shipping placeholders.
- `--dry-run` makes no API calls and writes no local state.

## Flags

`--hosting-only` (alias `--no-square`), `--dry-run`, `--yes`, `--dir <dir>`,
`--session-jsonl <file.jsonl[.gz]>` / `--no-session`, `--no-git`, `--handle <subdomain>`, `--title`, `--summary`, `--category`, `--desktop-only` / `--mobile-compatible`, repeated `--tag`, `--license`,
`--price <credits>` / `--free`, `--standalone allow|demo|shell`, repeated
`--product sku=Title:credits`, `--allow-secrets`, `--allow-static-only`, and
`--delete [--handle <handle>]`.

`--delete` is mode-aware through `.clide/publish.json`:

- for `hosting-only`, it deletes the owned Clide site;
- before any handle deletion, it checks `GET /square/apps/by-handle/:handle`; lookup failures or a
  mismatch with the saved Square hash stop without mutating either target;
- for `square`, it first calls `DELETE /square/apps/:hashKey` to hide the listing, and only after
  that succeeds deletes the Clide site. It uses the saved `squareAppHashKey`, or resolves an
  explicit/saved handle through `GET /square/apps/by-handle/:handle`; if a saved Square project
  cannot be resolved safely, it stops before deleting hosting;
- a Square-site 404 after a successful unlist is accepted as already deleted, which repairs state
  left by older versions that deleted hosting without unlisting Square.

Deletion is destructive; resolve the exact saved app/hash/handle and obtain confirmation first.

## Desktop-only distribution

Keep the existing `category` unchanged. Gameplay subcategories are not part of this release.

Set `desktopOnly: true` in `clide.json` or pass `--desktop-only` for works that should only appear on computers. The API excludes these listings from mobile feeds, search and other discovery responses. There is no mobile warning card or automatic-review dependency.

Use `--mobile-compatible` to explicitly set `desktopOnly: false` after confirming mobile support. Omitting the declaration preserves an existing listing's value; a new listing defaults to false. The flag is persisted in `clide.json` for later publishes. These CLI options require Square mode, not `--hosting-only`.

Do not infer desktop-only from resolution, asset size, 3D libraries or tags alone. Follow the creator's intended device support and verified behavior. A mobile Remix declares its own support after adaptation; lineage alone does not establish mobile compatibility.
