# Validate a playable Paean game

### Prepare the work's release copy

Write the release title, description, tags, and player-facing README in English unless the user
explicitly requests another language for them. Follow
[the release-copy standard](../../paean-publish/references/release-copy.md): cover the actual gameplay,
play style, art style, theme, setting/background, and distinctive design features with accurate
keywords and tags. Describe the experience without technical implementation language. Keep
development commands, integration notes, and recording entry points in `DEVELOPING.md`.
Prepare matching `clide.json` metadata for a requested Square release without publishing it early.

The README must start with `# <release title>`, a blank line, and a self-contained plain prose
paragraph describing the player's actions, goal, genre, and distinctive world or visual style.
Use English by default, 2–4 sentences and at most 600 characters for this listing-ready paragraph.
Do not use a tagline, bullet list, production brief, or technical report as its substitute. Keep
Markdown markup, links, credits, commands, local paths, and development terms such as shell, Node,
localhost, Python, or SDK out of this paragraph; place credits and other material separately.
An English `clide.json.summary` alone does not replace it: some publishers extract only README
paragraphs. When that metadata exists, keep its title and summary consistent with the README.
Re-read the opening paragraph at handoff and check it against the implemented game. If a local
publisher supplies a read-only metadata check, confirm the resolved title and summary pass it;
never upload or create an account merely to test copy. The bundled game validator's runtime and
asset checks do not establish release-copy quality.

### Verify play and presentation

Let `$SKILL_DIR` be the `paean-game-create` directory (the parent of this reference directory). Run the bundled validator from the
game directory's parent:

```bash
node "$SKILL_DIR/scripts/validate-game.mjs" <game-directory> \
  --screenshots <temporary-screenshot-directory>
```

Install Playwright/Chromium in the working environment if the validator reports it missing. Do not
replace this with a static-only check for final acceptance. Inspect every screenshot at full size;
these initial-load captures must show the automatic attract highlight, not a loading screen, title
menu, or idle scene. Iterate on composition, hierarchy, legibility, touch affordance, visual
artifacts, and desktop framing. Also play several complete sessions on touch-sized and desktop
viewports.

Completion requires all of the following:

- validator exits successfully with no page errors, console errors, failed local assets, forbidden
  external/runtime paths, or viewport scrollbars;
- loading → automatic UI-free attract highlight → play → result → restart works, and core
  interactions are verified rather than merely loaded;
- [input reliability checks](input-reliability.md) cover narrow-screen mouse, native
  touch, same-gesture event deduplication, cancellation, menu scroll/return and independent
  movement/camera roles; the affected controls pass repeated-operation state/count assertions;
- portrait and landscape phone, portrait and landscape tablet, and desktop screenshots and actual
  play meet the production standard, with reachable controls, no forced rotation, and no placeholder
  or half-finished state;
- switching between portrait and landscape in attract mode, play, pause, and results preserves the
  current state, reflows the UI, and keeps touch input aligned;
- compact portrait and short landscape screens preserve a readable, unobscured playfield, concise
  UI, and comfortable touch targets; menus and results also fit, and intermediate resolutions do
  not introduce clipping or overlap;
- color and surface treatment follow the approachable casual default or the recorded theme-specific
  direction, with clear text, controls, and action hierarchy over the actual scene;
- the game remains playable after reload and after background/foreground transitions;
- release title, description, tags, and README meet the release-copy standard and describe only
  features present in the finished work; the README opening contains the standalone player
  description (not just a slogan or development notes), and existing listing metadata agrees;
- final project size and largest assets are reviewed, with obvious waste removed.
