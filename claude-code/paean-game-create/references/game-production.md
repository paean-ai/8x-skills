# Building a playable Paean game

## Start with a production brief

When the user wants to pick an idea from the live community Wish List (`许愿单`) or fulfill a
specific wish `hashKey`, use `paean-wishes` first (`wishes.mjs pull --unfulfilled` then
`wishes.mjs prepare <hashKey> --dir <game-dir>`) so `WISH.md` informs the brief and
`clide.json.wish` automatically links the release when published via `paean-publish`.

Before implementation, establish the game's fantasy, core loop, input model, session length,
progression, fail/win states, portrait and landscape adaptation, art pipeline, and performance
budget. Make reasonable creative decisions when the user leaves these open. Prefer an original
direction; when references are supplied, extract principles and produce a more resolved result
rather than a close copy.

Use the [production standard](production-standard.md) section for the feature being built.
Start with product coherence and the release acceptance matrix to identify required deliverables.
Read the detailed guidance for the selected renderer, host and features as they become relevant.
When speech serves the game, follow the [speech and narration workflow](../SKILL.md#speech-and-narration-with-paean-tts).

## Required project shape

Create each game in its own deployable directory. The directory must contain everything needed at
runtime and must not import code or assets from a parent, sibling, remix-source, CDN, or other
external location.

- Top-level `index.html` is the runtime entry and works from a static HTTP server without a build.
- Ship a top-level `README.md` with the reviewed English release title and a standalone,
  plain-text player description immediately below it, even when publishing is not requested.
  This is a creation deliverable, not a task to leave for the publisher; see the [release copy checks](game-validation.md#prepare-the-works-release-copy).
- Implementation is browser JavaScript, HTML, and CSS only: no TypeScript and no Vite/build-only
  source whose usable result exists only in `dist/`.
- Split gameplay, rendering, input, audio, data, level, character, monster, and ability definitions
  into focused files when that improves extension. Keep individual source files compact enough to
  review and iterate; do not replace useful boundaries with one monolithic file.
- Bundle required runtimes and assets inside the game directory. Prefer procedural/vector assets
  when they genuinely meet the visual bar, not merely to avoid making art.
- Put `<!-- Copyright (c) 2026 paean.ai and the game's creator(s). -->` immediately after the
  opening `<head>` tag.
- Ship top-level `favicon.svg`, an exactly 800×400 `banner.jpg`, and an exactly 512×512
  `icon.jpg` (the square tile used by the library, home-screen shortcuts and native grids);
  follow the production standard's banner-production workflow rather than treating any of them
  as a placeholder. The icon is a composed square crop of the same art direction, not the
  banner squashed.
- Use English as the primary and fallback language unless the user requests otherwise. Route all
  player-facing copy through a central locale catalog and translation function; do not scatter
  display strings through gameplay, UI, or canvas-rendering logic. Define locale configuration so a
  new language can be added as a resource without changing mechanics. Design text containers for
  expansion, wrapping, suitable fonts, and future RTL direction. Additional translations are not
  required unless requested. Minimize copy through clear, authored icons and spatial feedback.

During the production brief, inspect the current `paean-sdk` skill's capability router and read
only the IAP, IAA, Net, Rank, or AI design guides that fit the game. Record player benefit, entry
point, API/scope, state/recovery, and verification for selected features. Prefer documented Paean
SDK capabilities over bespoke third-party services when they
fit the work: cloud save, shared leaderboards, shared app data, paid apps / durable products
(`access.*`), in-app purchases and tips, rewarded ads, online rooms, AI, and share are all
documented in the current SDK (1.10). Do not add platform features as checkboxes, invent APIs, or
let consent/monetization interrupt attract mode or core play. Keep graceful local fallback where
applicable, and obtain user approval before enabling monetization.

For the 8x / Paean build, every game ships the paid-app gate whether or not it is sold: the first intentional tap that
would start a real run calls `PaeanSDK.access.require()` (or the reference module's
`platform.requireAccess()`) and only starts the run when it resolves `unlocked: true`. Free
apps resolve instantly with no UI; a paid listing (declared later with `paean-publish
--price`) then works without touching the code. On `unlocked: false` the game stays in its
demo with the entry point visible and, when `status.shellUrl` is set and `hosted` is false,
offers "Open on 8x.gg" via `access.openShell()`. Never call the gate at boot or during the
attract loop. Prove it with the mock host (`paean-sdk/reference/mock-bridge.js`,
`{ access: { model: 'paid' } }` and `{ …, decline: true }`).

Use `paean-publish` only after the game passes this skill's release checks and the user
authorizes the public destination.

## Implement through complete playable slices

Build the smallest full loop first: launch/attract state, start, meaningful play, feedback,
success/failure, restart, and persistence where applicable. Then deepen content and presentation.
Every mechanic needs readable anticipation, action, impact, recovery, and feedback. Tune touch
targets, difficulty, camera, hit feedback, transitions, pause/resume, and audio as one system.

After essential assets finish loading, automatically enter a clean arcade-style attract mode with
no start input required. Immediately stage a deterministic highlight of the core mechanic with no
gameplay HUD, menus, controls, consent prompts, or platform UI. Let the scene read fully UI-free
before any optional restrained `DEMO · TAP TO PLAY` cue fades in. The first intentional touch/click
stops every demo process, reveals only essential play UI, and enters a deterministic fresh run.

For a RedNote build with an optional creator invitation, keep the game's own start or resume
control reachable. If the invitation appears during play, the first move or pickup outside the
card should both dismiss it and perform that action once. Keep follow and tip entries available
from the in-game menu. Close the game's overlay on activation so returning from the native panel
leaves the next move available even if the host never sends a callback. Run the applicable
[first-input and native-return checks on the final ZIP](../../paean-convert-to-rednote/reference/optional-entry.md#retest-before-submitting-for-review).

## Keep the UI compact and clear

Give the playfield most of the screen and keep gameplay-critical action unobscured. Show only
decision-relevant status and immediate controls during play; put occasional actions in a compact
menu or contextual panel. Use a clear primary action, concise labels, and recognizable authored
icons. Avoid oversized headers, stacked status cards, persistent tutorial paragraphs, and decorative
panels that consume scarce screen space.

Optimize the smallest supported screen first. Reduce panel chrome, spacing, and secondary detail
before reducing text legibility or touch target size. Reflow by available width and height, including
short landscape viewports; do not uniformly scale down a desktop UI. Follow the production standard's
UI and responsive-composition checks for small-screen controls, text, overlays, and visual hierarchy.

## Mobile, desktop, and runtime behavior

Read [interaction ownership and event reliability](input-reliability.md) when implementing
entry, menus or controls. A physical gesture has one owner and commits once: Pointer/Touch/Mouse
fallbacks share state, cancellation does not submit, menu scrolling does not control the game,
and a movement stick does not also rotate the camera. Preserve native keyboard/button behavior;
optional audio cannot block entry. Verify these outcomes in the complete work, including host
preview event translations, rather than assuming Pointer Events alone cover every environment.

For every original work and remix, aim for a complete, comfortable experience in both portrait and
landscape. Design mobile/touch first and recompose the camera, playfield, HUD, and controls for the
available width and height rather than merely shrinking or rotating them. Do not make rotation a
prerequisite for play or use an orientation lock or blocking "rotate device" screen as a substitute
for adaptation. When a mechanic favors one aspect ratio, preserve its logical playfield with an
adaptive camera or a fitted frame and reflow the surrounding UI. Adapt across narrow and short
phones, tablets in both orientations, and desktop resolutions. Prevent document scrolling,
overscroll, accidental selection, and canvas drag. Respect safe areas and Paean host
chrome. On desktop, compose the playfield intentionally—usually a centered game frame with a
suitable `max-width`, while backgrounds can extend to the viewport. Never stretch portrait
gameplay into a loose full-width desktop layout.

Pause or safely throttle when hidden. Handle resize, orientation change, pointer cancellation,
audio unlock, and restart without corrupting game state. Changing orientation during attract mode,
play, pause, or results must preserve the current state and keep controls reachable and correctly
mapped to the resized playfield. Keep startup and total transfer small; prefer compact MIDI/WebAudio
sequencing and a restrained reusable sound bank when audio adds value.

Before delivery, run the [shared validation workflow](game-validation.md).
