# Current Feature

## Optional height and build

Hide height and build from onboarding and store them as `NULL` until the
recommendation engine uses them. Build is already nullable, so only `height_cm`
needs a migration. Ship the backend before the client so deployed apps keep working.

### Stages

- [x] **1. DB + API.** `profiles.height_cm` drops `NOT NULL`;
      `POST /profile` accepts `heightCm` as null or omitted and stores `null`.
      Migration not yet generated: wait for `feat/activity-challenges` (`0003_user_activities`)
      to reach `qa`, rebase onto `qa`, then run `db:generate` (expect `0004`). Don't migrate
      any shared database from this branch before then.
      Deploy: run `db:migrate` against QA Neon, then `fly deploy` the QA API.
- [ ] **2. Mobile.** Remove the Height and Build fields from `basic-details.tsx` and from
      `canContinue`; remove the `heightCm` check in `loading.tsx`; send `heightCm: null` when empty.
      Keep `BUILD_OPTIONS`, form types and constants so the fields can be restored.
- [ ] **3. Release.** Changelog, version bump, clear this file. Prod order: migrate prod DB →
      deploy prod API → release client.
