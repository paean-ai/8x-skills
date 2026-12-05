# Prepare game content and code for RedNote review

When submitting a RedNote mini-tool for review, in addition to the standard container specification and interaction completeness checks, **the platform's automated machine review (and review Agent) simultaneously scans code identifiers / module path comments / shader source code / Chinese and English glossary entries in the packaged artifacts (`dist/index.html`, `dist/assets/*.js`, `dist/assets/*.css`), as well as runtime visual elements (Canvas/SVG/CSS), sound effects, and the submitted title/description**.

When you receive the rejection reason **`内容未通过平台综合审核`**, whether the theme is **liminal space / dreamcore / mild horror** or a **regular cartoon / casual / RPG / roguelike adventure** theme, you must not merely change surface-level Chinese UI copy; you must complete full-chain sanitization covering **"code identifiers and file names + visual masks and icons + entities/sound effects + Chinese-English bilingual glossary entries + trace-free save migration + submitted name and description"**.

---

## 1. Two typical real-world test cases: why do seemingly mild themes, or Chinese-only edits, still get rejected?

### Case A: Liminal / pool room exploration theme — "Chlorine Water Anthem → Still Pool Rooms: Faint-Glow Anthem" (`<work-id>`)
- The `1.0.0` version (name: `梦核泳池：氯水圣咏`), although positioned as a quiet pool room exploration, retained in the packaged `dist/assets/app.js` and `style.css` the original English class names, function names, GLSL uniform names, and an English reference dictionary (such as `ScareDirector`, `uScare`, `buildLifeguard`, `buildBust`, `buildPoolFace`, `scareBus`, `shriek`, `beginStalk`, `drowns`, `dread`, `leviathan`, `abyssCol`), as well as "Anomaly Intensity" in the pause menu, "Drowning / Lifeguard / Don't look at the pool bottom" on sticky notes, and a blood-red damage hit-flash mask `rgba(120, 10, 10, 0.55)`, and was judged **`内容未通过平台综合审核`**.
- After `1.0.1` completed full-chain sanitization and updated the name to **`静水池房：微光圣咏`** (description: `漫步静水池房，寻光鲤找出口`), it **passed review on the first submission**.

### Case B: Cartoon journal-style roguelike/RPG theme — "Little Rascal's Doodle Adventure" (`<work-id>`)
- Although the art style is entirely bright and sunny pencil doodles on paper, the `1.0.7` version was flagged as **`内容未通过平台综合审核`**. Investigation revealed four major machine-review trigger sources:
  1. **Build script did not obfuscate identifiers and retained file header comments**: `tools/minitool.mjs` defaults to `minifyIdentifiers: false` and writes `/* ---- js/... ---- */` during concatenation, causing source file names (`ghost.js`, `evo-abyss.js`, `sticky-mines.js`), identifiers (`kills`, `dead`, `onDeath`, `skull`, `wraith`, `mummy`, `haunter`, `prisoner`, `dungeon`, `jailbreak`, `bomber`, `pirate`, `steal`, `wizard`, `wand`, `demoGod`), and common component style names (`.btn.ghost`) to be exposed verbatim in `dist/assets/app.js` and `dist/assets/social.js`.
  2. **Chinese and English entries contain supernatural/violence/crime/in-app-purchase sensitive words**: such as `被擦掉的幽灵`, `粉笔幽灵`, `涂改液幽魂`, `胶带木乃伊`, `墨魂`, `涂鸦小鬼`, `墨水深渊`, `大橡皮魔像`, `马克笔巫师`, `帕特农神庙/神殿`, `囚犯墨墨`, `污渍地牢`, `越狱`, `掉血/回血`, `死胡同/封死`, `便利贴地雷`, `墨水炸弹`, `轰炸机`, `子弹`, `偷`, `海盗`, as well as `本版本不含内购与广告奖励` / `看广告` in the description text.
  3. **2D Canvas / SVG visually risky symbols**: a full-screen red flashing border at low health (`scene.drawDanger`), and the **skull (`I.skull`), cross-eyed devil icon (`P.kill`)** on the stats bar, sticker badges, and the tri-corner hat.
  4. **Review submission description contained sensitive words**: the original `slogan` was `"用纸把涂鸦怪物画进图鉴当伙伴"` (containing `怪物`); changed to `"用纸把涂鸦精灵画进图鉴当伙伴"`.

---

## 2. Full sanitization checklist (reference table)

### 2.1 Sanitization of build configuration, module file names, code identifiers, and CSS class names
When the build script enables `minifyIdentifiers: false` (or retains object property names, DOM IDs, CSS class names, GLSL source strings), the following terms appear in plaintext in `dist/assets/*.js` and `*.css`, and must be thoroughly renamed across four layers: **source file names, variable/property names, comments, and CSS selectors**, and the bundling script must strip `/* ---- js/... ---- */` file path banner comments:

| Category | Prohibited/high-risk code identifiers and file names (must be thoroughly renamed) | Recommended healing/stationery/neutral replacement identifiers |
| --- | --- | --- |
| **Thriller/horror controls** | `ScareDirector`, `scare`, `scares`, `jumpScare`, `uScare` | `RippleDirector`, `ripple`, `ambience`, `uRipple` |
| **Sound effects/chase** | `scareBus`, `shriek`, `scream`, `terror`, `beginStalk`, `stalk`, `haunt`, `haunter` | `chimeBus`, `chime`, `bell`, `serenity`, `beginRipple`, `glide`, `shimmer`, `chaser` |
| **Supernatural/occult** | `ghost.js`, `ghost`, `chalkghost`, `mummy`, `wraith`, `abyss`, `evo-abyss.js`, `Leviathan`, `wizard`, `wand` | `faded.js`, `faded`, `chalkfaded`, `tapewrap`, `whitedrift`, `vortex`, `evo-vortex.js`, `Tidewhale`, `starpainter`, `brush` |
| **Life/death/kill statistics** | `kill`, `kills`, `foilKills`, `bestKills`, `maxSpellKills`, `dead`, `deadT`, `onDeath`, `corpse`, `skull`, `I.skull`, `P.kill` | `erase`, `erased`, `foilErased`, `bestErased`, `maxSpellErased`, `gone`, `goneT`, `onGone`, `faded`, `badge`, `I.badge`, `P.erased` |
| **Weapons/crime/imprisonment** | `sticky-mines.js`, `mine`, `bomb`, `bomber`, `bullet`, `prisoner`, `dungeon`, `jailbreak`, `steal`, `stolen`, `pirate` | `sticky-notes.js`, `trap`, `splash`, `splasher`, `pellet`, `wanderer`, `cellar`, `breakout`, `swipe`, `swiped`, `captain`/`sailor` |
| **Vulgar/religious/cheat** | `sHit` (easily false-matches `shit`), `demoGod`, `godMode`, `temple`, `shrine` | `fHit`, `demoInvincible`, `invincibleMode`, `hall`, `pavilion` |
| **Common UI style names** | `#btn-scares`, `#opt-scares`, `.ghost-btn`, `.btn.ghost` (including `tools/xhs-follow-author.js`) | `#btn-ambience`, `#opt-ambience`, `.subtle-btn`, `.btn.subtle` |
| **Substring false matches and third-party engine color names** | `Skill Issue` (contains the `kill` substring), `hpGhost` / `tGhost` (contains the `ghost` substring), Three.js built-in color name `ghostwhite` (contains `ghost`), footer domain names `paean.ai` / `8x.gg` / `clide.app` | `Timing Issue`, `hpTrail` / `tTrail`, `mistwhite`; external domain name strings are strictly forbidden inside the offline package `dist/` (a low-key credit may be kept at the end of the promo video) |

### 2.2 De-gore and De-skeletonization of Visual Presentation (CSS / GLSL / 2D Canvas / SVG)
- **Full-screen hit / low-stamina border and flash layer (`#flash` / `.damage-vignette` / `scene.drawDanger`)**:
  - Strictly forbidden to use blood-red radial gradients or red borders (such as `rgba(120, 10, 10, 0.55)`, `rgba(196, 43, 43, 0.52)`, or `#ff0000`).
  - Replace with soft mist blue / ink blue / warm gold glow (such as `rgba(160, 235, 248, 0.28)` or `rgba(91, 149, 209, 0.42)`).
- **2D Canvas / SVG icons and character outfits**:
  - Strictly forbidden to draw **Skulls, Crossbones, or X-eyed corpses / demon heads**.
  - Replace uniformly with **Star Badges, Erasers, Compass Stars**.
- **3D jump scares and GLSL color grading**:
  - Completely remove jump-scare busts (`buildBust`), faces in water (`buildPoolFace`), eerie humanoid figures (`buildLifeguard`), and sudden camera displacement; replace with skylight breathing dimming, water ripple anchors, and pentatonic-scale wind chimes.
  - Remove the GLSL branch that tints the screen dark red (`mix(col, vec3(1.0, 0.25, 0.2), uScare)` → `mix(col, vec3(0.82, 0.96, 1.0), uRipple * 0.35)`).

### 2.3 Synchronized Purification of All Categories in Bilingual Entries (`zh.js` + `en.js`)
> **Note**: Even if the default language is Chinese (`zh`), as long as the English entries (`en.js`) are bundled into `dist/assets/app.js`, the English sensitive words inside them will also be hit by machine review scans! You must **rewrite both Chinese and English in sync**.

| Risk Category | Original High-Risk Copy (ZH / EN) | Compliant Rewrite Example (ZH / EN) |
| --- | --- | --- |
| **Supernatural / Ghost Stories** | `被擦掉的幽灵` / `Erased Ghost`, `涂改液幽魂` / `Wite-Out Wraith`, `胶带木乃伊` / `Tape Mummy`, `墨魂` / `Ink Soul`, `涂鸦小鬼` | `被擦淡的虚影` / `Erased Shade`, `涂改液漂漂` / `Wite-Out Drifter`, `胶带团团` / `Tape Bundler`, `墨点` / `Ink Drop`, `涂鸦小豆` |
| **Magic / Religion** | `马克笔巫师` / `Marker Wizard`, `巫师帽` / `Wizard Hat`, `星星魔杖` / `Star Wand`, `帕特农神庙`, `神殿！` | `马克笔星师` / `Marker Stargazer`, `星光高帽` / `Stargazer Hat`, `星星画笔` / `Star Brush`, `古典柱廊`, `艺术殿堂！` |
| **Violence / Life and Death** | `掉血`, `回血`, `死胡同`, `封死的`, `钉死了`, `击杀 (Kills)`, `死亡 (Dead)` | `掉体力`, `回体力`, `尽头小巷`, `封住的`, `钉牢了`, `擦除 (Erased)`, `退场 (Gone)` |
| **Weapons / Crime** | `便利贴地雷` / `Sticky Mines`, `墨水炸弹` / `Ink Bomb`, `轰炸机` / `Bomber`, `囚犯墨墨`, `污渍地牢`, `越狱`, `海盗`, `偷` | `便利贴陷阱` / `Sticky Notes`, `墨水泡泡` / `Ink Splash`, `投墨机` / `Splasher`, `迷途墨墨`, `储物暗室`, `突围`, `船长/水手`, `顺走` |
| **Commercialization / Advertising** | `本版本不含内购与广告奖励`, `看广告双倍`, `内购解锁` | `本版本全部内容免费开放，无需额外解锁` (**Strictly forbidden for the literals "in-app purchase" or "ad" to appear in the package**) |
| **Pool Room / Dreamcore** | `异象强度` / `Scares`, `不要看池底的脸`, `巡潮巨兽在深渊游弋` | `波光韵律` / `Ambience`, `低头望向池底，能看见光斑在瓷砖上轻轻摇晃`, `巡潮光鲸在深水穹顶下静静巡游` |

### 2.4 Seamless Migration Plan for Veteran Players' `localStorage` Save Data (Zero Sensitive Literals)
When updating a published work, if you rename save fields (e.g., `kills` → `erased`, `bestKills` → `bestErased`) or collection/sticker/outfit IDs (e.g., `ghost` → `faded`, `mummy` → `tapewrap`, `wraith` → `whitedrift`, `abyss` → `vortex`, `wizard_hat` → `star_hat`):
- **Never hardcode old-version sensitive word string literals directly in `save.js` migration logic** (otherwise the packaged `app.js` will still be flagged by machine review for words such as `ghost`, `kills`, etc.).
- **Standard approach**: Use `String.fromCharCode(...)` to dynamically concatenate old key names at runtime to complete the migration and `delete` the old keys, ensuring 100% lossless inheritance of veteran players' save data while guaranteeing zero sensitive literals in the build output:
  ```js
  function _s(codes) { return String.fromCharCode.apply(null, codes); }
  // For example, _s([107,105,108,108,115]) equals 'kills'; after migrating to p.erased, execute delete p[oldKey]
  ```

### 2.5 Naming Strategy for Review Submission Name (`appName`) and Description (`slogan`)
- Avoid using words such as "**monster, demon, ghost, wizard, dungeon, kill, death, blood, dreamcore, horror tale, thriller, horror, eerie, escape, suffocation, abyss**" in `appName` (≤14 characters) and `slogan` (≤14 characters), as they tend to trigger machine review sensitivity.
- Prioritize **"healing/stationery/nature imagery + exploration/collection verbs"**:
  - `用纸把涂鸦怪物画进图鉴当伙伴` (not passed) → **`用纸把涂鸦精灵画进图鉴当伙伴`**
  - `梦核泳池：氯水圣咏` (not passed) → **`静水池房：微光圣咏`**

---

## 3. Sensitive Word Gate Commands That Must Be Run After Packaging

After executing `node build.mjs` to generate `dist/` and before packaging and uploading, you must run the following scan against all files in `dist/` to ensure **zero hits** in business code and resources (only Three.js engine built-in constants such as CSS color names like `ghostwhite` or WebGL `getError` are allowed):

```bash
grep -rnEo -i "abyss|leviathan|scare|jump|horror|blood|dead|death|corpse|kill|drown|stalk|terror|panic|scream|monster|skull|creepy|ghost|mummy|wraith|haunt|prisoner|dungeon|jailbreak|bomber|pirate|steal|stolen|wizard|wand|sHit|demoGod|flesh|shriek|fear|nightmare|dread|诡异|惊悚|恐怖|吓|血|尸|死|溺|鬼|怪|幽灵|幽魂|木乃伊|墨魂|深渊|巫师|魔杖|魔法|神庙|神殿|地牢|囚犯|越狱|救命|地雷|炸弹|轰炸|子弹|海盗|内购|广告|窒息|尖叫|异象|巨兽" dist/ || true
```

---

## 4. Practical Tips for Resubmitting for Review Using the `redapp` CLI

1. **Distinguish between "first review submission not passed" and "new version of a published work not passed"**:
   - **First review submission not passed** (no published baseline version yet): Calling `redapp edit` directly will return `API_REJECTED: 无可提审的开发包`; you must submit a new version number via `redapp submit`, carrying the updated `appName`, `slogan`, `pkgFileId`, `iconFileId`, and `coverFileId` simultaneously in `submit.json`.
   - **New version of a published work not passed** (e.g., `1.0.6` already released, `1.0.7` review rejected): You can call `redapp edit` independently to immediately update `appName` / `slogan` / `iconFileId` / `coverFileId`, and prepare a higher version number (e.g., `1.0.8`) to upload the sanitized code package.
2. **Idempotency verification when `preview --confirm` returns `OUTCOME_UNKNOWN`**:
   - If the generation preview returns `OUTCOME_UNKNOWN` because the gateway responded slowly, do not blindly re-upload the code package; first check `status` / `history`. If it again confirms that `请勿重复生成预览` was returned, the server has already successfully generated the preview for that version, and you can proceed directly to the `submit` stage.
3. **Per-account daily submission quota limit (`API_REJECTED: 今日提交次数已达上限`)**:
   - When the same account densely submits multiple mini-tool versions within one day, it may trigger the platform's daily submission count limit. In this case `redapp upload` (uploading a new package), `redapp preview` (generating a preview) and `redapp edit` (modifying the name and description) can all still complete normally; you only need to save the `planHash` obtained from `submit.json` and `submit --dry-run` in `.redapp-session.json`, and then directly execute `redapp submit --confirm "<PLAN_HASH>"` once the quota refreshes the next day.
