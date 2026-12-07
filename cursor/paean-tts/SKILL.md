---
name: paean-tts
description: Generate speech assets and narration through Paean TTS using the creator's local Paean login. Use for game dialogue, spoken tutorials, bilingual voiceovers, demo narration, voice samples and resumable speech batches. For dynamic in-app speech, use paean-sdk.
---

# Paean TTS (Cursor)

Generate fixed dialogue and narration while creating a work. The bundled Node.js CLI uses the creator's local Paean login to request `https://api.paean.ai/dashscope/tts` and save the audio as WAV. Paean manages the upstream DashScope API key. Cloud synthesis can consume the creator's quota. FFmpeg can adjust the recording's speed while preserving pitch.

> **Using this skill in Cursor.** Install this directory under `~/.cursor/skills/`
> or the project's `.cursor/skills/`. Cursor also discovers `.agents/skills/` and
> compatible Claude/Codex roots; avoid duplicate installations of the same skill.
> Find it in Customize → Skills, or type `/paean-tts` in Agent chat.
> Keep scripts and references beside this file and resolve their paths from this directory.
> Run commands in the project directory when the workflow requires project files.
> Local global skills are not automatically available to Cloud Agents; use project skills
> or the user's chosen Cursor sync setup for remote work.

When Git is available, reuse the work's repository or run `git init` in its project root. Make one local commit for each round of source, asset or configuration changes. Exclude every `.git` directory and worktree pointer file from published packages.

## Protect account JWTs

- Read credentials only in the local creation process, from the creator's login file or process environment. Never ask for a token in chat, a prompt, sample code or a command-line argument. Keep raw environment dumps, request headers, token claims and raw network errors out of logs.
- Keep JWTs, API keys and credential files out of HTML, JavaScript, JSON, browser storage, frontend builds, source maps, Git, logs, screenshots, work ZIPs and shared skill packages. Encoding, minification and gitignore rules do not protect secrets served by a static site.
- The helper sends `Authorization: Bearer <Paean JWT>` only to the fixed Paean synthesis API. Keep tokens out of query strings and spoken text. The helper rejects redirects and downloads media in a separate request without authorization.
- For player input and live AI conversations, use the host's `ai.tts()` method and `ai.tts` scope, as described in the `paean-sdk` guide `reference/design-ai.md`. The host handles the player's login. Provide text or local audio when the host, permission or login is unavailable.
- Inspect the actual release directory and ZIP. Include only required audio and public assets. Exclude `.env*`, credentials, authorization headers and signed media URLs. Report affected paths without printing secret values. The synthesis helper does not scan the release.
- If a credential reaches Git, logs or a distributed artifact, stop distribution. Have the account holder invalidate the session using Paean's session revocation mechanism and remove the exposed material before distributing again.

## Choose the workflow

Use this skill for recorded game lines, story narration, tutorials, pronunciation samples and demo voiceovers. Establish the text, language and voice in the brief. Reuse generated audio during playback. A request or accepted plan for narration covers the synthesis needed for that work. Documentation, configuration checks and tests alone do not authorize a paid request.

Honor the requested script and voice. Synthesis sends the supplied text to Paean and its speech provider. A voice label from another service does not establish a match here. Do not upload source audio for voice cloning. Keep existing audio and finished video. Obtain authorization before changing the script or visuals, overwriting deliverables or publishing. Leave system proxy, VPN and global configuration alone, use the creator's own account and only use dependencies already available for the task.

RedNote offline mini-tools cannot call cloud TTS, and their current file allowlist excludes WAV and MP3. Narrate a separate demo video or generate assets for a separate 8x edition. Omit any offline control that would depend on a network speech request.

## Generate audio

Run the following commands from this skill directory with Node.js 20 or later. The cloud workflow requires FFmpeg only for speed changes.

1. Use `@paean-ai/paean-cli` 0.2.0 or later (Node.js 20.12+) for local accounts. Run `paean list` and `paean use NAME_OR_ID` to select a saved login, or `paean login` to add one. `paean refresh NAME_OR_ID` renews a valid session and syncs its local files. Run `node scripts/paean_tts.mjs credentials` to inspect the source, field name, presence and expiry of credentials without exposing values. The helper tries `PAEAN_AUTH_TOKEN`, then `PAEAN_TOKEN`, then `~/.paean/credentials.json` (fields `paean_token` or `token`), then `~/.zero/credentials.json` (field `token`). To select a particular file, use `--credentials FILE --token-field FIELD`.
2. Run `node scripts/paean_tts.mjs status` for the live voice list. This read-only check needs no login. Stop if `configured: false`. A value of `true` means the server has a DashScope key configured. Synthesis also depends on account access and the upstream service. For an expired managed session, sign in again with `paean login`. For an explicit credential, update its source.
3. Choose the requested voice from the live list and copy its exact ID, including any period. The service default is `longanhuan_v3.1` on `qwen-audio-3.1-tts-flash`. Selecting a legacy voice such as `Cherry` or `Chelsie` uses `qwen3-tts-flash`. Compare a short line if the choice matters.
4. Prepare a UTF-8 text file, preview the request and then synthesize.

   ```sh
   node scripts/paean_tts.mjs synthesize --text-file /path/to/vo.txt --voice longanhuan_v3.1 --out /path/to/voice-output --dry-run
   node scripts/paean_tts.mjs synthesize --text-file /path/to/vo.txt --voice longanhuan_v3.1 --out /path/to/voice-output
   ```

5. For multiple segments, language changes, error handling or integration, read the [API and production guide](references/api-and-production.md). Split longer scripts at meaningful phrases and shot changes.
6. Verify that the file decodes, measure its duration and listen for pacing and pronunciation of names. Deliver playable audio or a listening page. If nobody has listened yet, record that and leave subjective audio approval open.

## Match speech to picture

The CLI sends `text` and `voice`. The server resolves the model from the voice. Keep stage directions out of spoken text. The helper applies `--speed` locally with FFmpeg's `atempo`, preserving pitch and keeping the recording at its original speed in a separate file.

```sh
node scripts/paean_tts.mjs synthesize --text-file /path/to/vo.txt --voice Chelsie --speed 1.18 --out /path/to/voice-output
```

Reuse the output directory for the same text and voice. A speed change reuses the verified original recording. Choose a new directory or segment ID for different text or a different voice.

For a faster read, audition 1.1–1.2× and adjust against the measured duration. Keep a consistent pace within a language or segment. Preserve breathing room and adjust the voiceover start when a line runs long. Get permission for script or picture changes. For a requested final mix or MP4, keep separate voice, music and picture sources. Check loudness, peaks, word endings and synchronization in the mixed file.

## Resume and handle failures

The CLI never retries a POST automatically. Stop on 401/403 so the creator can resolve login or permissions. Respect rate limits on 429. For a 5xx or network failure, try at most one single-segment resume, then report persistent failure. A lost response may follow successful remote generation, so resubmitting can incur another charge.

The CLI skips a completed segment only when the request, WAV and SHA-256 match. It stops on conflicts or unknown files and preserves existing output. Audio downloads never carry the Paean JWT to storage hosts.

## Use an installed offline engine

When the cloud returns an error such as `500`, the work is offline or the user wants to avoid cloud charges, use an available local neural engine. Keep this fallback local. Do not switch to a paid Vertex AI or `gcloud` endpoint, macOS `say -v Tingting` or Siri. Use the bundled `scripts/free-tts.mjs`, or an already-installed `~/.local/bin/free-tts` or project `tools/free-tts.mjs` wrapper.

```sh
node scripts/free-tts.mjs --list
```

- **Qwen3 on Apple Silicon.** The preferred local engine is `mlx-community/Qwen3-TTS-12Hz-1.7B-CustomVoice-bf16` with MLX and `mlx-audio`. Available voices include `serena` (warm narrator), `vivian` (bright), `uncle_fu` (mature), `ryan` (energetic), `aiden` (gentle), `ono_anna` and `sohee` (soft), `eric` (Sichuanese) and `dylan` (Beijing dialect). Use `--instruct` for delivery. A manifest lets all segments share one model load.
- **Kokoro ONNX.** The smaller `Kokoro-82M v1.1-zh` installation listed 103 voices, including 45 Chinese male voices (`zm_009..zm_100`), 55 Chinese female voices (`zf_001..zf_099`) and three English voices. The local wrapper outputs 24 kHz audio. Check the list on the creation machine.
- **Local executables.** `~/.local/bin/qwen3-tts` uses the Python environment containing `mlx-audio` and the locally cached Qwen model. Its options include `--voice`, `--instruct`, `--lang`, `--speed` and `--manifest`. The documented Kokoro setup uses `~/.local/bin/kokoro-tts`, a Python 3.12 environment at `~/.local/share/kokoro-env` and `~/.local/share/kokoro-models/kokoro-v1.1-zh.onnx`.

These examples render Mandarin narration, a batch from a manifest and a short line with Kokoro.

```sh
node scripts/free-tts.mjs --engine qwen3 --voice serena --instruct "Use a warm, calm storytelling voice" --speed 1.05 --text "跟随纸飞机寻找线索。" --out /path/to/out.wav
node scripts/free-tts.mjs --engine qwen3 --voice serena --instruct "Clear, natural narration" --manifest /path/to/segments.json --out /path/to/audio-dir
node scripts/free-tts.mjs --engine kokoro --voice zm_010 --speed 1.05 --text "选择你的武将，开始新的冒险。" --out /path/to/out.wav
```

## Share and test

Distribute the complete `paean-tts/` directory or ZIP. Leave credentials, generated audio and task output out of the skill. Recipients use their own Paean login. Install the appropriate edition under `~/.claude/skills/`, `~/.zero/skills/` or `~/.agents/skills/`, or refresh an existing Codex installation at `~/.codex/skills/`. A client can also read this file directly. Invoke the `paean-tts` skill from a session that discovers it.

Run the offline self-test from the skill directory. It uses fixtures and makes no paid requests.

```sh
node --test scripts/paean_tts.test.mjs
```
