---
name: paean-edit
description: Resume editing a Paean Apps Square work you published. Find your work by title or URL, download its original workspace, and release changes to the same listing and play URL. Use paean-remix when creating a separate downstream work.
---

# Paean Edit (Cursor)

Use this skill for requests such as “Pull my published 8x game and fix the controls.” Checkout opens the publishing account’s workspace for local editing and keeps the original Square app and workspace IDs.

> **Using this skill in Cursor.** Install this directory under `~/.cursor/skills/`
> or the project's `.cursor/skills/`. Cursor also discovers `.agents/skills/` and
> compatible Claude/Codex roots; avoid duplicate installations of the same skill.
> Find it in Customize → Skills, or type `/paean-edit` in Agent chat.
> Keep scripts and references beside this file and resolve their paths from this directory.
> Run commands in the project directory when the workflow requires project files.
> Local global skills are not automatically available to Cloud Agents; use project skills
> or the user's chosen Cursor sync setup for remote work.

## Open the project

Use Node 18.3+ and the bundled `scripts/edit.mjs`. Run `paean status` if the active account is unclear. For automation, the helper accepts `PAEAN_AUTH_TOKEN`, `PAEAN_API_KEY` or `PAEAN_CREDENTIALS_FILE` with the same precedence as `paean-publish`.

```bash
node "$EDIT_SKILL_DIR/scripts/edit.mjs" --list
node "$EDIT_SKILL_DIR/scripts/edit.mjs" "$WORK_URL" --dir ./my-game
```

- Use the immutable Square hash, an 8x.gg app link, or the site's `<handle>.clide.app` or `<handle>.8x.gg` URL. The helper resolves hostnames by handle. For a title, use `--list` to see up to 200 of the current account’s works. If several titles match, identify the intended URL before checkout.
- Prefer the author’s existing local project when available, especially if it contains source or Git history that was never uploaded. Run the helper from that project or pass its path to `--dir`. A matching binding returns `action: "resume"` and keeps local edits. For a fresh checkout, choose a new directory or use the default `paean-edit-<hash>`. Add `--dry-run` to check the account, destination and binding without writing files.
- Authenticated Square detail must identify the caller as the publisher and supply the original workspace hash. An account with play or purchase access alone cannot edit the original. If verification fails, check the publishing account and link. Hosting-only sites have no Square workspace binding.
- Checkout reads the owner’s file list and binary-safe raw-file endpoint, including build sources stored in the workspace even if excluded from deployment. It skips local Git and `.clide` state and rebuilds the publish binding from the API. If only build output was uploaded, that is what can be recovered here. A truncated list or files changing during download stop the checkout.

Implement the requested changes in the returned `targetDir` and test them locally. For a compiled project, rebuild its original deployable subtree. If the user asked only for editing, finish with the local result.

## Release to the original work

When the user requests publication, run the current `paean-publish` helper from the project root, using the `squareAppHashKey` returned by checkout. Keep the `.clide/publish.json` binding with the project.

```bash
node "$PUBLISH_SKILL_DIR/scripts/publish.mjs" --dry-run --update "$SQUARE_HASH"
node "$PUBLISH_SKILL_DIR/scripts/publish.mjs" --yes --update "$SQUARE_HASH"
```

Check the dry-run’s target and entry point. The update verifies ownership, the workspace binding and the deployed layout before upload. If another checkout has published a newer revision, pull into a fresh directory, merge the local changes there and retest. An absent publish artifact leaves the checkout available for local work. Preserve pricing, products, visibility and upstream attribution when changing code.

The publisher uploads files from the selected release directory. For example, if the published directory is `dist/`, rebuild it and save edits to `src/` in the author's source repository. Workspace ZIP import adds and overwrites files. For changes that delete or rename a file, verify removal of the exact obsolete path in the original workspace before reporting the release complete.

After release, verify the returned Square hash and share the original work link. A separate downstream version is available through `/paean-remix` when the user requests one.
