---
name: paean-pixel-game-create
description: Create playable pixel-art games (像素游戏) or refine pixel sprites and animation in an existing game. Covers native-resolution Canvas art and optional sprite stacking for rotating pixel props.
---

# Paean Pixel Game Create (Cursor)

Use this entry when pixel art is part of the brief. Match the existing renderer and palette when extending a game. For a complete Paean game, use the shared [game production workflow](../paean-game-create/references/game-production.md) from the brief onward and the [validation workflow](../paean-game-create/references/game-validation.md) at delivery. A request for a sprite or effect can go straight to the relevant art step.

> **Using this skill in Cursor.** Install this directory under `~/.cursor/skills/`
> or the project's `.cursor/skills/`. Cursor also discovers `.agents/skills/` and
> compatible Claude/Codex roots; avoid duplicate installations of the same skill.
> Find it in Customize → Skills, or type `/paean-pixel-game-create` in Agent chat.
> Keep scripts and references beside this file and resolve their paths from this directory.
> Run commands in the project directory when the workflow requires project files.
> Local global skills are not automatically available to Cloud Agents; use project skills
> or the user's chosen Cursor sync setup for remote work.

Use the same Git workflow for full games and standalone sprites. When Git is available, reuse the
project’s worktree or run `git init` in the project root. Make one local commit at the end of each
round with changes, including only that round’s source, assets and settings. Exclude all `.git`
directories and worktree pointer files from releases.

## Build one readable encounter

- Pick a gameplay decision and draw one frame at the intended phone size. Include the actor, ground, target or hazard and one feedback cue. Write down the logical resolution, tile or actor size, palette and ground/contact anchor. Compare the same scene once it is moving.
- Author on one pixel grid. Keep simulation and camera positions fractional, then snap the final relative position when drawing. Disable Canvas image smoothing when scaling sprites; use integer magnification where the viewport allows. Fit or recompose the playfield on compact screens and map pointer positions through that same transform.
- For a code-only build, define silhouettes and tile motifs as indexed colour rows, paths on the pixel grid, or small Canvas buffers. Reuse a consistent palette and pivot across frames. Make one playable interaction legible before expanding the tileset or adding effects.

## Choose the art path for the object

- **Tiles, characters and effects.** Use authored poses or frame strips for changes of shape, such as a runner planting a foot or a pickup bursting. Draw consecutive frames around the contact event, then replay it in its actual scene. For animation or VFX work, use the existing [pixel timing and effects guide](../paean-game-create/references/pixel-art-effects.md).
- **Rotating rigid props.** Use stacked slices for a boat, vehicle or building seen from a raised camera when its heading matters in play. Read [sprite stacking](references/sprite-stacking.md) for the code-only Canvas path, the optional four-view slicer and the runnable boat example. A static prop or a character that changes pose can use an ordinary sprite.

Check a pixel asset at 1× and at gameplay size, against the background on which it will appear. For a game, also play through the encounter: verify that a hit and a miss read differently, contact stays anchored during scrolling, and the result and restart work with real controls.
