---
name: paean-work-score
description: Review an 8x work on the editorial scale from −10.0 to +10.0. Use for pre-release reviews and version comparisons of games, remixes, autoplay trailers, interactive tools and 3D assets. Assess platform rights, SDK use, commercial viability, and evidence from JSONL and Git.
---

# 8x Work Self-Assessment (Cursor)

Review the specific work and revision the user selected. Record its name, type, version or commit, source and actual test environment. For a published work, identify whether you tested a local build or the live release. Base the review on available evidence and applicable local checks.

> **Using this skill in Cursor.** Install this directory under `~/.cursor/skills/`
> or the project's `.cursor/skills/`. Cursor also discovers `.agents/skills/` and
> compatible Claude/Codex roots; avoid duplicate installations of the same skill.
> Find it in Customize → Skills, or type `/paean-work-score` in Agent chat.
> Keep scripts and references beside this file and resolve their paths from this directory.
> Run commands in the project directory when the workflow requires project files.
> Local global skills are not automatically available to Cloud Agents; use project skills
> or the user's chosen Cursor sync setup for remote work.

## Scoring

Use the [ten-dimension rubric](reference/rubric.json). Each dimension contains five checks. Score each check in tenths using the following anchors.

| Points | Evidence |
| --- | --- |
| +0.2 | Direct evidence shows that the work fully meets the criterion. |
| +0.1 | The work demonstrably meets part of the criterion. |
| 0.0 | The result is neutral, inapplicable, unverified or unmet. State which applies. |
| −0.1 | Testing demonstrates a specific, localized adverse effect. |
| −0.2 | A serious adverse effect is reproducible, or direct evidence contradicts the work's claim. |

Add the five marks for a dimension (−1.0 to +1.0), then add the ten dimensions (−10.0 to +10.0). Keep one decimal place. Each extreme requires evidence for all 50 checks. Count each defect once. For example, +0.2, +0.2, +0.1, 0.0 and −0.1 give a dimension score of +0.4. Human editors currently use integers from −10 to +10. Label the source of each score when comparing an agent review with an editorial decision.

An open license earns 0.0 on the exclusivity check. A claim of exclusivity that conflicts with retained upstream rights can warrant a deduction. Missing audience metrics, a paid offer, older Git records or a low-end device test are evidence gaps. For a deduction, record the revision, reproduction steps and impact. Examples include charging after a failed purchase, a reproducible blank screen on the declared minimum device, or a submitted history that contradicts the work's contents.

## Gathering evidence

Play or use the work. Inspect representative code, asset generators, licenses and available private creation records. Cite file locations, commits, test conditions and measurements, license provisions or specific observed player behavior. Protect session contents, identities and credentials. If only a public page is available, score observable behavior and identify the missing source and history evidence.

Use code size to describe the scope inspected. For claims about frontier-model capability, use a dated, repeatable benchmark for comparable work. For claims about a popular meme, identify its audience and its connection to play. Award 8x exclusivity credit only where the existing agreement covers the relevant rights and is consistent with upstream and open licenses. For payment and SDK checks, use an authorized environment and distinguish simulation results from live observations.

Adapt checks to the type of work. For a tool, exercise real tasks, complex input, recovery and repeat use. For a 3D asset, verify regeneration, geometry, materials, multiple views, integration and performance budgets. For a programmatic trailer, verify its director code, shot progression, actual gameplay outcomes and replay. Explain the equivalent check and use the same scale.

## Calculating and reporting the result

```sh
node "$SKILL_DIR/scripts/score.mjs" --template > review.json
node "$SKILL_DIR/scripts/score.mjs" review.json
```

Fill in a mark and evidence for each of the 50 checks in rubric order before running the second command. Report the revision, total, ten dimension scores and the strongest evidence or gap for each. Identify two or three improvements and how to retest them. Use the same criteria across revisions and distinguish changes in the work from newly available evidence. Label the result as an agent self-assessment. Use platform records for certification or ranking outcomes.
