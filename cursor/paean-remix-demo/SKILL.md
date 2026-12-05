---
name: paean-remix-demo
description: Direct a published Paean game's promotional demo as an autoplaying, replayable Square remix. Use for player-authored trailers, alternate perspectives, update showcases or version-specific gameplay highlights that become downstream works. For video export alone use paean-record-demo.
---

# Paean Remix Demo (Cursor)

Turn a player's editorial idea into a runnable child work. The child opens directly into a
performance driven by its own code. A viewer can replay it, follow a credit to the original
game, or use the published demo as the source for another cut.

> **Using this skill in Cursor.** Install this directory under `~/.cursor/skills/`
> or the project's `.cursor/skills/`. Cursor also discovers `.agents/skills/` and
> compatible Claude/Codex roots; avoid duplicate installations of the same skill.
> Find it in Customize → Skills, or type `/paean-remix-demo` in Agent chat.
> Keep scripts and references beside this file and resolve their paths from this directory.
> Run commands in the project directory when the workflow requires project files.
> Local global skills are not automatically available to Cloud Agents; use project skills
> or the user's chosen Cursor sync setup for remote work.

## Choose the parent and the cut

Resolve the requested game to its published Square hash or canonical work link. Choose one
viewer question and a visible payoff, for example “How does the new parry change this fight?”
Show the wind-up, the parry input and its actual consequence. Another cut of that encounter
could follow the enemy's point of view or show how a beginner survives the same attack.

- For a new angle on the game, make a new child of the game. To re-edit a published demo's
  choreography, use that demo as the direct parent. Retain inherited credits. List another
  direct parent only when its source actually contributes to the new work.
- For a revision of the **same** demo, reopen its existing project and saved workspace. Edit
  the sequence there. To cover a new release of the same game, bring the changed gameplay
  into the child from a verified current source snapshot and retest the shots against it.
  Each new recording or local edit belongs to that same child.
- For “latest” or a named version, inspect the actual source and the mechanic it implements.
  Record the parent hash, the release or commit, and the angle in the child's developer
  notes. If the source has no version identifier, record a digest of the source snapshot
  and its retrieval date. The remix CLI fetches the current source by app hash. For a past release,
  use its separately listed work or a verified snapshot of that release. If only the current
  build is available, identify it as such and ask for the missing snapshot before claiming
  historical footage. For a comparison, label each scene with the revision it actually runs.

## Make the downstream work

Use the [remix workflow](../paean-remix/SKILL.md) for source resolution, remix eligibility,
paid access and the credited clone. With the two skills installed side by side, set
`SKILL_DIR` to **this** skill's directory. From the folder for new projects, start a fresh
child in an unused directory. Supply the actual parent and the title for this cut.

```sh
node "$SKILL_DIR/../paean-remix/scripts/remix.mjs" "$PARENT" --role "gameplay shown in trailer" --dir "$CHILD" --title "$TITLE" --dry-run
node "$SKILL_DIR/../paean-remix/scripts/remix.mjs" "$PARENT" --role "gameplay shown in trailer" --dir "$CHILD" --title "$TITLE" --yes
```

Run the second command once for the new work. Keep the child's generated `clide.json`
(`remix.parent`, `remix.parents[]`, inherited access), `LICENSE`, `.clideignore` and
`.clide/publish.json` (the clone workspace). On resuming an interrupted run, inspect the
saved workspace and source snapshot before making another clone.

Read the snapshot in `.remix-sources/<parent-hash>/`. Build the child's top-level
`index.html` using local copies of the permitted game modules and assets needed for the
featured scene. Preserve licenses, creator credits and applicable access gates. Keep the
upstream snapshot available for comparison. Give the cut its own title, and link “Play the
original” to the original game's verified Square page. If Git is available, reuse the
project worktree or run `git init` in the child. Commit each round's edits locally and
exclude `.git` and `.remix-sources` from the release.

## Direct the performance in code

Write a director in the **child's shipped source**. Start it automatically when the game is
ready, even in a fresh browser with sound muted. Wire it to the real simulation, input or AI,
camera and game events. Use an isolated demo session so the performance cannot change the
viewer's progress, purchases or leaderboard. Keep the work self-contained and run it with
an ordinary static server.

For a fixed-step game, copy the bundled [shot director](reference/shot-director.mjs) into
the child. The example below uses two shots at 60 simulation ticks per second. Replace the
game, camera and input calls with the corresponding functions in the licensed source.

```js
import { createDirector } from './shot-director.mjs'

const director = createDirector({
  reset() {
    game.startDemoRound({ seed: 37, encounter: 'bridge' })
    input.releaseAll()
    camera.follow(game.player)
    captions.clear()
  },
  shots: [
    {
      ticks: 360,
      enter() { captions.show('Watch the shield as the swing begins') },
      drive() { input.setGuard(game.enemy.isWindingUp()) }
    },
    {
      ticks: 240,
      enter() { camera.follow(game.enemy) },
      drive() { input.setGuard(game.enemy.isWindingUp()) }
    }
  ],
  finish() {
    input.releaseAll()
    game.showReplayCard()
  }
})

game.onParry(() => captions.show('Parry opens a counterattack'))
game.beforeSimulationTick(director.beforeTick)
game.whenReady(() => {
  window.demoDirector = director
  director.replay()
})
```

Register the simulation hook once. Replay resets the scene, seed, camera, captions and
pending actions before shot one. Bind the replay control to the same `replay()` used at
startup. For a variable-step engine, schedule shots against its simulation time and use its
events to trigger action and captions. Fit shot length and framing to the moment being shown.

## Verify, deliver and publish

1. Open the child from a clean browser session, with the recorder disconnected. Verify
   hands-free entry, the intended action and outcome, the ending, and a complete second run
   after replay. Check phone and desktop framing. Observe a real gameplay fact at each key
   beat, such as a parry event followed by an enemy stagger.
2. Deliver the runnable child and its editable director. For a requested clip or poster,
   point [paean-record-demo](../paean-record-demo/SKILL.md) at the **child**. For the example
   above use `"waitFor": "() => !!window.demoDirector"` and
   `"enter": "window.demoDirector.replay()"`. Match `seconds` to the cut. When the child
   provides the cards and captions, omit the recorder overlays and set `titleSeconds`,
   `endSeconds` and `fadeMs` to zero. Save exports outside the served child directory.
3. For a requested Square release, follow [paean-publish](../paean-publish/SKILL.md) from
   the child root. Check the dry-run's Square mode, parent hash(es), access and child listing
   metadata. Publish using the saved remix workspace. Verify the published child's canonical
   URL and direct parent in Square's lineage, then return both child and original links.
   For local delivery, report the project path and recorded parent hash.
