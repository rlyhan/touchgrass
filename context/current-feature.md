# Activity Challenges — Stage 1: Challenges and materials as content

## Summary

Add an optional, ordered `challenges` array and an optional `materials` list to Activity in Sanity. Each challenge has a title, short instructions and a list of typed inputs. The activity page shows materials as a bullet list and challenges as a numbered checklist where only the first challenge is active. No progress is saved yet. Full design and later stages: [discovery/activity-challenges.md](./discovery/activity-challenges.md).

## Parent Branch

## Requirements

- **Sanity schema** (`apps/sanity/schemaTypes/activity.ts`):
  - **`materials`:** optional array of strings, shown as a bullet list.
  - **`challenges`:** optional array of inline `challenge` objects, each with:
    - `title`: string, required.
    - `instructions`: text, 3 rows, optional.
    - `inputs`: array of inline `challengeInput` objects, max 4.
  - **`challengeInput` fields:**
    - `label`: string, required. Phrased as a question, e.g. "What is your cookbook called?".
    - `kind`: string list `confirm | short_text | long_text | url | file`, required.
    - `required`: boolean, default `true`.
    - `maxLength`: number, optional, only shown for text kinds.
    - `allowedHosts`: array of strings, optional, only shown for `url`.
    - `accept`: array of `image | pdf`, optional, only shown for `file`.
  - **Validation:**
    - Max 8 challenges.
    - Every challenge before the last has at most one input, and it must be `confirm`, `short_text` or `long_text`. No inputs means "tick it off".
    - The last challenge can have up to 4 inputs of any kind, and needs at least one required `long_text`, `url` or `file` input.
- **Types** (`packages/types/index.ts`): `ChallengeInputKind`, `ChallengeFileType`, `ChallengeInput`, `ActivityChallenge`; `materials?: string[]` and `challenges?: ActivityChallenge[]` on `Activity`. The kind lists live in `constants.ts`.
- **Catalog** (`packages/core/src/catalog/`): project `materials` and `challenges` in the GROQ query, mapping `_key` to `key` for both challenges and inputs. Add both to `sanityActivitySchema` and `activitySchema`, with null becoming undefined.
- **Mocks** (`packages/mocks/recommendations.ts`): materials and challenges for "Compose a 1-Minute Song" (4 challenges) and "Develop a Personal Cookbook" (4 challenges, with a final step asking for one required photo and one optional photo).
- **Activity page** (`apps/mobile/app/(authed)/activities/[slug].tsx`):
  - A "Materials" bullet list, shown when non-empty.
  - A "Challenges" section, shown when non-empty, via `ChallengeList`:
    - Under the heading: "To complete this activity, complete the following challenges."
    - Each challenge is a checklist row with a numbered circle and its title.
    - The first (current) challenge has a grey background, its instructions and "Tap to begin the challenge".
    - The other challenges are dimmed.
  - Instructions keep rendering unchanged.
- **Tests:**
  - Catalog: challenges and materials parse; null fields become defaults; unknown input kinds drop the activity; Sanity values merge onto mocks.
  - Activity page: the materials and challenges sections render, and are hidden when absent or empty.

## Notes

- Challenge definitions live only in Sanity. User progress (stage 2+) will reference them by `key`, which comes from Sanity's `_key`, so mock keys must also stay stable.
- Challenges aren't tappable yet; their screens are part B of this stage.
- The numbered circle becomes a tick when a challenge is completed. That comes in stage 3, when progress exists.
- The director activity, authored in Sanity, splits into "Choose a director" and "Choose two films" challenges, each with one short text question.
- The schema still needs deploying to Studio. That's a dataset change, so confirm before running it.
