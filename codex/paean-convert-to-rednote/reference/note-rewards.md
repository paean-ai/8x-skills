# Create RedNote posts and handle optional in-game rewards

Applicable when: users want to redesign a small number of Paean IAA reward points, or some IAP item acquisition methods, as RedNote note sharing. **This is a per-work experimental direction, not a commercialization alternative enabled by default for all works.**

## Official basis and scope (verified 2026-11-02)

- Official build skill: [minitool-zip-builder 1.9.0-beta.20261023.1](https://fe-static.xhscdn.com/minitool/test/20261023/dist/minitool-zip-builder-1.9.0-beta.20261023.1.skill) and official CLI management skill [redapp-cli](https://fe-video-qc.xhscdn.com/fe-platform-file/104101b8326rqruuj5006b6titltg00000000038l066g4). Install to the skill directory per the user's client, read the bundled `references/js-api.md` and `references/mini-tool-manifest.md`, then fetch the [current mini-tool documentation](https://miniapp-sandbox.xiaohongshu.com/minitool/doc). Bundled content is for comparison; the online contract determines available capabilities; for later versions, choose based on the complete passphrase on the upload page at that time.
- `window.xhs.miniTool.postNote` supports three note types:
  1. `pageType: 'video_publish'` + `mediaInfo: { video_resources: { video_url: videoFilePath, cover_url?: coverFilePath } }` (use `writeTempFile` to write `data:video/mp4;base64,...` to a local temporary path; once `video_publish` has been called, it is strictly forbidden to call `photo_publish` after `postNote` times out at `catch` to override the native editor);
  2. `pageType: 'slides_edit'` (client 9.43+ live photo note) + `mediaInfo: { live_photo_sources: [{ url: coverFilePath, video_url: videoFilePath }] }`;
  3. `pageType: 'photo_publish'` + `mediaInfo: { image_resources: [{ url: coverFilePath || coverDataUrl }] }`。
- `window.xhs.miniTool.postNote` can open the native editor with media, title, and body; the user may modify or cancel. There is no documented "forwarding completion verification", "final publish success query", or transaction receipt interface.
- `postNote:ok` only indicates that the publish page was invoked and that the user tapped publish; **it does not prove that the note ultimately passed review, remains visible, or that a real payment occurred**. Do not use it to promise strongly consistent benefits.
- **Being technically callable does not mean the reward design is approved.** In this pass we found no current dedicated rule sufficient to confirm that all mini-tools may adopt "publish in exchange for items". A single game screenshot cannot prove universal permission; nor should expired mini-program specifications or advertising material rules be treated as current mini-tool rules. The deliverable must state the trial scope and the items pending platform confirmation, and keep a build switch for the pure sharing mode.

## Migration from the Paean design

| Original design | Optional RedNote design | Boundaries preserved |
|---|---|---|
| IAA voluntary revival, prompts, small settlement rewards | Preview the real battle report at a natural pause point; after the player actively publishes a note, grant one small reward | Keep decline, free continue/restart; never auto-invoke during demo, loading, or combat |
| IAP small consumables, extra decorations | Changed per user intent to in-session acquisition, coin exchange, or experimental sharing rewards | Disclose the new acquisition method; do not fake payment/ad completion, and do not automatically replace all items with sharing |
| Paid entry points, permanent expansions, real-currency goods | Design a separately authorized local version | `postNote` cannot replace a payment receipt; do not bypass the original author's license, and do not strip existing free/already-owned benefits |

First check whether the game already offers free revival or fully unlocked cosmetics. Do not re-lock them in order to add a new sharing entry point. Rewards should prefer low value, non-tradable, revocable/in-session use; clearly state the amount, cap, valid scope, and the gameplay path that does not require sharing. When no suitable reward point exists, do battle-report sharing only.

## Parameters and content

```js
const api = window.xhs && window.xhs.miniTool;
// The user has previewed and actively tapped "Edit and publish note"; the snapshot is the real frame from this session.
const result = await api.postNote({
  title: '我的这一局',                 // At most 20 characters
  content: textWithOptionalTopics,    // At most 1000 characters
  pageType: 'photo_publish',
  mediaInfo: { image_resources: [{ url: snapshot }] },
});
// The reward must also check the current context, that it has not been cancelled, the quota, and duplicate prevention — not just this field.
const publishPressed = result && result.errMsg === 'postNote:ok';
```

- The example above uses the Promise form and does not mix `success` / `fail` / `complete`; once any callback is passed, the return value is `undefined`. Synchronous exceptions, rejections, empty results, and non-Promise exception implementations must not be treated as success.
- Media is required; image-text posts use 1–18 images, from local artifacts or `data:` images. For larger images, call `writeTempFile({data})` first; use the temporary handle immediately and do not store it as an archive. For WebGL screenshots, render synchronously first, then read the Canvas; limit pixel count and file size to prevent black images, capturing the wrong scene, and main-thread stalls.
- The title, body, and images must correspond to real gameplay and results; do not fabricate records and do not read private content. Preview first, then hand off to the native editor; do not perform the final publish action on behalf of the player.
- A brand topic specified by the user may be used as **editable body text**: `#Paean #PaeanAI #8x #8xgg #游戏中文名`. Choose it according to the game theme; do not pile up unrelated tags. The current contract has no `topics` / `topicIds` parameter; do not invent fields, and do not promise that the text automatically becomes a linked topic.
- `saveImageToPhotosAlbum` only saves the image; `routed` in `interactionOpenApi` only opens the comment section and closes the mini-tool. Neither is proof of completing a note/comment publication.

## Rewards and Return States

Separate screenshots, native interactions, and game rewards; share one reward-application entry point, with the source marked as `note-participation`, and do not write it as IAP or IAA success.

1. Freeze the current game/level object, reward type, quantity, and claim intent. Limit to one in-flight request; rapid repeated taps produce only one call.
2. Pause pausable gameplay before the active operation and clear the joystick/buttons. After returning, still stop at an explicit "Continue" entry point; do not rely on audio resuming successfully.
3. Apply the reward only once when `postNote:ok` is explicit, the context is still valid, it has not been revoked, and it has not been claimed. Opening the editor, losing focus, returning to the page, or waiting long enough does not count as success.
4. Do not grant rewards on failure, cancellation, timeout, or unknown results, and allow closing/continuing the game. After canceling the wait or restarting/switching sessions, old callbacks are invalid; timeout callbacks are also invalid. Do not automatically retry native publishing.
5. In-session rewards may be bound only to the current match object, become invalid when leaving the session, and state this explicitly; there is no need to introduce a paid inventory for this. Items used across sessions require placing the quota/claim intent and inventory in the same native save record, handling write failures and recovery; storage can be cleared and is not an anti-cheat credential. Do not claim that the offline version can provide non-repeatable claims or cross-device transaction consistency.
6. When there is no SDK or the method is missing, state that the RedNote client is required; preview/free gameplay may be retained; do not use mock reward granting from the online package.

## Verification and Delivery

Test the final ZIP's fresh-save normal entry point, and the real mouse simulating phone and touch-screen paths: preview, cancel, confirm, resume operations after exit, and buttons on short screens and virtual landscape must not be covered by the host. Use an isolated mock to cover explicit success, user cancellation, failure, synchronous throw, missing method, empty/unknown result, double-click, second claim in the same session, timeout, late arrival after canceling the wait, late arrival after leaving the session, and resource generation failure; when persistent rewards are involved, add save rejection and restart recovery.

The mock only proves the local state machine, not platform publishing/review or real iOS lifecycle. Deliver the test package and toggle instructions, and list opening the editor, canceling, clicking the publish callback, and resume-after-return on the Creator Services platform simulator, Android, and iOS physical devices as pending real-device testing. Publishing public posts must be explicitly authorized by the user; do not automatically post for QA.
