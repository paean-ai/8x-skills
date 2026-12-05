# RedNote mini-tool platform APIs and official skill updates

This document consolidates the **official Skill acquisition and update methods** for RedNote mini-tools, as well as the mini-tool-specific platform capabilities — **creator follow guidance (`followAuthor` / `getFollowStatus`)**, **dedicated leaderboards (`submitScore` / `getRankList` / `getMyRank`)**, **dedicated cloud storage (`addCloudStorage` / `updateCloudStorage` / `queryCloudStorage` / `removeCloudStorage`)**, **local persistent storage (`setStorage` / `getStorage`)**, and **post-note incentive / save-to-album (`postNote` / `writeTempFile` / `saveImageToPhotosAlbum`)** — including their complete integration contracts, error codes, UI layouts, and the **review preview environment feature-completeness fallback specification**.

---

## 1. Official Skill Download and Update Locations

The RedNote mini-tool upload page provides the official build and audit Skill package (the `.skill` file is essentially a standard ZIP archive) and the `redapp-cli` management tool Skill:

- **Current official build-specification Skill download address (`minitool-zip-builder 1.9.0-beta.20261023.1`)**:
  `https://fe-static.xhscdn.com/minitool/test/20261023/dist/minitool-zip-builder-1.9.0-beta.20261023.1.skill`
- **Current official CLI management Skill download address (`redapp-cli`)**:
  `https://fe-video-qc.xhscdn.com/fe-platform-file/104101b8326rqruuj5006b6titltg00000000038l066g4`
- **Online container specification and public API contract (live baseline)**:
  `https://miniapp-sandbox.xiaohongshu.com/minitool/doc`

### How to download and update the official `minitool-zip-builder` and `redapp-cli`

When you need to check or upgrade the workspace/global official `minitool-zip-builder` (or when the upload page provides a new timestamp/version-numbered `.skill` link), verify the archive path for safety, then extract it into the current Agent's user-level skills directory (such as `~/.gemini/config/skills/`, `~/.claude/skills/`, or `~/.codex/skills/`), ignoring `__MACOSX`, `.DS_Store`, `._*`, hidden files, and symlinks:

```bash
SKILL_URL="https://fe-static.xhscdn.com/minitool/test/20261023/dist/minitool-zip-builder-1.9.0-beta.20261023.1.skill"
TMP_SKILL="$(mktemp -t minitool-zip-builder.XXXXXX.zip)"
curl -fsSL "$SKILL_URL" -o "$TMP_SKILL"
unzip -o "$TMP_SKILL" -d ~/.gemini/config/skills/ -x '__MACOSX/*' '*.DS_Store' '._*'
rm -f "$TMP_SKILL"
```

After extraction, it contains:
- `minitool-zip-builder/SKILL.md`: Official workflow and delivery self-check requirements
- `minitool-zip-builder/references/js-api.md`: API baseline frozen with the package (used to compare against the online docs for newly added capabilities)
- `minitool-zip-builder/references/mini-tool-manifest.md` & `scripts/write_manifest.mjs`: High-consumption capability marking rules — generate a single unique field `mini_tool.json` (`{"is_high_consumption_scene": false}` or `true`; use `true` only when actually using Worker / OffscreenCanvas / WebAssembly / Unity·Cocos engines) at the same level as `index.html` in the final `dist/` root directory
- `minitool-zip-builder/scripts/audit_artifact.mjs` (and `.py`): Official offline package static size and directory audit scripts

> **Note**:
> 1. When upgrading the official Skill, be sure to preserve the **cross-platform input reliability, virtual landscape mapping, short-screen popup layout, video sharing cross-platform encoding, and preview environment feature fallback** rules accumulated in `paean-convert-to-rednote`; do not overwrite the project's interaction fixes with a pure static baseline.
> 2. **Production environment `redapp` CLI (`1.0.4+`) `REDAPP_SOURCE` server-side whitelist note**: In the `https://edith.xiaohongshu.com` production interface, passing `REDAPP_SOURCE="other"` or `"gemini_cli"` will be intercepted by the backend and return error `{"code":"API_REJECTED","message":"未登记的三方来源：..."}`; when the target client mapping name is not registered in the server-side whitelist, use the registered generic third-party Agent source `REDAPP_SOURCE="thirdAgent"` (the standard registered value in the session record `.redapp-agent-session.json`). In addition, `redapp preview --file preview.json` only accepts the five fields of `appName, iconFileId, version, pkgFileId, md5` (do not pass `appId` or `previewAppId`), while updating an existing mini-tool's `redapp submit --file submit.json` passes `appId` and the new version fields.

---

## 2. Client Version Detection and General Invocation Conventions

The container automatically injects `window.xhs`; device capabilities are mounted on `window.xhs.miniTool` (AI capabilities are mounted on `window.xhs.AI`). **Do not introduce external SDKs, and do not call the underlying bridge directly.**

### 2.1 Client Version Calculation (`buildVersion`)

The **last three digits of `miniToolEnv.buildVersion` are the build sequence number**; when comparing versions you must ignore the last three digits (divide by `1000` and round down):
- `9420` → client `9.42.0` (save image to album `saveImageToPhotosAlbum`)
- `9430` → client `9.43.0` (live photo note `postNote({ pageType: "slides_edit" })`)
- `9460` → client `9.46.0` (local cache `setStorage` / `getStorage`)
- `9490` → client `9.49.0` (file system, `getWindowInfo`, `getLocation`, `interactionOpenApi`)
- `9500` → client `9.50.0` (vibration `vibrateShort` / `vibrateLong`, gyroscope `startGyroscope`)
- `9510` → client `9.51.0` (follow author `followAuthor` / `getFollowStatus`, dedicated leaderboard, dedicated cloud storage)
- `9530` → client `9.53.0` (card/designated image sharing `share`, in-package classic Dedicated `Worker`)
- `9533` → client `9.53.3` (`assets/` directory static resource main package size optimization strategy)

```js
function readBuildVersion(launchOptions) {
  const env = launchOptions && launchOptions.miniToolEnv;
  return Number(env && env.buildVersion) || 0;
}

export async function getClientVersion() {
  const xhs = typeof window !== "undefined" ? window.xhs : null;
  const syncVer = readBuildVersion(xhs && xhs.launchOptions);
  if (syncVer) return Math.floor(syncVer / 1000);

  const miniTool = xhs && xhs.miniTool;
  if (!miniTool || typeof miniTool.getLaunchOptions !== "function") return 0;
  try {
    const opts = await callXhs("getLaunchOptions", {}, 3000);
    return Math.floor(readBuildVersion(opts) / 1000);
  } catch {
    return 0;
  }
}
```

<a id="creator-tips"></a>

### Creator tips

Verify the work publishing configuration and client version (9.53.3+) against the [RedNote Tipping API §3.19](https://miniapp-sandbox.xiaohongshu.com/minitool/doc#s3-19). Call the container's `window.xhs.miniTool.rewardAuthor()` exactly once per click event; the platform determines the recipient and handles the transaction. On click, first dismiss the work's own guidance and menus, then invoke the gift panel. Page restoration does not depend on the transaction callback; after returning, the player can actively retry from the in-game entry point. [Launch prompt and native panel regression](optional-entry.md)

Tipping must not be tied to game rewards. On click, waiting, cancel, failure, timeout, and when `rewardAuthor:ok` is received, you must not grant items or currency, restore stamina, unlock content, increase the tip count, mark as paid, or write the corresponding local and cloud saves. This API does not return whether payment occurred. Do not attribute failures to author self-tipping or preview codes. Use the delivered ZIP to simulate normal return, cancel, rejection, and no-API scenarios, and verify that each click calls the API only once and that game assets, entitlements, and counts are identical before and after.

### 2.2 Dual-Form Call Wrapper with Short Timeout and the Iron Rule of `t = 0ms` Optimistic UI Updates

On a physical device in the RedNote review container, or in a sandbox without beta access, `window.xhs.miniTool` and its methods can be present even when calls to `followAuthor`, `getRankList`, `getMyRank`, `submitScore`, `writeTempFile`, `postNote`, `queryCloudStorage` or `addCloudStorage` hang. **Neither callback (`success` or `fail`) fires, and the Promise never settles.** With `timeoutMs` set to `6500–8000ms`, using `await` on two or three bridge calls in sequence before updating the DOM can make a button appear unresponsive for `6.5s–20s` and trigger a review finding.

**Mandatory Implementation Specification**:
1. **`t = 0ms` synchronous optimistic update**: When following an author, opening the leaderboard, switching leaderboard/period, performing an immediate cloud backup, merging/restoring, publishing a note, saving to the album, or using AI copy polishing, you must **provide UI feedback immediately in the synchronous click frame (`t = 0ms`)** (show follow verification progress, switch button text, refresh the leaderboard, or render the poster), trigger `callXhs()` asynchronously in the background, and silently overwrite or append a notice on success.
2. The short timeout in the example is only for optional UI state queries, not for save read/write or read-back verification. Saves use an independent bounded I/O wait with retries; a timeout does not mean there is no old save. Immediate feedback shows "processing" and does not prematurely declare the save successful. Native panels that require user confirmation should be passed a sufficient interaction wait time separately. The main page resumes operations when initiating the call; a timeout only ends the current result listener and does not mean the host request has been canceled.
3. **Playwright must-test Hanging Bridge Mock**: In the automated verification script, inject a hanging mock in which all methods of `window.xhs.miniTool` and `window.xhs.AI` return `new Promise(() => {})` (never resolve), and force assertions that every button completes its state switch in `t = 0ms` with no errors.

```js
export function hasXhsApi(name) {
  return !!(
    typeof window !== "undefined" &&
    window.xhs &&
    window.xhs.miniTool &&
    typeof window.xhs.miniTool[name] === "function"
  );
}

export function callXhs(method, params = {}, timeoutMs = 420) {
  return new Promise((resolve, reject) => {
    if (!hasXhsApi(method)) {
      reject({ errCode: -1, errMsg: `${method}:unavailable` });
      return;
    }
    let settled = false;
    function finish(handler, value) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      handler(value);
    }
    const success = value => finish(resolve, value);
    const fail = error => finish(reject, error || { errCode: -1 });
    const timer = setTimeout(() => {
      fail({ errCode: 2004, timeout: true, errMsg: `${method}:timeout` });
    }, timeoutMs);

    try {
      const options = Object.assign({}, params, { success, fail });
      const result = window.xhs.miniTool[method](options);
      if (result && typeof result.then === "function") result.then(success, fail);
      // A callback-only host returns undefined and can reply after this frame.
    } catch (error) {
      fail(error);
    }
  });
}
```

---

## 3. Home page and top bar follow-the-creator guidance (`followAuthor` / `getFollowStatus`, 9.51+)

### 3.1 API contract

- **Minimum version**: client `9.51+` (`clientVersion >= 9510`).
- **No business input parameters**: Neither `followAuthor()` nor `getFollowStatus()` **accepts a user ID parameter**; the follow target is automatically bound by the platform to the current mini-tool's creator.
- **`follow_status` return value enumeration**:
  - `1`: Already followed (including mutual follow)
  - `2`: The current user is the mini-tool author
  - `0`: Not followed (including not logged in)
  - `-1`: Follow operation failed or query failed (**Note: both an interface execution failure and an `getFollowStatus` query failure go through `resolve` and return `follow_status: -1`, not `reject`; failure results are not cached**)
- **`followAuthor` exception rejection codes (`reject` / `fail`)**:
  - `errCode: 20002`: The user closed the confirmation dialog (including tapping the mask) or abandoned login
  - `errCode: 15404`: The natural-day follow guidance frequency cap was reached (the same account can show the confirmation box at most **10 times** per day for the same tool; the 11th is blocked; calls that show no dialog, such as already followed or the author themselves, are not counted)
  - `errCode: 10003`: The previous follow confirmation flow has not finished yet, so the duplicate call is rejected

### 3.2 Keep buttons usable in the review preview

1. **Dual entry points or an explicit entry point on the home page**:
   - **Home page / cover main entry point**: Provide a clear "+ Follow Creator" button in the home page action area (it may carry a one-time first-round support reward, e.g. "+ Follow Creator · Claim Support Steps"), with a status label or subtitle alongside it.
   - When the game uses follow-exclusive rewards, display the same item or ability, its specific effect, and its claim status on both the launch page and the in-game system menu or settings. Players can skip the launch guidance and claim it later from settings. If a pause entry point already exists, the entry point may be placed inside the panel to preserve the main screen.
   - Choose an in-game menu or an existing top action area based on the work's layout to host the second entry point, and verify in testing that its touch area does not overlap with the host's or the main action's touch area. [Launch guidance and review submission test cases](optional-entry.md)
2. **Collapsed followed state**:
   - When `follow_status === 1` or `2`, the follow button in the compact dock bar can be automatically hidden (`hidden = true`) or display `已关注 ✓`, and the home button switches to a confirmed state (such as `已关注创作者 ✓` / `创作者本人 ✓`).
   - Listen for `document.addEventListener("visibilitychange", ...)` and automatically re-invoke `getFollowStatus()` to refresh the state when returning to the foreground from the host's follow dialog.
3. **Mandatory fallback for non-physical-device / review preview environments**:
   - When a reviewer clicks the "Follow Creator" button in the PC previewer or in an environment where the 9.51+ bridge is not injected, **the button must never be completely unresponsive or directly `disabled`**!
   - Show confirmation progress immediately after the click. Only assemble the exclusive accessories when the platform returns `1` or `2`; repeated confirmations use the same capability. When canceled, not logged in, timed out, or the interface is missing, show a message that the player can continue playing or retry. Capabilities that depend on continued following are rechecked on reopen or when returning to the foreground, and are disabled when the query explicitly returns `0`.
   - Verification must test the actual impact of rewards on gameplay. Take Ironbloom's photosynthesis coil as an example: compare walking, weather, and time-of-day on the same chassis, and confirm that after following, daytime walking recharges 0.25 points of power per second more, and that the increments for standing, nighttime, and repeated claims match the in-game description. Tipping uses a separate entry point; returning from the payment panel does not trigger assembly.

---

### Verify and revoke follow benefits

Invoke `getFollowStatus()` on launch and when returning to the foreground. Recheck when the player clicks to claim; multiple entry points share the same in-progress query and confirmation flow. When the query returns `1` (followed) or `2` (the author themselves), activate the benefits and refresh the home page, shop, and in-game effects. Only invoke `followAuthor()` when the query returns `0` at click time, and use the same reward-granting path after success.

When the query explicitly returns `0`, disable the continued-following capability, reclaim identifiable remaining exclusive resources, and save immediately. Record one-time grants and consumed amounts; re-following can restore the remaining quota. Merge the local and cloud saves using the most recently confirmed relationship to prevent old saves from reactivating benefits. When older versions only stored a boolean, migrate based on records that can prove the state, to avoid wrongly deducting legitimate income. `-1`, a missing interface, a timeout, an error, and closing the confirmation dialog all mean no new relationship was obtained this time; retain the most recent confirmed result and allow retry.

Verification covers: followed with zero dialogs, first claim, rapid repeated clicks, retaining the most recently verified benefits after closing the confirmation dialog, disabling continued capabilities after confirming unfollow, re-following, old cloud save restoration, and continuing to play while a query is pending. Check the number of confirmation dialog invocations, game capabilities, and reward balances.

## 4. RedNote-exclusive leaderboard (`submitScore` / `getRankList` / `getMyRank`, 9.51+)

> According to §3.17 of the mini-tool online documentation and the "Mini-tool Cloud Storage & Leaderboard JS API Integration Guide", the leaderboard capability requires the client to be **9.51+ (`9510`)**, and the platform side must enable the beta whitelist for `appId`.
> **Mandatory upload authorization (`USER_PROFILE`)**: Mini-tools using `submitScore` **must check "User avatar and nickname authorization (`用户头像昵称授权`)"** when uploading/submitting for review to the creator service platform (the `authorizations` array of `redapp submit` must include `"USER_PROFILE"`); the user nicknames displayed on the leaderboard depend on this authorization. If it is not checked, leaderboard calls are treated as unauthorized failures (`errCode: 1005`).

### 4.1 API and parameter quick reference

| API | Key input parameters | Success return (`resolve`) | Description |
|---|---|---|---|
| `submitScore` | `{ board?: 1..5, score: number }` | `{ score, errMsg: "submitScore:ok" }` | `board` defaults to `1`; `score` is passed through as-is (no scaling, no rounding), and **must be a finite number within the `-1,000,000 ~ 1,000,000` range** (out of range returns `errCode: 1004`; idle/raising/management games with large numeric magnitudes must first convert units, e.g. submit in units of "ten thousand"). One submission is split by the server within a transaction into overall/monthly/weekly/daily leaderboards, keeping only the best score for each period; returns the all-time high score on the overall leaderboard |
| `getRankList` | `{ board?: 1..5, period?: "all" \| "month" \| "week" \| "day" }` | `{ data: [{ rank, score, nickname }], errMsg: "getRankList:ok" }` | Returns the top 100 scores in descending order. `limit` is unavailable. Earlier submissions win ties and each result has a unique rank. If the user profile is unavailable, `nickname` may be `null`. Provide a display fallback such as `"小红薯"`. Use only nicknames returned by the platform. Do not collect or store RedNote profile information. |
| `getMyRank` | `{ board?: 1..5, period?: "all" \| "month" \| "week" \| "day" }` | `{ status, rank, score, errMsg: "getMyRank:ok" }` | **You must first check `status` (the SDK passes through the backend's four-state value as-is; all of them are business states of a successful query, not errors) and only then consume `rank`/`score`**:<br>• `"EXACT"`: exact rank within the top 500 (`rank` is `1–500`, `score` is the user's best result)<br>• `"OVER_LIMIT"`: has a result but is outside the top 500 (`rank` and `score` are both `null`; it is recommended to display `"500+"`)<br>• `"NO_SCORE"`: has participated but has no result in this round (`rank` and `score` are both `null`)<br>• `"NOT_PARTICIPATING"`: has not participated (`rank` and `score` are both `null`) |

- **Period reset and rate-limiting rules**: `day` (daily at 00:00), `week` (every Monday at 00:00), and `month` (on the 1st of each month at 00:00) all reset according to **Beijing time**. A new period does not carry over results from the previous period, and no historical leaderboard queries are provided. By default, each mini-tool is rate-limited to **150 QPS** per API (exceeding the limit returns `errCode: 2009`); do not call from the game loop or high-frequency timers — you may display the last result first, then refresh per §4.3.

### 4.2 Reconciling Error Codes and Unknown States (Blind Retries Are Prohibited)

| `errCode` | Meaning | Specified Handling Action |
|---|---|---|
| `1001` / `10001` | Invalid parameter (backend / local) | Fix the `board` (`1..5`) or `period` parameter; retrying is pointless |
| `1004` | Score exceeds `±1,000,000` or is a non-finite value | Check `Number.isFinite(score)` and convert the unit so it falls within the `[-1000000, 1000000]` range |
| `1005` / `10003` | Leaderboard authorization missing (including an unchecked `USER_PROFILE`) / container allowlist denied access | Set `rankDenied = true` and switch to the local leaderboard. |
| `2002` | The leaderboard cache is not ready | Show a loading state and retry a limited number of times with backoff (`500ms → 1000ms → 2000ms → 4000ms`). Only `data: []` means an empty leaderboard. Do not mark the player unranked while the cache is pending. |
| `2004` | Write result unknown (including timeout) | **Automatic in-place retry is strictly forbidden**; mark the local state as `"unknown"`, and call `getMyRank` to reconcile the next time the leaderboard is entered (if `myRank.score >= pendingScore`, transition to `"submitted"`) |
| `2008` / `2999` | Authorization service unavailable / Internal error | Delay `1000ms` and retry once with rate limiting; if it still fails, degrade to the local leaderboard |
| `2009` | API calls are too frequent (exceeds the 150 QPS rate limit) | Reduce the call frequency and use a local cache (`30s ~ 60s`); do not poll densely |

### 4.3 Submit and refresh when the leaderboard opens

The home page, pause menu, and results page share the same open logic. The player only needs to tap "Leaderboard" once; the panel immediately displays the local device's score or the last leaderboard and indicates that a refresh is in progress.

1. When there are real results pending synchronization, `submitScore({ board, score })` is called automatically. If the same result is already being submitted, that request is reused; confirmed results skip the write. Determine whether results exist based on actual gameplay records, and preserve legitimate zero scores. When the period switches, do not re-count the previous period's highest score into the current period.
2. After the current submission returns or times out, `getRankList({ board, period })` and `getMyRank({ board, period })` are called automatically to update the leaderboard and the personal rank respectively. Every time the leaderboard is reopened, the list is switched, or the period changes, the current view is refreshed; even if there are no new results or the write failed, the available read APIs are still queried. Ignore late responses from panels that have already been closed or from a previous tab.
3. When offline or the platform is unavailable, display the local device record, the last leaderboard, or an empty state, clearly indicating the source. Retain results pending synchronization, and reconcile per §4.2 when the write result is unknown. Manual retry can be used for fault recovery; the normal flow does not require tapping "Submit" or "Refresh" again.

**Verification**: Using a save with results pending synchronization, tap "Leaderboard" only once, and check the API call sequence and the score and personal rank shown on screen. After closing, have the mock server change the rankings; reopening should display the new rank, and the same result should be written only once. When a new save has no results, the leaderboard should still be viewable, and opening the page itself must not generate any score.

**Touch regression**: make the leaderboard query return slowly. While the finger is holding down "Back" or "Close", replace the loading state with 100 records, then release. Portrait, software landscape, and native landscape should all exit in a single tap. Host the scrollable list in a ranking panel with a stable height; the response should only update the content area, so that a centered dialog growing taller doesn't move the button being held. Also test opening the leaderboard while the settlement report hasn't returned yet — if there are updated scores, that sync must complete before querying the leaderboard.

---

## 5. RedNote-Dedicated Cloud Storage and Local Storage (9.46+ / 9.51+)

### 5.1 Native Device Save Files, One-Time Migration, and Recovery (9.46+ / `9460`)

Read [save-recovery.md](save-recovery.md) and then implement or merge upstream. 2026-11-18 contract: single key max 1 MB, 10 MB total; `data` is a JSON string, and the read/write encryption options must match; the `usedBytes` / `limitBytes` of `getStorageInfo()` are used for capacity pre-checks.

- Use the native Storage from a verified version and method. Do not substitute browser storage for the container interface; legacy browser archives are read only during one-time migration, with both the getter and JSON parsing guarded. For unknown versions, missing SDK, or low versions, display the real capability status — do not falsely claim that memory has been persisted.
- On the first read, check the current key, known legacy keys, and cached cloud archives; distinguish valid archives, confirmed empty, and read errors. The home page can be made operable first while background reads continue; before the read completes, you must not write a default archive that overwrites old progress. Late-arriving recovery is applied at a safe moment.
- Writes merge the latest dirty data, but must not let a pending request block the queue; after a timeout, read back to reconcile, retry failures with bounded backoff, and use immutable snapshots to prevent a late old request from overwriting the new archive. Only after the new snapshot passes validation should you confirm the migration and clean up old snapshots; keep at least one complete backup.
- When a single key exceeds the limit, use segmentation plus a final committed master record; insufficient total capacity must not be resolved by clearing all save files. Flush before leaving the page whenever possible — a single `pagehide` async request is not a guarantee that data has been persisted to disk.

### 5.2 Dedicated Cloud Storage `Cloud Storage` API (9.51+ / `9510` + allowlist)

Cloud storage is isolated on the platform side by "**user × mini-tool**"; the same RedNote account can restore its save files by opening the tool on a different device, and creators cannot view user storage contents. Cloud storage is still an internal beta capability and cannot serve as the sole save-file backend.

| API | Key input parameters | Return structure (`resolve`) | Core rules |
|---|---|---|---|
| `addCloudStorage` | `{ collection: string, items: [{ content: object }] }` | `{ data: [{ id, status }], errMsg }` | **Note: `content` must be an object (passing a string causes a local error)**; `id` is a 24-character hexadecimal string generated by the server; **per-item results correspond one-to-one with the inputs by position** (do not use the returned `id` for mapping; when `UNKNOWN` and the backend does not return `id`, `id` is `""`); `status` is `"SUCCESS" \| "FAILED" \| "UNKNOWN"` |
| `updateCloudStorage` | `{ collection: string, items: [{ id: string, content: object }] }` | `{ data: [{ id, status }], errMsg }` | **Batch whole-row overwrite (not field merge)**! Unsubmitted fields are not retained; fields you want to keep must be submitted together; duplicate `id` within the same batch is forbidden; no version validation (with concurrent writes from multiple clients, the later write wins) |
| `queryCloudStorage` | `{ collection?: string, ids?: string[], cursor?: string, limit?: number }` | `{ items: [{ id, collection, content }], nextCursor?, hasMore?, errMsg }` | Supports three query modes: `collection + ids` (non-empty, non-duplicate) point query (`collection` required, no pagination fields returned), passing only `collection` for category pagination (default `limit: 20`, last page does not return `nextCursor`), or passing neither for pagination across all categories. A read failure fails the entire `reject`; only `items: []` means there is genuinely no data |
| `removeCloudStorage` | `{ collection: string, ids: string[] }` | `{ data: [{ id, status }], errMsg }` | Batch hard delete by `id` is irreversible but idempotent (succeeds even if the target does not exist); **duplicate `id` is rejected locally by the SDK (`errCode: 10001`, the request is never sent)**; ensure there are no in-flight writes before deleting |

#### Cloud storage quotas, rate limits, error codes, and preview fallbacks

1. **Quota and rate-limit ceilings**:
   - **Per-batch item limit**: at most **100 items** per batch (`items` / `ids`; exceeding the limit returns `errCode: 1002`).
   - **Per-item size limit**: A single `content` must not exceed **64 KB (65536 bytes)** after JSON serialization (UTF-8) (returns `errCode: 1003` when exceeded). Store only the necessary fields in save-type data and strip out static configuration; for oversized saves, split them yourself into a main record + segment records.
   - **API rate limiting**: Rate limits are applied per "mini-tool × API" dimension, defaulting to **150 QPS** per API per mini-tool (one batch call consumes one unit of quota; exceeding it returns `errCode: 2009` and occurs before authentication). Writes must be throttled and merged locally; do not call this directly inside the game loop.
2. **Batch writes are non-transactional & unknown-state reconciliation**:
   - A top-level `resolve` (including the `errCode: 2003` partial-success case) does not mean every item succeeded; you must check `res.data[i].status` item by item.
   - When you encounter `errCode: 2004` or a single `status === "UNKNOWN"`, **it is strictly forbidden to blindly resend `addCloudStorage`** (this would create duplicate records). You should first reconcile via `queryCloudStorage` and reuse the same confirmed snapshot/segment; do not overwrite old rows just because you received `id`. The reconciliation plan must not keep switching to new data as the player continues playing, and the confirmation result must correspond to the content actually submitted. When you encounter `errCode: 2001` (storage read/write failure) or `2005` (unique key conflict), you must not disguise it as "no data" and clear the player's local progress.
3. **Non-destructive progress merge (Merge Highest Progress)**:
   - After traversing the complete pagination, merge according to business semantics: permanent unlocks/collections/highest scores can take the maximum value or the union; wallet, consumables, and the current run follow the winning save. First consider rebirth generation count and long-term progress, then compare save time if progress is equal; preserve level seeds/generation versions along with frontier/revisit/side-quest states, and an unfollowed item must not be reactivated by an old save. An empty list does not delete the locally confirmed cloud save; do not write a new save when a read fails or pagination is incomplete.
4. **No whitelist / review preview environment fallback**:
   - When unauthorized (`1006`), hide the cloud entry and let device saves work independently; when a method is missing or the version is insufficient, honestly state that the capability is unavailable. Only prompt "Saved on this device" after a native device save is confirmed; in-memory data, pending requests, partial writes, and failures do not count as a successful save, and do not automatically create an empty backup that overwrites old data. For recovery, capacity segmentation, and upstream merge checks, see [save-recovery.md](save-recovery.md).

---

## 6. Sharing incentives for posting a note and saving to the photo album (`postNote` / `writeTempFile` / `saveImageToPhotosAlbum`)

For detailed incentive compliance principles, see [note-rewards.md](note-rewards.md). The following points must be followed in code implementation and review troubleshooting:

1. **Three note modes and the standard media pipeline (Canvas → temporary file → post note / save to album)**:
   - `window.xhs.miniTool.writeTempFile({ data })` supports writing the Base64 of `png / jpeg / webp / gif / mp4`, or a Data URI with the `data:` prefix, to a local temporary file, and returns `{ filePath }` (use-and-discard; it cannot be persisted).
   - `window.xhs.miniTool.postNote` supports three types of `pageType`:
     - **Video note (`pageType: "video_publish"`)**:
       ```js
       await window.xhs.miniTool.postNote({
         title,
         content,
         pageType: "video_publish",
         mediaInfo: {
           video_resources: {
             video_url: videoFilePath, // Must be the local path returned by writeTempFile(mp4DataUrl)
             ...(coverFilePath ? { cover_url: coverFilePath } : {}), // Pass this only when writeTempFile(coverDataUrl) successfully returns a filePath; never pass the raw data:image/... string
           },
         },
       });
       ```
     - **Live photo note (`pageType: "slides_edit"`, client-side `9.43+`)**:
       `mediaInfo: { live_photo_sources: [{ url: coverFilePath, video_url: videoFilePath }] }` (groups 1–18).
     - **Image-and-text note (`pageType: "photo_publish"`)**:
       `mediaInfo: { image_resources: [{ url: coverFilePath || coverDataUrl }] }` (1–18 images; `url` may be a local `filePath` or `data:` URI).
     - **Save to album**: `window.xhs.miniTool.saveImageToPhotosAlbum({ filePath: coverFilePath || coverDataUrl })`.

2. **Four high-frequency root causes and mandatory fix specifications for video sharing (`video_publish`) degrading to image posting (`photo_publish`) on physical devices**:
   - **Root cause A (`postNote` short timeout falsely triggers `catch` image-and-text downgrade override)**:
     The success callback of `postNote` only resolves **after the native publishing page is invoked and the user taps Publish inside the native editor** (typically taking several seconds to tens of seconds). If the code places `await callXhs("postNote", { pageType: "video_publish", ... }, 420)` inside `try { ... } catch {}` and writes a fallback `postNote({ pageType: "photo_publish" })` below `catch`, then as soon as the native video publishing page launches `420ms`, it will throw an error because it times out waiting for user action and enter `catch`, immediately calling `photo_publish` to override the native video editor with the image-and-text publishing page!
     - **Iron rule for fixes**:
       1. The optimistic reward is still granted immediately on the tap frame (`t = 0ms`) and must never block the UI;
       2. `writeTempFile` involves decoding MP4 / PNG files ranging from hundreds of KB to several MB and writing them to phone flash storage; it must use a dedicated disk-write timeout (e.g., `FILE_IO_TIMEOUT_MS = 5000ms`) and must not reuse the `400ms` timeout;
       3. Once `tmpVideo.filePath` succeeds and `postNote({ pageType: "video_publish", ... })` has been called, **it is strictly forbidden to continue falling back to `photo_publish` after `postNote` times out or throws an error**! Downgrade to `photo_publish` only when `writeTempFile` fails to produce `videoFilePath`.
   - **Root cause B (`video_resources.cover_url` mistakenly passes `data:image/png;base64,...`)**:
     Unlike `image_resources[].url`, which supports Data URIs, `video_resources.cover_url` requires the local file path returned by `writeTempFile`. If `coverDataUrl` is passed directly into `cover_url` when the cover `writeTempFile` fails, it will cause `video_publish` parameter validation to fail. **Fix**: Strictly distinguish between `coverFilePath` and `coverDataUrl`, and pass `cover_url` only when `coverFilePath` is non-empty.
   - **Root cause C (iOS WKWebView `MediaRecorder('video/mp4')` with `safetyTimer` too short and MIME prefix carrying `codecs`)**:
     The iOS hardware encoder (`VideoToolbox`) needs `400ms–900ms` to mux the `moov` box and complete `FileReader.readAsDataURL` after `recorder.stop()`. If `safetyTimer` is set to `durationMs + 450ms`, it will forcibly abort before `onstop` completes and return `null`. **Fix**: Relax `safetyTimer` to `durationMs + 2500ms`, call `videoTrack.requestFrame?.()` on every frame, and uniformly normalize the header of the read Data URI to `'data:video/mp4;base64,' + b64` (stripping the `;codecs=avc1...` parameter) to ensure `writeTempFile` accurately identifies it as `.mp4`.
   - **Root cause D (Android WebView's `MediaRecorder` only supports `video/webm`, not `video/mp4`)**:
     Many Android WebViews return `false` from `MediaRecorder.isTypeSupported('video/mp4')` (only supporting `video/webm`), while `writeTempFile` only accepts `mp4` and not `webm`. **Fix**: Adopt a dual-layer recording pipeline — first try the hardware `MediaRecorder('video/mp4')`; when it is unavailable or returns empty, automatically fall back to a **pure JS H.264 Constrained Baseline (`avc1.42C01E` `I_PCM` macroblocks, BT.601 studio-swing `16..235` YUV420p with anti-emulation-prevention byte escaping + `faststart` `ftyp + moov + mdat` ISO-BMFF muxing) encoder**, which can composite a 100% compliant `data:video/mp4;base64,...` video stream from a 2D Canvas within `< 40ms` in any Android / iOS WebView and desktop previewer (verified with zero-error decoding by `ffprobe` and Apple's `AVFoundation` `avconvert`).

3. **Reasonable step/prop incentive design**:
   - You can offer "post a note for +5 steps to continue" in the **out-of-steps / level-failure popup**, offer a "post a note to claim a +3-step head-start booster pack" in the **home page / level select / in-game top bar**, and offer "share a dynamic video battle report to claim rewards" in the **level-clear settlement / interactive theater popup**.
   - Set a daily reward cap (e.g., at most 3 incentivized actions per day), and you **must 100% preserve the free restart, free next-level, and normal level-clear paths**; posting a note must not be forced in order to continue playing.
4. **Calling `navigator.clipboard` is absolutely forbidden**:
   - **Never** call `navigator.clipboard.writeText(...)` or `document.execCommand("copy")` in the browser fallback branch where `postNote` is unavailable! The container disables the clipboard API, and the static audit script `audit-minitool.mjs` will directly report an error and block it (`PROBLEMS: - clipboard in assets/app.js`).
   - In a review preview environment without `postNote` / `saveImageToPhotosAlbum`, clicking "Publish a RedNote note" or "Save the poster to the album" should directly complete the preview loop (grant preview-mode step rewards + show a Toast prompt), ensuring the button is 100% clickable and the state is verifiable.

---

## 7. New capabilities in 9.53+: card/image sharing (`share`), in-package `Worker` and `assets/` main package size optimization

### 7.1 Mini-tool card and specified image sharing (`window.xhs.miniTool.share`, client `9.53+` / `9530`)

- **APIs and parameters**:
  - `await window.xhs.miniTool.share({ type: "card" })`: Share the current mini-tool card (the mini-tool identity is bound automatically by the container; no need to pass a tool ID).
  - `await window.xhs.miniTool.share({ type: "image", image_resource })`: Share a specified image generated by the mini-tool (`image_resource` is required; supports a `data:image/...` Base64 Data URI or the local file path returned by `writeTempFile`; **for in-app direct messages only** — for off-platform channels, the container uses an H5 poster generated from a screenshot of the current page).
- **Error codes and constraints**:
  - `10001`: Parameter error (`type` is invalid, or `type="image"` was not passed as a string `image_resource`)
  - `15501`: Image parsing/format/path permission/size validation failed, or the source is unsupported (including network URLs)
  - `15502`: Panel display failed, simulator not supported, called in a non-fullscreen container, or called again before the sharing flow has finished
  - `15503`: Sharing frequency limit reached (at most **10** shares per day per user for the same mini-tool)
  - **Note**: Available only in fullscreen containers (the share panel is not shown in half-screen); a successful callback means the user triggered the share action, not that the message was ultimately delivered; when a lower version or simulator is not supported, you can gracefully fall back to `postNote` or `saveImageToPhotosAlbum` + local optimistic feedback.

### 7.2 In-package Dedicated `Worker` (client `9.53+` / `9530`) and `assets/` main package size optimization (`9.53.3+` / `9533`)

1. **Dedicated `Worker`（`9.53+`）**：
   - Only referencing a classic `.js` script (`new Worker("./assets/worker.js")`) uploaded in the package is supported; `type: "module"`, external URLs, `blob:` / `data:`, SharedWorker, and Service Worker are not supported.
   - Each page may have at most **1** Worker instance at a time (exceeding it throws `QuotaExceededError`); after a page stays hidden continuously for 30 seconds the platform automatically reclaims the Worker (you can listen for the reclamation notice via `worker.onTerminate(cb)` and recreate it after returning to the foreground).
   - **High-consumption flag**: whenever `new Worker(...)` is actually called, you must mark `{"is_high_consumption_scene": true}` in `mini_tool.json` at the package root directory.
2. **`assets/` static-asset main-package size optimization strategy (`9.53.3+`)**:
   - Place large, non-first-screen, or lazily loadable images, fonts, etc. as **standalone files** (without Base64 inlining) in the `assets/` directory and reference them with local paths (such as `./assets/...`); after the complete package is uploaded, the platform automatically enables main-package size optimization for `assets/` within the scope where this strategy is enabled (reducing what is downloaded together with the main package when the mini-tool is opened).
   - Resources that the first screen strongly depends on and that are small in size may be kept outside `assets/` and delivered with the main package; because resources participating in the optimization are not guaranteed to be available offline immediately, pages should prepare placeholder rendering or retry fallbacks for resource load failures.
