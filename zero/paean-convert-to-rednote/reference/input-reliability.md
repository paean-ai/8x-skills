# Diagnose and verify RedNote input problems

For converting games and fixing "button cannot be clicked / joystick stuck / demo cannot be entered". The following comes from actual conversion and rework experience, not speculation about platform rejection reasons, and it is not an input framework that every work must follow. Utility tools are verified by input, result, and reset, and a game joystick should not be forced onto them. Only modify legacy works when the current task involves them.

## Identify where input fails

An audit template cannot locate the root cause. Start by unzipping and running the final ZIP, and record startup exceptions, screen state, event sequence, input values, and the player's world coordinates; narrow the scope along this chain:

1. **Startup**: whether the module finished executing and whether listeners are bound. WebGL, storage getter, or modern API errors can leave a page that renders but does not respond. Startup guards are only responsible for presenting the failure reason.
2. **Entry point and layout**: whether the demo actually exits, whether the HUD appears, whether a transparent layer/host blocks the hit point, and whether the menu still pauses input.
3. **Input**: which elements down/move/up reach, which event types they come from, who holds the current gesture, and when it is cleaned up.
4. **Gameplay**: the input has already changed correctly — is the character climbing, working, stunned, hitting a wall, or waiting for a countdown? Check the entry and exit conditions; do not turn every pause into a forced teleport.
5. **Simulation and performance**: whether the frame loop, dt, and enemy/projectile/effect cleanup are normal. If gesture values are valid but the world does not update, keep investigating the game logic or the load.

When you cannot reproduce it, report the conditions and coverage; you cannot rule out a narrow-screen input problem merely because a mouse can click on a wide screen. The automatic demo moving also does not prove that player control works.

## Known failures and fixes

| Symptom or misjudgment | Root cause | Fix principle |
|---|---|---|
| No joystick in the PC phone view | Using `pointer:coarse` / `maxTouchPoints` to decide control visibility | Decide the touch HUD according to the game layout; use the mouse crosshair/hover only according to the real pointer type; re-evaluate after the window or software screen rotation |
| Joystick is visible but cannot be dragged in the preview | Only listening to touch, or assuming the preview fully forwards Pointer Events | Hook up Pointer, independent Mouse/Touch, and the necessary hybrid event chain under the same holding state; first check the compatibility bridge that already exists |
| The second rapid drag fails | A global 800/1200 ms time window swallows both the compatibility trailing events and the new gesture | Correlate the same gesture by source, touch point, position, and lifecycle; a new real down is immediately usable, and the time window can only assist in identifying trailing events |
| Mouse released but still moving, or the next press doesn't register | up intercepted by an overlay, lost capture, focus loss, or orientation change not cleaned up | Listen for global release in the capture phase; handle up/cancel/lostpointercapture, blur, hidden, pause, and orientation change; `buttons=0` and the new primary pointer can recover a missed up |
| Two fingers fighting over control | All touch points share one global active, or any touchend resets it to zero | Each control has its own owner; inspect `changedTouches` one by one and release only the matching touch point; the second finger can use a separate action button |
| Joystick held at the edge but doesn't move; reverse drag is unsmooth | Origin moved to the fingertip on every press; displayed center and computed origin are separate | Compute within the visible base using the base center; allow a floating start outside the base, keeping display and computation consistent throughout the gesture |
| Directions reversed or positions jump after orientation change | Mixing physical/logical coordinates, applying rotation twice, or treating DPR as CSS scaling | Mouse, touch, and button/kiosk drag share a single inverse transform; layout, camera, and canvas size update in sync; clean up old gestures on orientation change |
| After the fix, one action fires twice | A mouse→touch bridge already exists, and a new set of listeners was added to the same control | Check all entry points, delegated listeners, and compatibility bridges; remove duplicate paths or narrow the old bridge's scope; confirm ownership per control |
| Tap on demo has no effect / one tap switches direction twice | Entry only handles touch; source determined by `event.detail`; up and click consumed redundantly | Verify with a real mouse, touchscreen, click-only, and compatibility tail events; direction keys only switch direction and must not also start the game/audio or un-pause |
| Sudden movement or skill cast after resuming from pause | Only joystick animation cleared; keyboard, action edge, and held button state still lingering | Clear the full input state when opening the panel, and explicitly define which resume actions are allowed during pause; resume from a released state |

Boundary in a real case: COLD GAS already has a mouse-to-touch bridge in addition to its legacy input class. A failure in the isolated input class does not prove the old full package lacks mouse support; when migrating to unified handling, match controls must exit the old bridge while other controls that still depend on it must keep it. Tiny Bistro, RUNEFALL, and racing-type works have different specific control structures and should not directly override the entire input class.

## Constraints to maintain during implementation

- Holding a control, a normal menu click, and a direction switch are not the same kind of action. When providing a click-only pulse for a held button, it must have a clear end and suppress the tail click of the same gesture; this throttling strategy must not be applied to all menu buttons.
- `setPointerCapture` may throw on synthetic events; capture is not the only move/up path. Listeners must be releasable, and re-entering the scene must not accumulate handlers.
- `Touch.target` may be missing; safely obtain the target first; when a fallback is needed, hit-test by client coordinates and do not access `target.closest` directly.
- `touch-action:none` and `preventDefault` are scoped to the gameplay control area; declare `passive:false` for listeners that need to prevent the default action. Preserve menu scrolling, button clicks, and text input.
- When a phone iframe is CSS-scaled, the parent page coordinates differ from the child page's client coordinates; the test driver is responsible for a single mapping, and the game applies one inverse transform based on its own stage. The iframe belongs only to the local test fixture and is not bundled into the mini-tool ZIP.

## Host placeholder and landscape/portrait layout

92px is a combined measurement from an early phone with a status bar and must not be treated as the top minimum for all viewports. Distinguish the system safe area, the actual host control rectangle, and game margins; add them only once. Prefer the `--safe-area-inset-*` injected by the simulator; otherwise read `env()`, falling back to 0 when unsupported.

Layout conventions adopted in this workspace: the physical portrait top budget is system top + 48px; in physical landscape when the host is on the left side, it becomes system left + 48px, or left + 86px if the direction buttons also occupy that sidebar; landscape top retains only system top. These are adjustable project parameters that must be revised based on actual host measurements, not official fixed dimensions. Do not turn the capsule's partial width into a blank band across the entire canvas.

Direction buttons are independent of the rotation stage, with an outer frame of 32×32 CSS px, example position `leftSafe+48, topSafe+10`. With zero safe area they sit next to the back button; when top=41, y=51. Software clockwise landscape maps physical top/right/bottom/left to logical left/top/right/bottom; counterclockwise uses the corresponding inverse mapping. Safe area changes after launch must also trigger an update; do not wait only for resize.

The default rectangle of `check-host-chrome.mjs` is only a configurable local simulation. Use `--viewport`, `--safe-area`, `--host-edge` or `--zones` to describe the measured host. Check the real overlay rectangle and control hit areas; do not break a correct layout just because the tool still follows old rules, and do not merely lower the threshold to make it turn green.

## Test the final ZIP

Record the ZIP SHA-256 and unzip that same package for testing; the delivered copy must be byte-identical. First use the real entry to exit the demo and start a round, then use the necessary state fixtures to isolate input defects. The `record=1` used for recording, manual frame stepping, or the pause-screenshot switch can freeze the loop: check these switches, and do not misjudge a test fixture's paused frame as the game being stuck.

| Environment/Action | Result that must be proven |
|---|---|
| Phone size (e.g. 390×844) `hasTouch:false,isMobile:false`, real mouse | Visible joystick/control buttons; can enter gameplay from the entry; holding produces player displacement in the correct direction, and releasing the input returns to zero |
| Same viewport CDP touch, physical device listed separately | The same operations work; two touch points can control the joystick and the action separately, and ending the second finger does not release the first |
| Portrait, software landscape, natural landscape | Logical size, orientation, control positions, and pause/resume are consistent, and real clicks work under the host mask |
| CSS-scaled phone iframe (e.g. 0.85×) | Still hits and drags correctly after accounting for the parent container offset, with immediate response at the visible base edges |
| At least 20 rounds of rapid alternating left/right press/drag/release | Does not swallow the next down, no cumulative offset; each round returns to zero, and the control world actually changes |
| Pure MouseEvent, pure TouchEvent, Pointer→Mouse continuation | Each and the mixed chain complete one gesture; a missing target or capture failure does not throw |
| Dragging out of the control, cancel, lost capture, re-press after a missing up, buttons=0 | State can be released or reacquired, never stuck forever |
| Opening the menu, losing focus, hiding, or rotating the screen while holding | Clean up all input; after resuming, re-operate with no leftover movement/skill |
| Demo exit, pause/back, key actions, and save-and-restart | Assert business state; do not only check that the box, joystick animation, hit, or screenshot changed |

World displacement must correlate with player input. Auto-advance, camera shake, enemy movement, particles, and joystick animations can all change the screenshot; if necessary, compare against a no-input baseline or verify turning per axis. Record test fixtures in functional testing and manual playthroughs separately.

## Report passed, failed and unverified checks

- A generic pointer probe is a clue about visibility/binding/on-screen reaction, and cannot prove player movement. An element not directly bound to mouse events may be handled by document delegation or an old bridge; "not seeing the control" may mean gameplay has not been entered yet. Keep the logs, then add project-specific state assertions.
- When the probe does not pass `--start`, an empty string must not directly `split().map(Number)`, otherwise the horizontal coordinate becomes 0 instead of the default centered value, and the entry may never have opened; validate both the default entry path and the explicit coordinate path.
- The old probe starts 6 environments in sequence, waits, then tests the response; fixed waiting alone takes about 50 seconds, so giving the whole flow a 45-second hard deadline terminates normal checks early. Use an explicit overall budget, and on timeout output unverified and close the browser it created; do not treat a timeout as a product defect or as a pass.
- Record failures, timeouts, and project-specific evidence for the general probe; do not delete unfavorable results. When correcting an erroneous test configuration, state the reason; never silently change assertions to mask real failures.
- Report static audits, ordinary browsers, bridge SDK simulation, the Creator Services platform simulator, and Android/iOS physical devices separately. Passing on modern Chromium does not equal Chrome61/GPU compatibility, nor does it equal platform review approval.

## Demo keeps playing; iOS tap does not enter (COLD GAS, 2026-10-17)

First inspect the actual final package; do not judge events as missing based on symptoms. In this case the old RedNote package only had a `click` entry; WebKit native touch actually received `pointerdown → touchstart → pointerup → touchend`, but the canvas never produced the subsequent `click`, so it kept playing the demo. The latest upstream uses a Pointer entry instead. Both should be tested with independent Touch / Mouse / click paths; do not generalize this into "iOS does not support Pointer".

- The entry commit executes exactly once: the same complete light tap may be completed by Pointer, Touch, or Mouse release, with a click-only fallback; cancel/drag must not enter by mistake. Record the page at start time, and do not mis-tap a new page when the screen has changed.
- Transitioning to the menu/gameplay state, cleaning up old input, and showing the new UI must complete first. Audio is an optional side effect; do not switch only after `await resume()`. Constructor, audio node initialization, synchronous exceptions, and Promise rejection/hang/no return value must never block the game.
- When part of an audio graph fails, release the nodes and scheduler owned by that module. An exclusive context may be closed; a context shared with modules such as background music should only have the faulty branch disconnected, so unrelated sounds do not fail together. Subsequent timers, SFX, and background restoration should also be fault-tolerant, keeping one diagnosable log entry and not repeating the error every frame.
- Swallow the compatibility trailing click for this entry by correlating source, position, and gesture (the host may also send `detail=0`), to prevent tapping through the new menu; the next real down immediately starts a new operation. Do not use a global cooldown to swallow consecutive clicks, and do not infer the input source solely from `event.detail`.
- From the final ZIP, verify in Chromium and WebKit respectively: native touch, real mouse at phone size, independent event families, and a scaled iframe; assert "demo → menu → new gesture → enter a round". The same path must still complete after fault injection into audio nodes, resume, and subsequent SFX/scheduler failures.

Local WebKit is locating evidence; it does not mean the iOS RedNote container has passed; platform simulator, Android/iOS QR-code scanning, and save restoration remain listed separately as measured results.

## Opening sound effect and shared context (SKYBREAKER / Notebook Breach, 2026-10-17)

The old SKYBREAKER package reproduced an unresponsive click-only entry under WebKit native touch; Notebook Breach's entry already includes a touch-release fallback and passes normal touch, but when an exception is injected into `createOscillator`, the opening cue sound from `createMatch()` still interrupts startup. Do not repeatedly modify the entry just because the symptom looks the same: trace through to scene creation, HUD display, and one frame of actual gameplay.

Isolate audio graph boundaries such as node creation, connection, and parameter updates; `ready` may only be set to true after the audio graph is complete. After a failure, disable only the faulty sound effect instance and clean up its nodes; do not close the AudioContext shared by the music module. Verify that ordinary sound effects still work, and that when nodes fail the HUD, movement, pause/resume, and restart are still displayed; subsequent SFX failures must also not terminate the main loop. Audio fault injection is deterministic code-path evidence and cannot replace root-cause confirmation on user devices.

## 2026-10-17 rework retrospective: a passing entry does not mean the feature is complete

Record verified paths separately: Cold Gas Racer / Skybreaker Action involve WebKit touch having no compatible click; Paper Breakthrough involves sound effect exceptions, Pointer→Mouse continuation, a 1500ms cooldown wrongly swallowing a new press, and joystick origin; Mist Sea Echo has a normal entry, but has camera leak, a single mouse misidentified as two fingers, camera failure after canceling one finger, and a pocket-watch cancel gesture committing by mistake. The same review template cannot lead to the same cause.

### Verification performed on every transition and rework

1. **Normal first use of the final package**: a new save, no `qa`/`record` or other step-skipping parameters, entering from the demo into the guide, menu, and first real gameplay, then going through pause/back/restart/save-restore restart. Cover at least once the first dialogue, story, tutorial, and their skip/complete exits. Isolated state fixtures may supplement this, but cannot replace it.
2. **Visible and reachable**: short screens (e.g., 320×568), common phone sizes, software landscape, natural landscape, and offset scaled previews. Before tapping, check physical boundaries and `elementFromPoint`, then tap natively and assert business state. Playwright locator auto-scroll, `force:true`, and DOM `.click()` cannot prove that a first-screen button is visible; for panels that require scrolling, actually scroll with the wheel/touch first and then verify. Key exits such as enter/close should remain within the visible area.
3. **Continuous control and cancellation**: real mouse, native touch screen, independent event families, and mixed chains; at least 20 rounds of continuous operation; missed up, `buttons=0`, lost capture, blur, and screen rotation must all recover. A single mouse may have only one association; a new down restores the old state and must not be treated as a second finger for zooming. After two fingers become one (test both up and cancel), the remaining finger must be able to keep dragging and must not misfire a tap.
4. **Cancellation is not submission**: a shared held handler must distinguish a normal release from a cancel. For controls such as a pocket-watch dial, slide-to-confirm, and drag-and-drop, blur/hidden/screen rotation/lostcapture only clean up — they must not purchase, switch scenes, or confirm a selection; a normal release still needs to submit exactly once.
5. **Functional results**: list the main interactive controls one by one and verify the actual results and exit paths. For 3D investigation titles, check the camera, zoom, object picking, time-period switching, dialogue skip/natural completion, profile pages, deduction records, settings, endings, and old save files; do not force a joystick onto joystick-free gameplay just to fit a template. Gameplay restrictions such as locks, insufficient resources, and collisions should have feedback, distinct from event failures.
6. **Evidence and boundaries**: keep the old ZIP SHA, same-condition regression showing old package failure/new package pass, event logs, and test fixture notes; re-test after packaging and verify the SHA of the copy to be uploaded. Simulated events are targeted evidence and are not equivalent to native touch; local WebKit is not equivalent to RedNote iOS field testing; a static audit is not equivalent to passing functional or platform review.

### The test itself must also be validated

- Use business state reached through no-skip parameters and the real entry point before making control assertions. If native touch movement falls back to the mouse in an environment that does not support CDP, label it explicitly; do not report it as a passing touch drag.
- For multi-finger fixtures, record `changedTouches`, `touches`, and `pointerId` event by event and verify that what is released is indeed the target touch point. Do not infer semantics from test driver parameter names.
- Do not infer the current weapon from `.last-child`, and do not send fake events to the screen rotation event that lack the business-required `detail`. First distinguish fixture configuration errors from product errors; keep the failures and the reasons for the fixes.
- If the first-run guide/dialogue was skipped by QA parameters, a normal-path regression must be added; if a button was clicked only after auto-scrolling, a short-screen reachability test must be added. Old tests turning green does not mean coverage has been filled in.


## Ordinary menus must also guard against missed triggers and duplicate submissions (Hall Pass II, 2026-10-17)

After the entry point and joystick pass, also exercise pause/resume, restart confirmation, settings, reward preview/cancel, and save restoration before launch. In this case the ordinary button only had click; under a WebKit native touch fixture with touchend preventing the compatible click, "Continue" was unresponsive. Reproducing under that condition is not the same as confirming the reviewer's device root cause.

- When a fallback is needed, handle Pointer/Touch/Mouse release and click-only within the same gesture state, and submit only on a normal release, with no drag, and when the physical hit is on the original button. Cancel, blur, scrolling, and screen rotation only clean up; do not run business logic separately on down and click, and do not run it an extra time via a synthetic click.
- The entry guard and the menu delegation must share trailing gesture information or have an explicit execution order, so that the compatibility mouseup after the entry point is released does not trigger the new menu first. Intercepting only the trailing click is not enough. The next real press must be usable immediately, with no global cooldown.
- Regress the full mixed chain Pointer→Touch→compatible Mouse→click, repeated release, trailing events after a page switch, and the next new gesture, and check business counters/toggle state over 20 consecutive runs in a real browser. Re-entering the page must not accumulate listeners.
- Inside menus/forms, the game input layer must not steal Space or arrow keys; if Escape cancels a confirmation dialog and then bubbles up to the pause handler, one key press cancels and then resumes — the event boundary must be made explicit.
- A pure Touch fixture must actually block the browser's native Pointer path; deleting window.PointerEvent alone is not enough. While advancing test frames on a normal URL, confirm that the production RAF is not started again.


## Preview event order and rotation scrolling (Hall Pass II, 2026-10-17)

The current public simulator receiver dispatches Touch first, then Pointer. Writing "native browsers usually deliver Pointer first" as the sole de-duplication order makes the Touch fallback create one ID first, and the later Pointer then take a second ID: the same drag becomes both the joystick and the camera at once, and actions such as pause may also fire twice. Reproduce it with the public receiver in an isolated iframe; this does not contradict the standalone mouse and standalone native touch screen passing.

- Both arrival orders are folded into the same logical gesture. If the bridge has already created the owner with Touch, the paired later-arriving Pointer should reuse that owner; a repeated down must not select the control role again. A genuine second finger must still be independent — do not crudely block Touch or all Pointers to fix this.
- The standalone joystick test asserts that position changes while yaw/pitch stay unchanged; the standalone view test asserts that direction changes while movement input is zero. The two-finger combination additionally checks independent release. Looking only at character movement will not reveal camera drift.
- Scrolling on the virtual rotation panel also requires one coordinate inverse transform. The host may call scrollBy using physical dx/dy after dispatching Touch; if the app handles logical axes itself, it should cancel the corresponding default behavior only within that scroll region, preventing the host from scrolling again. Preserve normal portrait, mouse wheel, form, and button behavior — do not globally replace scrollBy.
- Scroll verification adds continuous drags with slight horizontal/vertical offsets, verifying that the target axis is monotonic, the panel is not rebuilt or steals focus, buttons are not accidentally selected, and the user can still continue/go back after scrolling; also test that a single wheel increment is applied exactly once.
- Record the public receiver version/digest used, parent container scaling, and actual browser input; local reproduction does not equal being logged into the game creation platform or completing physical device verification. Historical coverage of Pointer→Touch tests alone does not count as coverage of Touch→Pointer.

## Unified implementation and standards review (2026-10-17, local regression completed)

Using [W3C Pointer Events](https://www.w3.org/TR/pointerevents3/), [native button keyboard behavior](https://www.w3.org/WAI/ARIA/apg/patterns/button/), and [touch-action](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/touch-action) as the baseline: normal browsers prioritize semantic button/click, continuous controls prioritize Pointer, and menus prioritize native scrolling. The ordering when Pointer and Touch coexist cannot be treated as a platform guarantee; RedNote's incomplete event stream is a separate host compatibility condition.

The implementation is divided into four responsibilities: source merging → touch-point/role assignment → commit or cancel → coordinate transform. This example unifies the demo entry, normal menu, save guide, and pause into the same release state machine, removing the original set of listeners duplicated at the entry; continuous movement/view/hold actions continue to use their respective owners and are not mixed with menu commits. After a screen switch, the trailing gesture is preserved, but release is still passed to cleanup logic; a new press is immediately usable. Keyboard keyup first releases the held state, then considers UI or defaultPrevented.

Real touch/stylus scrolling is left to the browser. In this example, pan-y on the rotation scroll area blocked scrolling during Chromium touch drags; after changing that area to touch-action:auto, the browser generates pointercancel and scrolls normally, and Touch events are not preventDefault'd. Mouse drags and host-composited touch go through logical coordinate adaptation and prevent the host's second scrollBy. The event isTrusted flag is used only to distinguish native from scripted scroll paths — not as a basis for permissions or reward issuance, and synthetic clicks are not globally rejected.

This example's 20261017.8 final offline package passed 212 local checks: 18 commit-state, 65 full-menu, 27 input, 80 companion/share-cancel/save, 12 public receiver cross-check, and 10 rotation-mouse and native-touch items. The actual receiver is runtime.d7bfde59ae7bf0ef29df700d7e99d60a04f1bd202bf9ab904f1aabd68fe5a376.js (published in miniapp-simulator); the extracted receiver SHA256 is 24c93a56132dd766ff8ac4a3deaaf8429acac0ea9f6a1c5da79e4cd22160fdba. This result proves this adaptation instance only — it is not a universal test-exempt template for all games/browsers; the real platform and devices still require separate verification.

## 2026-10-25 supplement: full page-button clickability, board piece-selection trailing events, short-screen modal dialogs, and platform capability preview fallback

In response to the review rejection — **"Mini-tool functional defect; possibly page buttons cannot be clicked; focus on investigating page functionality completeness"** (Pet Frenzy `Snout Riot` 20261025.2 retrospective), in addition to the startup chain and joystick, normal DOM buttons, board piece selection, level-select map, short-screen/landscape modal dialogs, and platform capability buttons (leaderboard, cloud backup, follow, share) must each be investigated against the following 7 root-cause categories:

1. **7 input modes for normal buttons and removal of the artificial cooldown window**:
   - Common legacy delegated-click pattern: only synthesize clicks for `pointerup (pointerType === 'touch')`, leave the mouse entirely to native `click`, and add a `280ms` global throttle cooldown.
   - **Defects**:
     - In previewers/containers that dispatch only `mousedown → mouseup` (without `click`) or only `pointerdown → pointerup (pointerType: 'mouse')` (without `click`), all buttons are completely unclickable;
     - Under `pointerdown (touch) → touchend` or `touchstart → pointerup` cross-sequences, if press and release only recognize the same event family, the release is discarded;
     - The `280ms` global cooldown directly swallows the player's second click when rapidly switching levels, switching leaderboard periods (all-time/monthly/weekly/daily), or rapid-firing skills;
     - `button:active { transform: translateY(1px) }` or child elements inside the button (`<span>`, `<b>`) will change the hit target between `down` and `up`.
   - **Fix specification**:
     - Adopt a **capture-phase unified release state machine**, covering 7 input streams at the same time: `mouse`, `touch`, `mouse-only` (without `click`), `touch-only` (without `PointerEvent` and without `click`), `pointer-only` (with `pointerType:'mouse'` and without `click`), `pointer-touch` (`pointerdown` → `touchend`), `touch-pointer` (`touchstart` → `pointerup`);
     - On a normal release, record a short-term trailing-event barrier (absorbing compatible `mouseup`/`touchend`/`click` events pointing to the same button within the following 450 ms to prevent double triggering), but **do not set a global cooldown window that blocks the next real `down`**;
     - Add `button > * { pointer-events: none; }` globally, and remove `button:active` displacement deformation, which causes edge misses or displacement-induced off-target taps.

2. **The board's "two-step tap-to-swap" is immediately cancelled by the compatible mouse trailing event**:
   - Match-3 / board games often support both "drag adjacent cells to swap" and "tap cell A to select it first, then tap cell B to swap".
   - **Defect**: When the board listens to `pointerdown/up`, `touchstart/end` and `mousedown/up` at the same time, a single touchscreen tap completes `handlePick(A)` selection in `pointerup`/`touchend`, and then the compatible `mousedown → mouseup` dispatched by the browser immediately calls `handlePick(A)` again, cancelling the just-selected piece on the spot! The symptom is "on touchscreens you can only drag; tapping a piece gives no response at all".
   - **Fix specification**: After the board handles `pointerdown/up` and `touchstart/end`, set a `boardTail` compatible-mouse blocking window for `450ms`, ignoring the synthesized `mousedown`/`mousemove`/`mouseup` that immediately follow.

3. **The demo page (Attract Screen) "Tap to play" must be tappable across the full screen**:
   - When the opening auto-demo layer shows "Tap to play / Click the screen to start", the event must not be attached only to the button at the bottom. Tapping any non-secondary-button area of `#app` (excluding follow, leaderboard, social dock, and rotate-toggle buttons) must be allowed to enter the game directly.

4. **Eliminate `disabled` dead-button traps in the level-select map and the leaderboard**:
   - **Level-select map**: When a new save unlocks only level 1 by default, if levels 2–20 on the map are all rendered as `disabled`, a reviewer opening the map sees a screen full of greyed-out locked dots that cannot be tapped, which is easily judged as "page buttons cannot be clicked"; the `<` previous-chapter button of chapter 1, if set to `disabled`, likewise looks like a dead button. Support cyclic switching at the start and end of a chapter (`<` / `>` are never disabled), and allow tapping any level node to enter the trial/challenge directly.
   - **"View leaderboard" entry, the home page "Follow creator", the pause page "Cloud backup", and the results page "Post a note / Save to album"**: In a review preview environment where the 9.51+ native whitelist has not been injected, or on a 0-score new save, it is **strictly forbidden to set these buttons to `disabled` or leave them unresponsive to clicks** (see [RedNote Platform Capabilities and Preview Fallback Guide](xhs-platform-apis.md)).

5. **Modal dialog buttons must be 100% visible in the first screen on short screens (`320×568`) and in landscape (`844×390`, virtual landscape)**:
   - **Defect**: The leaderboard dialog, the share/post-note preview dialog, and the pause menu have content that is too tall on `320×568` short screens or `844×390` landscape, causing the leaderboard page's back key, `#confirmPostNote`, and `#savePosterAlbum` at the bottom to be pushed out of the `.panel` visible area (`rect.bottom > viewport.height`), so they cannot be tapped without scrolling.
   - **Fix specification**:
     - The share preview dialog uses a compact side-by-side layout of "thumbnail poster on the left + copy input box on the right" (`.share-preview-wrap`);
     - The leaderboard list `#ranking` is set with a compact `max-height` independent inner scroll, ensuring the top branch-board/period tabs and the "Back" button at the bottom stay 100% within the first-screen viewport;
     - Change the pause menu `.menu-links` to a 2-column (3-column in landscape) compact CSS Grid (also avoids the Chrome 61 baseline warning triggered by `flex-wrap: wrap` + `gap`).

6. **The pitfall of JS reading the safe-area CSS variable `calc(...)` returning `NaN`**:
   - When `--top` / `--bottom` are defined as `calc(var(--xhs-safe-top, 0px) + 50px)`, executing `parseFloat(getComputedStyle(app).getPropertyValue('--top'))` in JS yields `NaN` (because `parseFloat("calc(...)")` is `NaN`)!
   - **Fix specification**: read properties whose values the browser has already computed into pixel values, such as `parseFloat(getComputedStyle(app).paddingTop)` and `parseFloat(getComputedStyle(app).paddingBottom)`.

7. **Scope and media-query pitfalls of virtual landscape (`virtual-landscape.js`)**:
   - If `orientationStage` only wraps `#app` while leaving `#overlay` (modal popups) and `#toast` outside, then when switching to virtual landscape the popups remain in portrait and lose the rotated `--xhs-safe-*` variables; you should configure `orientationStage: "wrap"` (wrapping `#app`, `#overlay`, and `#toast` together inside `[data-xhs-orientation-root]`) and add `[data-xhs-orientation-root]` to the CSS variable root selector.
   - `virtual-landscape.js` injects styles under software landscape by matching the `orientation: landscape` rule, but **does not** activate `@media (min-aspect-ratio: 11/10)`; therefore landscape layout rules must uniformly use `@media (orientation: landscape)`.

## 2026-10-29 addendum: real-hand 80–250ms press double-trigger, touch tap bleed-through when switching layers, panel entrance scale-animation misses, and 3D delayed startup (Class Moment `Kirin Hill High` v1.0.4 review-submission retrospective)

During the review submission of Class Moment (`Kirin Hill High`, `appId: <work-id>`), `1.0.1`–`1.0.3` were repeatedly rejected for **"mini-tool functional defect, possibly page buttons not clickable; focus on verifying page functionality completeness"**, while all early synthetic instantaneous-dispatch tests showed "0 errors, passed". By switching to Playwright's native `page.touchscreen.tap(x, y)` and `page.mouse.down() -> wait(120ms) -> page.mouse.up()` to simulate real-hand press durations, and injecting the official simulator bridge `official-input-bridge.js` for cross-reproduction, we located and fixed the following 6 root causes that made the physical device and the Web simulator behave differently (after the fixes, `1.0.4` passed review in one go):

1. **Real-hand press duration (`80–250ms`) and single-click double-fire caused by slow callbacks (Double-Fire)**:
   - **Defect 1 (short-timeout gesture reset)**: if the button's deduplication logic writes `if (!activeGesture || now - lastDownTime > 65) { activeGesture = true; firedInGesture = false; }` inside `begin()`, synthetic tests that synchronously dispatch `down -> up` within `0ms` will not expose the problem; but when **a real hand or a review script holds the button for `100–200ms` and then releases it**, `touchend`/`pointerup` fire the callback once first (#1), and then the compatibility `mousedown -> mouseup -> click` re-sent by the browser or the simulator bridge is treated as a "brand-new gesture" and activates again because `now - lastDownTime > 65`; if the cross-family ghost-click check is written as `lastTouchGhost.el !== el` (it only blocks clicks landing on other elements, not the same element), the same click triggers a second callback (#2)! For toggle-type buttons (pause/resume, open/close popup, sound on/off), firing twice in a row means the state instantly snaps back to its original value, which appears as "clicking the button does nothing".
   - **Defect 2 (callback duration exceeds the suppression window)**: if `suppressClickUntil = performance.now() + 80` is recorded **before** executing `handler(e)`, then when `handler(e)` synchronously runs heavy logic (e.g., generating a 720×960 share-poster Canvas or rebuilding the 3D scene, taking `90–150ms`), by the time `handler(e)` returns `suppressClickUntil` has already expired, and the queued native `click` immediately bleeds through and executes `handler(e)` a second time!
   - **Fix specification (complete single-gesture lifecycle `pressed` / `completed`)**:
     - All `pointerdown`, `touchstart`, and `mousedown` arriving within the same physical press cycle are merged into the same `pressed` object no matter how long the press lasts (from `0ms` to `2000ms+`), and are never reset because of `> 65ms`;
     - The first valid release event (`pointerup` / `touchend` / `mouseup`) consumes `pressed`, and `completed` is recorded with **dual timestamps before and after** executing `handler(e)` (`time: after`, `startedAt: before`), precisely absorbing the `mouseup` and `click` trailing the same gesture (a synthetic `mouseup`/`click` within `completed.clickConsumed = true` or `600ms` after touch);
     - When the next round of real `pointerdown` / `touchstart` / `mousedown` arrives, immediately open a new `pressed`, keeping a **0ms manual cooldown** so rapid taps never drop frames.

2. **Compatibility trailing-event bleed-through when opening/closing overlays on touchscreens (Touch Tap Bleed-Through)**:
   - **Defect**: in the mobile touch chain `pointerdown -> touchstart -> pointerup -> touchend -> click`, when tapping a top-bar button (e.g., `#btn-top-share`) immediately opens `#share-modal` at the `pointerup` stage and hides the top bar (`display: none`), the `touchend` and the compatibility `click` from the same fingertip have not yet been dispatched. The compatibility `click` that arrives afterwards lands on the same coordinates `(x, y)`, where the topmost element is now the just-expanded `.modal-wrap` mask layer, directly triggering the mask layer's `click` close logic — **the popup is closed by its own trailing `click` just 5ms after opening**! Likewise, when closing a popup on the attract page, after `pointerup` hides the popup, the trailing `click` bleeds through to the `canvas#view` underneath, causing an accidental game start at the moment the popup closes.
   - **Fix specification (three-layer tap-through prevention)**:
     - Calling `e.preventDefault()` on the button `touchend` (`{ passive: false }`) both prevents mobile browsers from generating compatibility mouse/`click` events and makes the RedNote official simulator bridge `official-input-bridge.js` set `suppressSyntheticClick` to `true`;
     - Install a window-level capture-phase guard (`window.addEventListener('mousedown'|'mouseup'|'click', ..., true)`): within `450ms` after any UI button is triggered via `touch`, if a synthesized `mouse`/`click` event lands near the original coordinates (`< 42px`) or the target element has changed (`e.target !== lastButtonTap.el`), absorb it directly in the capture phase with `preventDefault() + stopImmediatePropagation()`;
     - Modal overlay dismissal must use `{ onlySelf: true }` (requiring that the `e.target` of both `down` and `up` be the `.modal-wrap` element itself), and the attract-page canvas must verify at start that the `down` origin lands directly on `canvas` and that `!wasRecentButtonTap(450)`.

3. **Panel entrance scale animation (`transform: scale(0.6) -> scale(1)`) causes fast taps to miss**:
   - **Defect**: If the popup panel `.panel` sets `animation: pop .22s` (`from { transform: scale(.6); opacity: 0; }`), then within the first `220ms` after the popup opens, the actual visual and hit bounding boxes (`getBoundingClientRect` / `elementFromPoint`) of the buttons at the four corners of the panel (such as the top-right close button `#btn-share-close` and the bottom start button `#btn-roles-start`) shift `30–60px` toward the screen center. When a review script or a high-frequency-tapping player clicks a button at its normal coordinates immediately after the panel opens, the tap lands on the background overlay instead! Likewise, `.act.down { transform: translateY(4px) scale(.97) }` moves the button edge away from the fingertip at the moment of press.
   - **Fix specification**: Remove all scale/translate entrance animations (`animation: pop`) and press-displacement deformations on interactive panels and buttons (use `filter: brightness(.92)` to express the pressed state instead), ensuring that all button geometry is 100% stable from `t = 0ms` after the popup opens.

4. **Trailing `click` double-trigger after releasing the long-press action key (`#btn-hold`)**:
   - **Defect**: The long-press interaction key listens to both `pointerdown`/`touchstart`/`mousedown` (to start the hold action) and the fallback `click` (short-press pulse). When the player holds `> 80ms` (or holds `>= 550ms` to complete the action and then releases, resetting `holdPulseT = 0` to zero), the native `click` event dispatched by the browser at the moment of release triggers the `click` listener again, causing the action that just stopped on release to fire an extra `0.85s` pulse!
   - **Fix specification**: Maintain `suppressHoldClickUntil = performance.now() + 600` inside `startHold` / `endHold`; any gesture that has already gone through the `down -> up` hold lifecycle must have its trailing `click` ignored unconditionally.

5. **Official simulator bridge (`official-input-bridge.js`) `touchstart -> pointerdown` reverse-order dual-slot conflict**:
   - **Defect**: The RedNote web simulator bridge dispatches `touchstart` first, then `pointerdown (pointerType: 'touch')`. If the canvas/joystick deduplication only implements "ignore `touch` if `pointer` already exists", the `touchstart` that arrives first occupies joystick slot `this.stick` (`t_0`), and the same-finger `pointerdown` from `0.1ms` that arrives later falls into `else if (!this.look)` and seizes view slot `this.look` (`p_1`), causing the view to spin erratically while dragging the joystick with one finger and leaving zombie touch points after release.
   - **Fix specification**: Implement `touch` ↔ `pointer` **bidirectional pairing merge** in `Input.down` / `move` / `up` (same-finger events of different families within distance `< 42px` of `180ms` share the same logical slot, and the paired slot is cleaned up synchronously when either event family `up`).

6. **Small screen (`320×568`) single-row layout and 3D scene deferred until after `window.load`**:
   - **Defect**: `grid-template-columns: repeat(auto-fit, minmax(72px, 1fr))` wraps into 2 rows on `320×568` small screens and overflows the panel height; meanwhile, if a large 3D scene is built synchronously during module loading and the `requestAnimationFrame` render loop is started immediately, it saturates the main thread under SwiftShader software WebGL, causing the `load` of `page.goto` to complete only after `9.8s` (triggering the `check-pointer-parity.mjs` 90s timeout and blocking first-screen input responsiveness).
   - **Fix specification**: Fix the grid column count (`repeat(4, minmax(0, 1fr))`) combined with compact inner scrolling; register `window.__game` and all `ui.on*` button callbacks synchronously (ensuring `DOMContentLoaded` is tappable at 0ms), and defer only the heavy 3D scene mesh construction and the `requestAnimationFrame` loop to `window.addEventListener('load', () => setTimeout(..., 0))`; when a software renderer is detected (`SwiftShader` / `llvmpipe` / `ANGLE`), limit `devicePixelRatio` to `1` and keep the frame interval at `33–42ms`, so that `window.load` completes within `< 100ms`.

## 2026-10-30 addendum: Preventing physical-device container bridge hangs from appearing as freezes, 0ms synchronous first-screen binding, window capture guard boundaries, and compact viewport safe areas (Patrol Night Watch `Room Check` v1.0.6 review-pass retrospective)

During the review submission of "Patrol Night Watch" (`Room Check`, `appId: <work-id>`), although `1.0.5` passed local Playwright tests without `window.xhs`, the RedNote physical-device review container still reported **"mini-tool functional defect; possibly page buttons cannot be clicked; focus on investigating page functionality completeness"**. `1.0.6` completed the following 6 key fixes for the environment differences between the physical-device container and local browsers, and passed review successfully:

1. **Physical-device container `window.xhs.miniTool` async callback hang causing `6.5s–19.5s` button freeze (`0ms` optimistic update + `<= 450ms` short timeout)**:
   - **Root cause**: In a local browser `window.xhs` is `undefined`, and `hasXhsApi()` returns the local fallback directly at `0ms`; but in the RedNote physical-device review container `window.xhs.miniTool` all methods exist, while under the review sandbox or an unauthorized whitelist, calling `followAuthor`, `getRankList`, `getMyRank`, `submitScore`, `writeTempFile`, `postNote`, `queryCloudStorage`, `addCloudStorage` may **never fire the `success`/`fail` callback**. If `callXhs()` timeout is set to `6500ms` and the UI is updated only after serially `await` 2–3 calls, then on a physical device tapping follow freezes `6.5s`, opening the leaderboard goes blank and freezes `13s`, submitting a score freezes `19.5s`, and sharing/cloud backup freezes `13s`.
   - **Fix specification**:
     - All platform-capability buttons must **`t = 0ms` synchronously update local state and the DOM** (e.g. `openRankModal` shows the local device score as soon as it opens, auto-submits pending scores and refreshes the leaderboard and the user's own rank; tapping the follow entry immediately shows "Verifying", and updates the benefit after the platform confirms the relationship);
     - Set finite wait times for state reads and native interactions separately, so the page remains operable and can go back during verification; user confirmation dialogs must leave enough time for the actual operation;
     - Add a **Hanging `window.xhs.miniTool` Mock test** in `verify-all.mjs` (all methods are `() => {}` and never call back), asserting that all buttons update the DOM at `0ms` and complete Toast feedback within `< 650ms`.

2. **Early clicks discarded and `enterAttract()` reset dialog caused by empty `ui.*` callback before first-screen `window.load`**:
   - **Root cause**: If DOM buttons `bindTapButton(el, () => ui[key] && ui[key]())` are bound at the module top level, but the `boot()` of initialization `ui[key]` is deferred entirely until after `window.load`, then between `DOMContentLoaded` and `boot()` completing, the `ui[key]` of the first-screen visible buttons is `undefined`, and early clicks are silently discarded; moreover, calling `enterAttract() -> hud.hideAll()` at the end of `boot()` forcibly closes dialogs the user has already opened.
   - **Fix specification**: **Execute `boot()` synchronously**, so that `window.__game`, `game.state = 'attract'` and all `ui.on*` handlers are ready immediately at `t = 0ms`; **defer only the time-consuming 3D attract-page grid construction `initAttractRoom()` and `requestAnimationFrame(frame)` until after `window.load`**, and never call `hud.hideAll()` inside the `window.load` callback in a way that overrides dialogs the user has already opened or in-progress game state.

3. **Remove infinite CSS animations (`animation: pulse ... infinite`) from first-screen entry buttons**:
   - **Root cause**: `animation: pulse 2.4s ease-in-out infinite` on `#attract .cue-btn` causes automated review probes to time out and fail when calling `page.click()`, because they wait for the element's animation to stabilize.
   - **Fix specification**: Do not use `infinite` CSS animations on the main entry or core interaction buttons.

4. **Clarify the same-element/cross-element responsibility boundary of the window-level capture guard `installGlobalTouchTailGuard`**:
   - **Root cause**: If the `absorbBleedingMouse` in the `window` capture phase unconditionally intercepts all `mousedown`/`mouseup`/`click` near `lastButtonTap.x/y` (including events landing on the same button's `lastButtonTap.el`), it not only prevents the button's own `completed.clickAbsorbed` from being set, but also swallows the subsequent `mouse-only` or programmatic `.click()` without a marked consumption.
   - **Fix specification**:
     - When the event lands on **the same button** (`e.target === lastButtonTap.el || lastButtonTap.el.contains(e.target)`), the capture guard lets it pass through directly, and the button's own single-gesture state machine absorbs exactly 1 compatibility trailing event via a single boolean flag (`mouseDownAbsorbed`, `mouseUpAbsorbed`, `clickAbsorbed`);
     - The capture guard absorbs `mousedown`/`mouseup`/`click` via a single boolean flag **only when the event lands on a different element** (`e.target !== lastButtonTap.el`, such as the `.panel-wrap` overlay or underlying `canvas` exposed after the button is hidden) and lies within the original coordinates' `< 42px`;
     - Treat a zero-coordinate programmatic call `.click()` to `!e.isTrusted && !e.clientX && !e.clientY && !e.detail` directly as a new click and let it pass.

5. **Compact-viewport media queries must preserve the safe-area `padding` of `.panel-wrap`**:
   - **Root cause**: Overriding `padding: var(--top) 16px var(--bottom)` of `.panel-wrap` to `padding: 6px 8px` / `4px 10px` in `@media (max-height: 680px)` or `@media (max-height: 440px)` causes tall dialogs to intrude into the host back-button and capsule hot zones at the top of portrait mode (`48px`) and on the left side of virtual landscape (`86px`).
   - **Fix specification**: Under all media queries, `.panel-wrap` must preserve `padding: var(--top) var(--right) 6px var(--left)` and `grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr)`, in combination with `.panel { max-height: 100%; }`.

6. **"Zero-Dead-Screen Transitions" and Smart Interaction Assistance for a 3D First-Person Room Exploration Game**:
   - Remove the lengthy corridor / falling-asleep / call-waiting transitions of the hidden HUD (`4.5s–8.2s`); clicking `#btn-call-desk` (report the anomaly and switch rooms) and `#btn-phone-sleep` (turn off the lights and fall asleep directly) both complete the room switch or settlement display immediately within `0ms`;
   - When an unassigned number is tapped in the dial pad, `#btn-dial` automatically transfers the call to the `0` front-desk switchboard;
   - In-game, if `#btn-use` (Investigate) is tapped while the crosshair is not precisely aimed at the `0.25m` hotspot, the view automatically turns toward and activates the nearest interactive fixture in the room (`findBestRoomHotspot`), guaranteeing that tapping the button produces immediate visible feedback from any viewing angle.

## 2026-11-01 addendum: Root cause and specification for the misaligned top and left safe-area insets in software landscape (Virtual Landscape) (Kuangye Zhutu `Boar Against the Wild` v1.0.1 retrospective)

In the physical device preview of *Kuangye Zhutu: Woodland Adventure* (`Boar Against the Wild`, `appId: <work-id>`), after tapping the rotate button to enter software landscape (`body.xhs-virtual-landscape`), the following issue occurs: **the top UI (including the right-side button area) still insets downward by `86px`, while the left-side UI does not inset to the right to avoid the RedNote system button on the left-hand side**. The root cause and fix specification are as follows:

1. **CSS custom properties evaluated prematurely at the `:root` layer, causing `--top` and `--left` to inherit portrait values after switching to software landscape**:
   - **Root cause**: When `#xhs-orientation-toggle` is tapped to switch to software clockwise landscape (`body.xhs-virtual-landscape`), the `syncInsets('clockwise')` of `virtual-landscape.js` maps the system status bar and back-button inset area at the top of the physical portrait screen (`--xhs-physical-chrome-top: 86px`) to inline variables on the stage root node `#app` (`[data-xhs-orientation-root]`):
     - `--paean-chrome-inset-top: var(--xhs-physical-chrome-right, 0px)` (i.e. `0px`)
     - `--paean-chrome-inset-left: var(--xhs-physical-chrome-top, 0px)` (i.e. `86px`)
     However, if the work `style.css` declares `--top: var(--paean-chrome-inset-top, ...)` and `--left: var(--paean-chrome-inset-left, ...)` only on `:root` (`<html>`), then per the CSS Custom Properties specification, `var(...)` is first evaluated on the `:root` node where it is declared (yielding the portrait `--top: 86px, --left: 0px`), and `#app` then directly inherits that evaluated result, **completely ignoring the `--paean-chrome-inset-top: 0px` and `--paean-chrome-inset-left: 86px` mounted inline on `#app` itself**!
   - **Fix specification**:
     - **Source declaration**: All custom property aliases that reference `--paean-chrome-inset-*`, `--paean-safe-*` or `env(safe-area-inset-*)` (such as `--top`, `--left`, `--right`, `--bottom`, `--safe-t`, `--safe-l`) must be declared on the `:root, #app, [data-xhs-orientation-root]` selector at the same time:
       ```css
       :root, #app, [data-xhs-orientation-root] {
         --top: var(--paean-chrome-inset-top, env(safe-area-inset-top, 0px));
         --left: var(--paean-chrome-inset-left, env(safe-area-inset-left, 0px));
       }
       ```
     - **Build pipeline automatic fallback (`cssStageInsetAliases`)**: The build pipeline `minitool.mjs` / `minitool-pipeline.mjs` already has `cssStageInsetAliases()` built in, which automatically extracts the custom properties referencing `--paean-chrome-inset-*` / `--paean-safe-*` / `--safe-area-inset-*` on `:root` / `html` and generates `[data-xhs-orientation-root] { ... }` re-declaration rules at the end of the output.
2. **Top-aligned side-by-side layout of the top-right social dock (`#xhs-top-dock`) on the attract page and in landscape**:
   - On the attract page (`#hud[hidden] ~ #xhs-top-dock`), `#side` is hidden and `#xhs-top-dock` should be aligned to the top of `top: calc(10px + var(--top))`;
   - In landscape (`@media (max-height: 430px)` / `@media (orientation: landscape)`), place `#xhs-top-dock` side by side to the left of `#side` (`top: calc(12px + var(--top)); right: calc(106px + env(safe-area-inset-right, 0px))`), avoiding an offset of `58px` downward on the right side in landscape.
3. **Playwright landscape geometry mandatory test assertions**:
   - After tapping `#xhs-orientation-toggle` to enter `body.xhs-virtual-landscape`, you must assert all of the following at the same time: `getComputedStyle(app).getPropertyValue('--top').trim() === '0px'`, the left status bar `offsetLeft >= 86` (yielding to the right so as to avoid the RedNote system button on the left), and the top-left / top-center / top-right components `offsetTop <= 16` (do not yield downward).

## 2026-11-07 Addendum: Physical device `pointerdown → touchstart` two-stage hard lock, pseudo-landscape 3D aspect-ratio squashing, and the `XHSOrientation` interface specification (retrospective on `Closing Time at Gaiety Hollow` v1.0.1 at Huangu's closing time)

In the physical device experience of When Huangu Closes (`Closing Time at Gaiety Hollow`, `appId: <work-id>`), three typical symptoms appeared:
1. **"At first, on entering, movement is not possible but the screen can be rotated; afterwards neither movement nor screen rotation is possible"**;
2. **"The landscape view gets squashed"**;
3. **"The virtual joystick position is wrong, and it cannot move; in portrait mode it sometimes cannot move either"**.

The root causes and the standard fix are as follows:

1. **It is strictly forbidden to use `recentTouch()` (`performance.now() - _lastTouchTime < 800`) to filter `PointerEvent` (the root cause of the two-stage permanent lockup)**:
   - **Incorrect anti-pattern**:
     ```js
     // ❌ Fatal mistake: under a physical device WebView it causes "the 1st touch on the left half of the screen turns into camera rotation, and after the 2nd touch both movement and camera rotation are permanently locked up"!
     const markTouch = () => { this._lastTouchTime = performance.now(); };
     const recentTouch = () => performance.now() - this._lastTouchTime < 800;
     surface.addEventListener('pointerdown', (e) => {
       if (e.pointerType === 'touch' && recentTouch()) return;
       this.downPoint(e.pointerId, e.clientX, e.clientY);
     });
     window.addEventListener('pointermove', (e) => {
       if (e.pointerType === 'touch' && recentTouch()) return;
       this.movePoint(e.pointerId, e.clientX, e.clientY);
     });
     window.addEventListener('pointerup', (e) => {
       if (e.pointerType === 'touch' && recentTouch()) return;
       this.upPoint(e.pointerId);
     });
     ```
   - **Why the two-stage permanent lockup is triggered**:
     - In an iOS / Android physical device WebView (and standard Chromium touchscreens), when a single finger goes down the browser **first dispatches `pointerdown (pointerType: 'touch')`, then dispatches `touchstart` about `0.5ms` later**.
     - **1st touch (at startup, or after an interval of `> 800ms`, `recentTouch()` becomes `false` again)**:
       1. `pointerdown` arrives first on the left half of the screen (`x < w * 0.45`); at this point `recentTouch() === false`, and it passes the check and occupies the joystick slot `this.stick = { id: e.pointerId }`;
       2. Then `touchstart` from `0.5ms` of the **same finger** arrives, calls `markTouch()` to set `recentTouch()` to `true`, and then enters `downPoint('t_0')`. Since `this.stick` is already occupied by `e.pointerId`, `downPoint('t_0')` falls into the `else if (!this.look)` branch and assigns the same finger to the camera slot `this.look = { id: 't_0' }`!
       3. While the finger is dragging: `pointermove` (`e.pointerId`) is intercepted by `if (e.pointerType === 'touch' && recentTouch()) return;`, so `this.stick` does not budge at all; meanwhile `touchmove` (`'t_0'`) drives `this.look`, **so the player is clearly pressing on the joystick on the left half of the screen but can only rotate the camera and cannot move**!
       4. When the finger is lifted: `pointerup` (`e.pointerId`) is likewise intercepted and discarded by `recentTouch()`, and `touchend` (`'t_0'`) only releases `this.look`, causing **`this.stick` to be permanently stuck in the non-empty state `{ id: e.pointerId }`**!
     - **2nd touch (after an interval of `> 800ms`, `recentTouch()` becomes `false` again)**:
       1. `pointerdown` arrives first, but because `this.stick` is already permanently stuck, `else if (!this.look)` occupies `this.look = { id: e.pointerId }`;
       2. `0.5ms` later, `touchstart` arrives and sets `recentTouch()` to `true`; at this point both `!this.stick` and `!this.look` are `false`, and `'t_0'` is discarded outright;
       3. Afterwards `pointermove` and `pointerup` are intercepted by `recentTouch()`, and **both `this.stick` and `this.look` are permanently locked — from then on the camera can neither move nor rotate**!
   - **Fix specification (bidirectional pairing for the same finger + release in the capture phase + `e.touches` real-time reconciliation)**:
     - Completely abolish `recentTouch()` time-window interception;
     - Each control slot (`this.stick`, `this.look`) records `{ touchId, pointerId, isMouse, x, y, startedAt }` at the same time; in `onStart`, whether it is `pointerdown → touchstart` or `touchstart → pointerdown`, as long as it is within `350ms` and the distance to `< 72px`, the later-arriving foreign-family ID is automatically bound to the same slot;
     - Release listeners on `window` (`touchend`, `touchcancel`, `pointerup`, `pointercancel`) must use **capture-phase `{ capture: true, passive: true }`** to prevent missing a release when the finger slides onto a button that calls `e.stopPropagation()` and lifts there;
     - In `pointercancel`, if the corresponding slot still has an active `touchId` (`!isMouse && slot.touchId`), only clear `slot.pointerId = null`; **never mistakenly kill a Touch gesture that is still in progress when the browser cancels the parallel Pointer stream**;
     - Call `reconcileTouches(e.touches)` on every `touchstart` / `touchend` / `touchcancel`: when `e.touches.length === 0`, forcibly clear all non-mouse slots, eliminating zombie touch-point residue at its root.

2. **Root cause of the squashed 3D viewport in pseudo-landscape (`body.xhs-virtual-landscape`) and the `stageSize()` specification**:
   - **Root cause**: When the rotate button is tapped to enter pseudo-landscape (`body.xhs-virtual-landscape`), CSS rotates `#app` 90° clockwise and sets it to `width: 100vh; height: 100vw` (e.g. logical stage `844 × 390`, aspect ratio `2.164`), but the browser's physical viewport `window.innerWidth × window.innerHeight` is still portrait `390 × 844` (aspect ratio `0.462`)! If the `resize()` of Three.js / Canvas 2D reads `window.innerWidth / window.innerHeight` directly, it forcibly stretches the `0.462` portrait projection to fill the `2.164` landscape `<canvas id="view">`, causing the entire 3D image to be severely stretched horizontally and squashed vertically, and screen-space markers such as `projectMarkers()` are all misaligned.
   - **Fix specification**:
     - Uniformly obtain the logical stage width and height via `stageSize()` (prefer calling `window.XHSOrientation.size()`, with a fallback check that swaps `body.xhs-virtual-landscape` and `innerHeight / innerWidth`);
     - Listen for `window.addEventListener('xhs:orientationchange', () => resize(true))`, and call a lightweight `resize(false)` at the start of every frame's `renderFrame()` (compare against the previous `stageSize()` width and height, and immediately update `renderer.setSize`, `post.setSize`, `camera.aspect` and `camera.updateProjectionMatrix()` when a change occurs);
     - Note the CSS media query: under the physical viewport, `window.innerHeight` of `body.xhs-virtual-landscape` is still `844px`; if you do not use `virtual-landscape.js` style overrides or a custom build, you must also explicitly add the `body.xhs-virtual-landscape` selector to the `@media (max-height: 460px)` rules.

3. **`window.XHSOrientation` real method name (`client` / `clientToStage`) and the always-visible virtual joystick (`#stick`) specification**:
   - **Root cause 1 (mismatched method name leaves landscape coordinates un-counter-rotated)**: The coordinate conversion method originally exported by `tools/virtual-landscape.js` is named `window.XHSOrientation.client(clientX, clientY)`, but multiple 3D works mistakenly wrote `window.XHSOrientation.clientToStage(clientX, clientY)` in `input.js`, causing the condition check to evaluate to `false` and fall back to the unrotated physical coordinates `{ x: clientX, y: clientY }`! In pseudo-landscape the joystick position jumps to the wrong corner, and the up/down/left/right movement axes are rotated by 90°.
   - **Root cause 2 (joystick hidden by default and transparent containers swallowing events)**: `#stick` defaults to `opacity: 0`, so players cannot see where the joystick is; and the first press sets `(ox, oy)` at the fingertip (displacement `d = 0`), so holding the joystick edge cannot move it. In addition, if the `#pads` and `#topbar` containers are set to `pointer-events: auto`, the transparent blank areas between their buttons swallow camera drag on the right half of the screen.
   - **Fix specification**:
     - `tools/virtual-landscape.js` exposes both `client` and its alias `clientToStage` on `window.XHSOrientation`. The project’s `stagePoint(clientX, clientY)` should support `XHSOrientation.client`, `XHSOrientation.clientToStage` and the manual inverse transform `{ x: clientY, y: window.innerWidth - clientX }` for `body.xhs-virtual-landscape`.
     - `#stick` must be **permanently visible** in the in-game HUD (`display: block; opacity: 0.78;`, `opacity: 1` when active, hidden during `#hud.riding #stick` ride cutscenes), anchored by default in the lower-left comfort zone (portrait `(90, h - 102)`, landscape `(124, h - 82)`); when a touch point falls inside the visible base (`dist <= 68px`), use the base center `(rest.ox, rest.oy)` as the origin (tapping the base edge immediately moves toward that direction), and when it falls in the lower-left area outside the base, use a floating origin;
     - HUD layout containers such as `#topbar`, `#pads`, and `.attract-top-actions` must be set to `pointer-events: none`; only the actual `<button>` / `.pad` inside them should be set to `pointer-events: auto`.

4. **Mandatory Playwright automated verification items (multiple rounds of dual event streams at `> 850ms` intervals + portrait/landscape aspect ratio assertions)**:
   - The test script must not only test a single drag or consecutive `< 800ms` drags (otherwise it will mask the two-stage lockup of `_lastTouchTime < 800`)! It must simulate the physical-device dual event sequence `pointerdown(touch) → touchstart → pointermove → touchmove → pointerup → touchend`:
     1. Portrait round 1: drag the joystick → assert `player.pos` shows significant displacement, `player.yaw` unchanged, and `input.stick === null && input.look === null` after lifting the finger;
     2. **After waiting `> 850ms`**, portrait round 2: drag the right half of the screen → assert `player.yaw / pitch` rotates, and `input.stick === null && input.look === null` after lifting the finger;
     3. **After waiting `> 850ms` again**, portrait round 3: drag the joystick again → assert `player.pos` still moves normally (proving zero two-stage lockup);
     4. Tap `#xhs-orientation-toggle` to switch to `body.xhs-virtual-landscape` → assert `camera.aspect > 1.8` (e.g., `844 / 390 ≈ 2.164`), `canvas.width > canvas.height`, and `#stick` dock at `(124, 308)`, and use physical screen coordinates to verify that joystick movement and camera rotation both work correctly in pseudo-landscape mode.

### Verify save invocation and UI response separately

Do not apply the short UI-state timeout to save read/write and read-back verification; show "Processing" immediately, and do not write a default save or declare save success prematurely. When merging new upstream versions, preserve legacy save recovery, write retries, and safe continuation, and perform the final ZIP regression per [save-recovery.md](save-recovery.md).
