# Paean TTS: API and Production Details

## Verified API behavior

The public status endpoint reports the current voices and model families. Check it before choosing a voice. The following contract reflects the December 2026 status response and the corresponding `zero-api` routes.

| Method and route | Authentication | Input / output |
|---|---|---|
| `GET https://api.paean.ai/dashscope/status` | None | `data.configured` and the `data.services.tts` fields `defaultModel`, `defaultVoice`, `models`, `voices` and `voicesByModel` |
| `POST https://api.paean.ai/dashscope/tts` | `Authorization: Bearer <local Paean JWT>` | JSON `{text, voice?, model?}`. On success, `data` contains `audioUrl`, `requestId`, `textLength`, `voice` and the resolved `model` |

The Bearer token here is the caller's own **Paean JWT**, not a DashScope key, a public application identifier, or a shared token that can be distributed along with the work. First comply with the [security requirements in SKILL.md](../SKILL.md#protect-account-jwts). The JWT may only be loaded in-process by a local script; do not concatenate a real Authorization string in the terminal, and do not print request context via `curl -v` or raw fetch/axios exceptions. Static works must not call these REST endpoints directly with a JWT; at runtime, use the player host's SDK authorization.

| Voice passed to the CLI | Model selected by the server |
|---|---|
| `longanhuan_v3.1` (default), `longanlingxin_v3.1`, `longanfengyue_v3.1`, `xunanchuan_v3.1` | `qwen-audio-3.1-tts-flash` |
| `Cherry`, `Serena`, `Ethan`, `Chelsie` | `qwen3-tts-flash` |

The CLI requires a voice and sends only `text` and `voice`. The regular API also accepts an explicit model. For example, `qwen-audio-3.1-tts-plus` accepts the four v3.1 voices. Requests that omit both model and voice use the default Flash model and `longanhuan_v3.1`. See `src/config/dashscope-tts.config.ts` and `src/routes/dashscope.routes.ts` in `zero-api` for model resolution and response fields.

The same repository also has `/dashscope/tts-cached` (which accepts `text/voice/lang/model`) and a cache lookup, but this helper only uses the one-off regular endpoint above: the public phrase cache is not the default solution for long narration, cache keys are shared across users, and `lang` is used as the cache key in the inspected cache implementation and is not passed through as a generation language control. Do not silently switch to the cache route just to pick a new model. The inspected regular route does not expose speed, emotion instructions, or voice cloning.

### Distinguish APIs by use case

| Use case | Endpoint and contract |
|---|---|
| Creating fixed lines / one-off narration | The `/dashscope/tts` above; this helper saves the audio and reuses it via a local digest |
| Public high-frequency phrases for backend integration | `POST /dashscope/tts-cached`, JWT, `{text, voice?, lang?, model?}`; the response `data` contains `audioUrl/cacheHit/hash/expiresAt`. `GET /dashscope/tts-cached/lookup` accepts the same query fields, the response is `data.found`, and it does not synthesize on a miss. The cache is not isolated per user; do not use it for personal information or private lines |
| Existing OpenAI-compatible backend client | `POST /v1/audio/speech`, Bearer JWT or a platform-supported API key, `{input, voice, model?}`; `input` is capped at 4096 characters, returns audio bytes directly, save per `Content-Type`, and do not parse it as JSON. The model field defaults to `tts-1`, but the inspected implementation still calls the Qwen engine, so you cannot claim the model has changed on this basis |
| Runtime narration for 8x works | Via the Paean Web SDK `ai.tts()`, with the host proxying login and permissions; do not put the REST routes above or a creator token into a static web page |

The compatibility route goes through quota/billing middleware and attempts to save the audio and input text to the user's asset library. Do not switch endpoints on your own for ordinary narration; its return format, quota, and save behavior differ from the regular route. The inspected implementation does not handle `speed`, `response_format`, or `instructions`, so you cannot treat an OpenAI client accepting these fields as Paean supporting them. The cross-check entry points are `src/routes/audio.routes.ts` and `src/routes/index.ts`.

Audio is typically mono, 24 kHz PCM WAV. Qwen-Audio 3.1 can return a streaming WAV with placeholder lengths for both the RIFF container and its data chunk. When the helper recognizes this pair, it fills in the lengths from the completed download before saving the file. The PCM samples stay unchanged. Upstream URLs expire, so save the audio promptly after generation; do not treat a temporary URL as a permanent deliverable, and do not write signatures into logs. If the API has already returned locally usable media, deliver that file directly and do not regenerate it.

## Select credentials

For local sessions use `paean login`, `paean list`, `paean use NAME_OR_ID` and `paean refresh NAME_OR_ID` from `@paean-ai/paean-cli` 0.2.0 or later. TTS reads the selected credential on each invocation. The helper's `credentials` command is an offline inventory and never renews sessions.

The helper supports the `PAEAN_AUTH_TOKEN` environment variable (preferred) and the compatible name `PAEAN_TOKEN`, or the following fixed fields (only these locations are scanned; the entire user directory is not searched recursively):

- `~/.paean/credentials.json`: `paean_token`, then `token`.
- `~/.zero/credentials.json`：`token`。
- Custom file: `--credentials /path/to/credentials.json --token-field token`.

An explicit credentials file takes precedence over environment variables. Auto-discovery picks the first value that is non-empty and not detected as expired; the local check of the JWT exp claim is only a pre-check and does not verify signature or revocation status — the server has the final say. Once a request is rejected with 401/403, do not keep trying with other credentials. When an environment variable is empty or expired, report an error explicitly; do not silently switch identity. The check command outputs only the source, field, present, and expired — never claims or the token.

## Long narration and batch synthesis

The current status response omits `maxTokens`, which the CLI displays as `null`. The former value of 512 tokens applied to the old status response. Split long scripts at sentence or shot boundaries, usually one to three sentences per segment. If the service rejects the length, shorten the affected segment. Preserve the spelling of multilingual brand names and record any user-approved pronunciation adjustments.

Create a JSON in the task directory:

```json
{
  "segments": [
    { "id": "zh-01", "voice": "longanhuan_v3.1", "text": "让想法成为可以体验的作品。" },
    { "id": "en-01", "voice": "Chelsie", "text": "Turn your idea into something playable." }
  ]
}
```

```sh
node scripts/paean_tts.mjs synthesize --manifest /path/to/segments.json --out /path/to/audio --dry-run
node scripts/paean_tts.mjs synthesize --manifest /path/to/segments.json --out /path/to/audio --speed 1.18
```

Each output id may only contain letters, digits, hyphens, and underscores; it must be unique and must not be a path. In single-text mode the id is fixed as `speech`; use different output directories for different texts. In batch processing, write voice explicitly for every segment — do not auto-guess the voice from the language. Use the same post-processing gain for the whole batch; when Chinese and English require different gains, split into two manifests with separate output directories.

Outputs: `ID.raw.wav`, `ID.receipt.json`, and `ID.speed-X.wav` when the gain is not 1×. The receipt stores only the request summary, voice, character count, file names, audio digest, and measurement results; no JWT, identity information, or signed URLs. The user's text stays in its own source txt/manifest; the receipt does not duplicate the full text.

If the raw WAV has been saved but processing failed, run the same command again to continue from the raw WAV — no charge for regeneration. If there are legacy files that cannot be verified, stop: inspect them first or choose a new directory; do not clean up files automatically. When sharing this skill, do not bundle these artifacts into the archive.

The output directory contains `.paean-tts.lock` to prevent duplicate concurrent invocations of the same batch. If a process is force-killed and leaves a lock behind, first confirm that no generation process is still running, then have the user/agent handle that exact lock file; do not automatically delete the lock, delete the output directory, or switch directories to regenerate the whole batch.

## Errors and retry limits

| Result | Action |
|---|---|
| No credentials / expired | Run `paean login` for a managed account or replace the explicit credential. Keep the token private. |
| 401 / 403 | Stop and report a login or permission problem; do not switch to another account to try. |
| 400 / 413 | Check text, voice, and segment length; do not retry the same bad input. |
| 429 | Stop the batch; after the platform allows it, the user/task decides whether to continue — do not hammer retries concurrently. |
| 5xx / network failure | Manually retry at most once, only for segments that did not complete; the request may already have been billed. |
| Unexpected media domain / redirect | Stop, verify the domain the platform actually returns, then adjust the allowlist; do not follow without the JWT. |
| File digest mismatch / id conflict | Keep all files and investigate, or use a new directory; do not overwrite. |

In October 2026, the old upstream model `qwen-tts` returned HTTP 404 (`InvalidParameter: Model not exist`) and the regular Paean route returned HTTP 500 to callers. The current backend maps that model name to `qwen3-tts-flash`. A new HTTP 500 requires its own diagnosis. Check the server's upstream error code for the failed request.

The script pins the official Paean API origin. Only verified Alibaba OSS and Google Cloud Storage hosts can serve media over HTTPS. A legacy Alibaba HTTP URL is upgraded to HTTPS only when its host matches the allowlist. Requests have timeouts and size limits, reject redirects, and omit authorization headers for media downloads.

## Verify the audio

At speed 1 the CLI saves the original audio. For other speeds, it uses local `ffmpeg` and the `atempo` filter to preserve pitch. Choose any further production steps for the task: trimming pauses, denoising, editing shots, adding music or re-encoding the video.

Use `ffprobe` to inspect duration, channels and sample rate. Use `ffmpeg -v error -i FILE -f null -` to check that the full file decodes. Listen for accent, pronunciation of names and intonation. Lower background music under speech and preserve the ends of words. Choose a loudness target for the actual delivery format. The API does not mandate a LUFS value.
