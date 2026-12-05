# RedNote and 8x delivery requirements

This document defines the target differences of the dedicated version and is used together with the built-in workflow. Source code and content rules cannot substitute for each other: being packable does not mean you hold redistribution rights, and holding a license does not mean it can run offline.

## Target selection

| Capability | RedNote mini-tool version | 8x / Paean version |
|---|---|---|
| Core gameplay / tool logic | Fully usable locally | Fully usable locally, extensible on demand |
| Saving | Exception-safe local saving; still usable in the current round on failure | Local fallback + consented cloud saving |
| Ranking | Local best score, clearly labeled | SDK's real leaderboard and the corresponding authorization |
| Multiplayer / remote AI | Not provided by the offline container; if it is a core dependency, determine a separate product plan | Integrate the real service per the SDK documentation |
| Login / purchase / ad rewards | Ship no invalid entry points; do not fake services with placeholder success results | Enable after the user selects and authorizes; verify cancellation and failure states |
| Sharing | The host already has sharing interactions; do not guess undocumented bridge APIs | The documented SDK sharing capability |
| Runtime UI language | Simplified Chinese by default; follow the user's specification | Use the language the user chose and consistent locale resources |
| Release title, description, tags, work README | English by default; use other languages only when the user explicitly requests them | English by default; use other languages only when the user explicitly requests them |
| Delivery destination | Builder Hub → Mini-tools (`小工具`) | Clide hosting or 8x Apps Square |

Red Skill is a local Agent skill distribution, not any of the work containers above. SDK integration does not grant publishing permissions, and downloading or installing this skill does not automatically grant access to a RedNote or Paean account.

## Maintainable directory boundaries

Use an equivalent layout following the existing project structure; for a new project you can use:

```text
my-work/
  source/                Editable local source
  targets/
    rednote/
      src/               Port derived from the source with its license intact
      rednote.config.json
      dist/              Generated build, with index.html at the root
      my-work-minitool.zip
    8x/                  Separate deployable edition, generated on request
  media/                 Demo media and cover images, kept outside the runtime package
  delivery.md            Deliverables, platform differences, checks and draft release copy
```

The converter uses the directory containing config as the build root and rebuilds `dist/` under that directory, outputting `<name>-minitool.zip`. **First confirm that the build root belongs to this adaptation directory**; do not do a trial run inside a directory that already holds the user's live artifacts. The reliable entry point for the current CLI is `--config`; do not assume from help comments that `--out` can rewrite all output paths.

In the adaptation copy, remove host calls while keeping the original 8x code, `.clide/publish.json`, `clide.json`, and remix provenance information. When publishing the 8x version, run the publish script from its correct project root so that the access price and provenance relationship are preserved with the release; do not upload the entire dual-target project root, test assets, or credentials.

## Conversion Paths and Check Commands

`SKILL_DIR` is the installed full skill directory. Replace the project paths below with the real absolute path of the current work.

```bash
node "$SKILL_DIR/workflows/paean-convert-to-rednote/scripts/build-minitool.mjs" --config /path/to/my-work/targets/rednote/rednote.config.json
node "$SKILL_DIR/workflows/paean-convert-to-rednote/scripts/audit-minitool.mjs" /path/to/my-work/targets/rednote/dist
node "$SKILL_DIR/workflows/paean-convert-to-rednote/scripts/audit-minitool.mjs" /path/to/my-work/targets/rednote/my-work-minitool.zip
node "$SKILL_DIR/workflows/paean-convert-to-rednote/scripts/check-host-chrome.mjs" /path/to/my-work/targets/rednote/dist --json
node "$SKILL_DIR/workflows/paean-convert-to-rednote/scripts/check-pointer-parity.mjs" /path/to/my-work/targets/rednote/dist --json
```

Configure `scriptAnchor`, `stylesheetAnchor`, and `dropTags` according to the actual HTML tags; do not copy a non-matching example verbatim. Choose `entry` by source type or `scripts` by order; explicitly list runtime assets `copy`. If the self-check finds a disabled capability, fix the real dependencies for the target version; do not bypass the check by obfuscating names.

The size audit only checks size; disabled API and file type checks are performed by the builder's `selfCheck`. Dynamic checks must still cover the full interaction; when the mouse drag probe does not apply to a pure click tool, replace it with a browser check of actual click → result → reset and record the reason.

Unzip the ZIP to be submitted and use `redapp dev --dir <unpacked-directory>` to verify the first operation and the operations after returning from the native panel. For example, a generation-type tool can generate results directly while the startup prompt is still visible, then return from the tip panel, change the input, and generate new results. [Select retest cases by work entry point](../workflows/paean-convert-to-rednote/reference/optional-entry.md#retest-before-submitting-for-review)

## RedNote Compatibility Baseline

The following is based on 8x the current converter and existing mini-tool adaptation experience (2026-09-29), not a permanent platform commitment; when the user provides updated specifications or review feedback, check the differences first.

- The final package `index.html` is at the ZIP root; all runtime resources ship with the package, and the runtime does not depend on the network, an account, or the Paean host.
- Current file types: `html css js png jpg jpeg gif webp svg woff woff2 json`. License text is inlined into the HTML by the converter; the license must not be removed just because `.txt` is not allowed.
- The current build baseline is Android 8.1 / Chrome 61; do not keep module/import-map, inline scripts/events, Worker, Wasm, eval, or external loading.
- Current size thresholds: ZIP ≤ 10 MiB, recommended ≤ 2 MiB. This is a **different constraint** from the single-file 10 MB / 30 MB total limit in the Red Skill upload interface.
- Leave a host back and share button area at the top; action buttons must not be displayed only on devices with touchscreens. Pointer Events and layout breakpoints must cover mouse operation in a narrow desktop window.

The local platform adapter is only for versions that may be distributed offline free of charge. **Purchasing an upstream game or obtaining remix permission does not automatically allow forwarding its paid content after unlocking it.** Before porting paid, restricted, or third-party works, verify the actual license; if the corresponding authorization is missing, stop at the compatibility analysis and do not run any conversion that removes access restrictions.

## 8x sign-in and publishing

Local creation, conversion, and recording that do not use cloud services do not require a Paean login. When the user chooses 8x publishing, a remix that requires authentication, or Paean TTS voice-over, use the user's own login state. TTS must additionally comply with the [Security Requirements and Voice-Over Workflow](../workflows/paean-tts/SKILL.md) in the package; credentials must never enter the work or the distribution package:

1. Check whether the existing environment variable `PAEAN_AUTH_TOKEN` or the user's local `~/.paean/credentials.json`, `~/.zero/credentials.json` can be used by the scripts in the package; do not print them, ask for them to be pasted into chat, or bundle tokens.
2. When credentials are missing, use `zero auth login` from the existing Zero CLI to complete the user login. If there is no CLI, the user may choose `npx @paean-ai/zero-cli auth login`; it requires a network connection to download. If browser login is not available, explain how the user can set the environment variable or credential file themselves.
3. Preserve the user's existing model provider, system proxy, and VPN configuration. If the current provider makes login unavailable, explain the situation and choose an independent Paean credential path; do not automatically run `zero provider clear`.
4. The scripts in the package work when the Remix hash is already known; only consider 8x MCP when a work must be looked up by title/URL and the existing tools do not support it — do not require every user to preinstall it.
5. Run `--dry-run` of the publisher in the package to check the directory, files, secretScan, target mode, and price. Explain the real external effects to the user and follow existing authorization; if the request is only for local creation/conversion, do not add publishing.

Actually running the SDK requires a Paean / 8x host. The package includes documentation, an adapter layer, and a local mock, but **does not include the model service, account entitlements, or a full online host**; obtaining `paean-sdk.js` follows the SDK workflow in the package, and the mock must not be delivered as an online service. All external service fees and permissions are determined by the user's account and the platform's current rules.
