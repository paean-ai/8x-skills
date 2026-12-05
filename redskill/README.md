# Red Skill edition

`paean-rednote-create` is the English-language creation guide for RedNote. By default it produces a working local project and an offline mini-tool ZIP. On request, it can also produce an 8x edition, demo materials or a public release.

## Build the package

Run these commands at the repository root with Node.js 18 or later. The builder has no additional dependencies.

```bash
node scripts/build-redskill.mjs
node scripts/build-redskill.mjs --check
```

The directory `dist/redskill/paean-rednote-create/` contains the complete installable skill. The archive `dist/redskill/paean-rednote-create-0.1.0.zip` contains the same files with `SKILL.md` at its root.

The source directory `paean-rednote-create/` holds the edition-specific entry and references. The builder puts the canonical workflows listed in `release.json` under `workflows/`, preserves their directory structure, and includes the root LICENSE and a SHA-256 manifest. This includes `paean-tts` for demo narration and speech assets for the 8x edition. Running that workflow requires Node.js 20 or later and the creator's Paean account. The build itself runs offline and does not use credentials or run the installer.

Use `--out <directory>` for a temporary build. Inside the repository, output must go under `dist/`. The builder only replaces directories it previously marked as its own. Use `--check` to compare the existing directory and ZIP with current sources without writing files.

## Maintain the edition

- Edit `paean-rednote-create/` here for the RedNote entry and platform-specific guidance.
- Edit shared scripts, references and workflows in `claude-code/`. Run `node scripts/sync-variants.mjs` to refresh the client copies, then rebuild the package.
- Edit `release.json` to change the version or included workflows. Identical source files produce identical ZIP bytes. The manifest identifies the actual source files and hashes, including local edits.
- Deliver the built directory or ZIP. Keep generated `dist/` files out of Git.

```bash
node --test tests/redskill-bundle.test.mjs
node --test tests/*.test.mjs
```

See the [delivery guide](paean-rednote-create/references/delivery.md) for listing copy, dependency disclosures and outstanding platform checks. Support for uploading `.mjs` files, review outcomes and discovery by a particular agent require checks on the target platform. The development tools and the offline mini-tool runtime have different dependency requirements.
