# Recover RedNote saves and preserve fixes across upstream merges

Used to troubleshoot "save lost on reopen" or "never saves", to integrate device/cloud saves, or to merge a new upstream version into an existing RedNote work. Originates from the 2026-11-18 fix for Tekken Jailbreak; the platform contract and this project's parameters are recorded separately, and other works are not required to copy the fields, timeouts or snapshot counts verbatim.

## Platform boundaries

The following is based on the [official Storage documentation](https://miniapp-sandbox.xiaohongshu.com/minitool/doc#s3-7) and [cloud storage documentation](https://miniapp-sandbox.xiaohongshu.com/minitool/doc#s3-16) verified on 2026-11-18. Re-check the online contract before implementing.

| Capability | Constraints and impact |
| --- | --- |
| Device Storage | Client 9.46.0+; max 1 MB per key, max 10 MB for all caches of the mini-tool; `data` is a JSON string, reads and writes are consistent with `encrypt` |
| Device capacity | `getStorageInfo()` returns `keys`, `usedBytes`, `limitBytes`; pre-check against the actual byte limit, and do not arbitrarily interpret MB as a larger binary limit |
| Cloud storage | Client 9.51+, still in closed beta and requires authorization; hide the cloud entry on 1006, keep the device save capability, and it cannot be the only save method |
| Cloud size | Each `content` is at most 65,536 bytes of UTF-8 after JSON serialization; at most 100 items per batch; this is not a character-count limit |
| Cloud reads | Default 20 items per page; iterate `nextCursor`, the last page does not return this field. A read failure is not an empty list, and incomplete pagination must not be treated as having no old save |
| Cloud writes | Batches are non-transactional; check SUCCESS / FAILED / UNKNOWN per item; `updateCloudStorage` overwrites the whole row with no version check, so a late stale request may overwrite newer progress |
| Cloud rate limits | Default 150 QPS per mini-tool per API; throttle automatic backups and do not call in the frame loop; this official page does not promise a per-user total capacity |

Do not use localStorage, sessionStorage, IndexedDB, Cookie or the Cache API in place of container saves. Legacy browser data may only be used for one-time migration reads, and property getters must also be wrapped in exception protection. When the version is unknown or the SDK/method is missing, show that the capability is temporarily unavailable and allow retry; on low versions prompt an upgrade. Memory only holds the current session and must not be displayed as "saved on this device".

## Reading and old save restoration

- Record "not fully read / read failed", "confirmed no old save" and "valid old save" separately; do not use `catch => {}` or `null` to disguise a failure as a new player. While the old save has not been fully read, do not write a new save by default to that storage target.
- You may first show an operable home page and attract demo, with temporary progress held in memory; UI response time is not the same as storage completion time. Do not treat the 420–800 ms first-screen wait as grounds for voiding the old save or creating a new one.
- On first migration, reconcile known historical keys, the current key, cached cloud profiles, and any other valid backups. The existence of a new key does not mean progress is complete, and the old key must not be ignored on that basis. Type errors, malformed JSON, and missing segments do not count as valid profiles; other complete copies should still be tried. Interface read errors must preserve the original data and retry.
- Keep the original copy before merging; only record the migration as complete after the new format has been fully written and confirmed by reading it back. Afterwards, prefer the verified new snapshot to avoid replaying old rewards, old wallet state, and old items on every launch.
- Background recovery must not abruptly replace the world currently being controlled. First protect the recovery candidate and the new progress, then apply it on the home screen, while paused, or at another clearly safe moment; rebind references held by levels, inventory, quests, etc., and release input — you cannot simply change the level number in the UI.
- Neither an empty list nor a failure from a cloud query should delete the confirmed cloud profile stored locally. The recovery ceiling is the set of valid copies that still exist; you cannot promise to recover data that has already been entirely cleared or overwritten. Creators cannot directly read other users' cloud saves.

## Writing, Retries, and Capacity

1. Separate the latest dirty data from in-flight requests; serialize or coalesce writes, and do not clear the dirty flag until success. Reads, writes, and read-back verification all have bounded waits, and the queue is released after an exception; late SDK injection, returning to the foreground, network recovery, and user retries must all keep working.
2. A timeout only ends the wait; it does not cancel the host write. Use immutable versioned snapshots or an equivalent mechanism that prevents stale requests from overwriting newer data; retries of the same snapshot must keep the key and content consistent, and the same key must not be reused to write updated content. After receiving a failure/lost receipt, you can still read back that key, and success is confirmed only when the content matches.
3. Split large profiles by the UTF-8 size of the final JSON, accounting for the extra bytes of escaping, metadata, and the segment list. Write and confirm all segments first, then commit the main record last; during recovery, accept only segments that are complete and belong to the same snapshot. Segments solve the per-item limit but do not remove the total capacity limit.
4. Keep multiple complete snapshots; cleanup targets only data owned by this feature. When capacity is tight, still retain at least one verified complete profile; on that basis, older snapshots and orphaned segments without a main record may be cleaned up, while protecting the current in-flight plan. Do not use `clearStorage()` to free space, and do not delete the only old profile first before attempting a new write.
5. For a cloud UNKNOWN, query and reconcile first, reuse the already confirmed identical content/segments, and fill in missing items; do not blindly add new entries or switch to overwriting the old row. If the player continues playing during the retry, complete reconciliation of the original snapshot first, then handle the updated data; the confirmed state must correspond to the content actually written.
6. Automatic retries use bounded backoff, keep the button operable, and display the unsaved state. Without authorization, do not loop force-opening the cloud entry point; read failures, insufficient capacity, partial writes, and lost receipts must not all be reported as a successful save. Flush as much as possible before leaving the page; a single asynchronous `pagehide` cannot be treated as a guarantee of persistence.

Parameters for this example: a 5-second cap for device calls, 2–30 second backoff after failure, and typically three complete device snapshots retained; cloud failures use 5–60 second backoff, with normal backups on the order of minutes. The home screen waits at most 400 ms before displaying, but background old-profile reads continue, and device writes are blocked until they complete. These are engineering choices, not hard platform limits.

## Merging Progress Does Not Mean Taking the Maximum of Every Number

High scores, unlocked collectibles, and permanent abilities may take the maximum/union per business rules; the wallet, consumables, pet food, equipment slots, quest states, and current dig should follow the winning save — spent money and consumed items must not be resurrected. Compare rebirth/reincarnation generation first, then compare the game's long-term progress; at equal progress, consider save time to avoid an old profile with "more clues" overwriting a new session the player deliberately started. Consecutive item recycling/withdrawal must preserve deduplication or consumption records.

Follow relationships use the latest confirmed relationship; an unfollow must not be reactivated by an old cloud profile, and one-time rewards and already spent balances must not be granted again. Merging must preserve frontier levels, revisit/side-quest states, level seeds, and the game generation version at the same time; you must not mismatch levels and running worlds across two profiles.

## Preserve Fixes When Merging Upstream

Use the existing RedNote-adapted version as the working base, and perform a diff merge against the old upstream, the current adapted version, and the new upstream. Do not overwrite the entire directory with `src`, or replace the local adaptation layer with the new upstream's browser/Paean storage.

- First read the project's `AGENTS.md`, save documentation, old key list, and verification scripts, and save the current source code and ZIP baseline.
- Preserve the device/cloud adaptation layer, startup read/write isolation, safe recovery timing, failure prompts/retry, snapshot and segmented protocol, legacy save migration, and economy/follow merge semantics; the implementation may be refactored, but behavior and compatibility must not be lost.
- When upstream adds profile, run, favorites, equipment, side-quest, revisit, or generated-version fields, wire them into loading, normalization, serialization, and merging; do not treat an old complete save as a simplified save containing only the level count.
- Do not change the save key, clear data, or delete old fields across versions. If a format change is truly required, add a verifiable one-time migration; keep a copy of the old save until the new save is confirmed.
- Also preserve the entry/touch, attract demo, follow verification/recycling, and leaderboard auto-submit/refresh and plausibility filtering already fixed for this project, so that save fixes are not overwritten by the large-file merge.
- Run save-failure tests and the normal full flow on the final merged ZIP; record the ZIP SHA-256, and do not use the previous package's test report to endorse the new package. Keep the delivery scope requested by the user; ZIP delivery does not automatically authorize upload or submission for review.

## Minimum regression matrix

Cover the following observable results per implementation; report fault injection, regular browser, legacy WebView, official simulator, and physical device results separately.

| Scenario | Result that must be observed |
| --- | --- |
| Browser storage getter throws, SDK arrives late / version unknown / low version | Entry remains operable; capability prompts are truthful; retry is possible once the SDK is ready; no new browser persistence writes |
| Native read is slow, refuses, or never returns while a new game starts | The original copy is not overwritten; after recovery, resume at a safe moment and input is not locked |
| New key at level 1, old key at higher progress; only cached cloud save exists | Find the more complete progress and persist it; three restarts do not re-issue rewards or roll back spent coins |
| Write refused, permanently hung, receipt lost, late old request | Queue is not permanently blocked; automatic/manual retry works; read-back confirmation; restart does not regress to a late old write |
| Corrupted new snapshot, partial segments, insufficient device quota, and orphan segments | Fall back to the complete save; do not accept a half save; keep the most recent complete backup and clean up only data it can clean up itself |
| Cloud second page has an old save, paging fails, UNKNOWN, game continues during retry | Merge all pages; do not write on read failure; reconcile against the fixed original plan; completion status matches the actual snapshot |
| Large save with Chinese/emoji/line breaks, device >1 MB, cloud >64 KiB | Every entry's actual UTF-8 size is compliant, and segmented round-trip content is identical; new device/restart recovery succeeds |
| Pause/Resume, active restart, language reload, revisit/side story, pick up items, unfollow | seed/progress/wallet and consumption semantics are correct, UI and input restored; existing platform fixes not regressed |

The "Iron Fist Jailbreak" case in the RedNote workspace `rednote-1107/brickfist-breakout/`: `SAVE-RECOVERY.md`, `scripts/verify-save-storage.mjs` (19 fault cases), `scripts/verify-save-zip.mjs` (9 ZIP recovery cases), `scripts/verify-minitool.mjs`, `qa/save-recovery-20261118/`. These counts are the evidence for this round, not fixed metrics for all works. The existing achievement prompt queue delays regular Toasts; isolate preceding prompts when testing button feedback, and do not treat the 2-second wait from an old test as direct evidence of button failure, nor delete game prompt logic just to pass tests.
