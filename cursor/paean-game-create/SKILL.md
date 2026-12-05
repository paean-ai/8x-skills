---
name: paean-game-create
description: Create or substantially upgrade a production-quality, self-contained Paean web game. Use for games with an open or non-pixel art direction, game prototypes that must be finished to release quality, or broad gameplay/visual/UI/audio polish, including Paean TTS dialogue and narration when useful. Produces a directly runnable pure-JavaScript index.html project; route explicit pixel-art games to paean-pixel-game-create.
---

# Paean Game Create (Cursor)

Build a complete, commercially polished web game rather than a rough demo. The result must be
coherent in gameplay, art direction, characters, enemies, abilities, UI, audio, and presentation.
Do not call placeholder art, generic large color blocks, incomplete systems, or an unpolished
prototype finished.

> **Using this skill in Cursor.** Install this directory under `~/.cursor/skills/`
> or the project's `.cursor/skills/`. Cursor also discovers `.agents/skills/` and
> compatible Claude/Codex roots; avoid duplicate installations of the same skill.
> Find it in Customize → Skills, or type `/paean-game-create` in Agent chat.
> Keep scripts and references beside this file and resolve their paths from this directory.
> Run commands in the project directory when the workflow requires project files.
> Local global skills are not automatically available to Cloud Agents; use project skills
> or the user's chosen Cursor sync setup for remote work.

When Git is available, reuse the worktree containing the game project or run `git init` in its root.
Make one local commit at the end of each round with changes, including only that round’s source,
assets and settings. Exclude all `.git` directories and worktree pointer files from releases.

For an explicitly pixel-art game, start with [paean-pixel-game-create](../paean-pixel-game-create/SKILL.md).
For a full game in any style, use [game production](references/game-production.md) for the brief,
project layout, playable loop, input and platform requirements. Finish with
[game validation](references/game-validation.md) for release copy, actual play and the shared validator.

## Speech and narration with Paean TTS

When spoken dialogue, tutorials, pronunciation examples, or narration serve the game, include them
in the audio plan and use [paean-tts](../paean-tts/SKILL.md) to generate fixed speech assets during
creation. It uses the creator's Paean login without requiring an upstream TTS key. Save and reuse
the generated audio locally; keep subtitles, a mute control, and user-gesture audio unlock.
Use the language and voice chosen for the work, split long scripts by scene, and verify timing
and pronunciation before shipping. Speech is optional; do not add it to every game by default.

For player-generated text or live NPC dialogue, use `paean-sdk`'s
[AI guide](../paean-sdk/reference/design-ai.md) and the host's `ai.tts()` capability instead.
The creator's JWT is an account secret for the local helper only. Runtime speech uses the player's
host-managed session; never embed credentials in code, frontend environment variables, browser
storage, or the release ZIP. Follow the TTS skill's security requirements and inspect the final
artifact before delivery. Do not use signed audio URLs as permanent assets. For RedNote targets,
follow the TTS skill's offline restrictions; independent promo-video narration remains possible.

## Choose the rendering approach deliberately

Use the smallest technology that can deliver the intended look at a high level: Canvas/WebGL or a
locally bundled Three.js runtime, authored SVG with skeletal animation, a suitable 2D physics
engine, or a real pixel-art pipeline. Technology is not a substitute for art direction.

- Pixel art needs a controlled palette, consistent pixel density, readable silhouettes, authored
  animation, and crisp integer scaling. When designing or tuning pixel-art effects, read the
  [pixel animation and effects guide](references/pixel-art-effects.md) for timing and in-game review.
- Vector/skeletal 2D work must choose a coherent cartoon language suited to the theme—for example
  Japanese animation-inspired, American animation-inspired, or chibi—with an explicit head-to-body
  proportion system. Use refined layered rigs, clean deformation, and fine palette-aware linework;
  never fall back to coarse thick black contours or hinged paper-doll motion.
- 3D work needs strong composition, material/lighting discipline, depth, motion, and detail; flat
  undifferentiated shapes are not a finished visual system.
- Image-led adventure/AVG work should use high-quality generated or authored imagery where
  appropriate, then crop, resize, compress, and preload it for fast mobile startup. Use an
  image-generation or image-editing skill when available and the art direction benefits from it.

Keep characters, monsters, abilities, effects, environment, typography, and UI in the same visual
language. Avoid emoji as game art or interface icons; author or bundle real icons instead.
Default to a bright, colorful, approachable casual style with clean, tactile surfaces and restrained
depth. If the theme or an explicit art brief calls for a different palette or material treatment,
record that direction in the production brief and keep the UI clear and readable within it.
