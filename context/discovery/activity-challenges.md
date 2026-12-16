# Discovery: Activity Challenges & Progress Submissions

Status: discovery complete, decisions recorded in §9. Written 2026-12-05 on `feat/activity-challenges`.

---

## 1. What exists today

| Area | Current state | Relevance |
|---|---|---|
| Activity content | Sanity `activity` doc ([activity.ts](../../apps/sanity/schemaTypes/activity.ts)): title, slug, description, image, type, related_types, field, estimated_time, `tips[]` (max 3), `instructions[]` ({title, description}) | `challenges[]` goes here as a sibling of `instructions` |
| Catalog pipeline | GROQ projection in [sanity-source.ts](../../packages/core/src/catalog/sanity-source.ts) → Zod `sanityActivitySchema` / `activitySchema` ([catalog/schema.ts](../../packages/core/src/catalog/schema.ts)) → merged over mocks in [source.ts](../../packages/core/src/catalog/source.ts) | Every new field needs: GROQ projection, both Zod schemas, `Activity` type, and (for the 3 example activities, which are mocks too) mock data |
| Shared types | `Activity` in [packages/types/index.ts](../../packages/types/index.ts) | Add `ActivityChallenge`, `ChallengeInput`, progress types |
| To-do list | `profiles.todo_list text[]` of activity ids; `GET /profile/to-do`, `PUT/DELETE /profile/to-do/:activityId`; mobile module store [to-do-store.ts](../../apps/mobile/lib/to-do/to-do-store.ts) with optimistic toggles | Membership only — no progress, status or history. Progress needs real tables, not more array columns |
| DB | Drizzle + `drizzle-orm/neon-http`, one `profiles` table + better-auth tables, 3 migrations | **neon-http has no interactive transactions** — multi-statement writes must use `db.batch()` or a single CTE statement |
| API conventions | DI `Deps` handlers, Zod `schema.ts` per route, `requireUser`, per-route rate limiters, `express.json()` with default 100 kB body limit | Submissions follow the same pattern; set an explicit body limit |
| Activity page | [activities/[slug].tsx](../../apps/mobile/app/(authed)/activities/[slug]/index.tsx) renders instructions as a numbered timeline; has a commented-out "Start this activity" CTA | The timeline visual is the natural base for a challenge stepper. The route is a single file, so a nested challenges route means converting to `activities/[slug]/index.tsx` and re-checking the Vercel `_shell` rewrite |
| File tooling | No `expo-image-picker` / `expo-document-picker`; no object storage anywhere | File uploads are fully greenfield |
| Neon project `touchgrass` | `aws-ap-southeast-2`, 1 GiB branch logical size limit (looks like Free-tier limits) | Too small for files; Neon Object Storage not offered in this region (see §6) |
| API host | Fly `shared-cpu-1x`, 256 MB, suspend-on-idle | Must not proxy file bytes through the API |

The three example activities already exist as mocks: `activity-compose-a-1-minute-song`, `activity-develop-a-personal-cookbook` (in [packages/mocks/recommendations.ts](../../packages/mocks/recommendations.ts)). "Watch a Director's Full Filmography" needs checking in Sanity (not in mocks).

---

## 2. Content model options

### Option A — Generic notes everywhere, rich final step
Every challenge gets one character-limited note; the last gets text / URL / file.

- **+** Least schema and UI.
- **−** Loses structure: "director + two films" becomes one blob, so later challenges can't reference the films and the completed view can't show them nicely.
- **−** Forces typing for challenges done offline ("I recorded a minute") — pure friction.

### Option B — One `submissionType` enum per challenge
`none | short_text | long_text | url | file`.

- **+** Simple to author and validate.
- **−** Can't express "instrument **and** recording device" without a free-text blob; no per-field limits or host checks.

### Option C — Each challenge declares a small list of typed inputs (recommended)
A challenge has 0–4 `inputs`, each with a `kind` from a fixed set. Zero inputs means "mark as done" with an optional note — which is exactly Option A's default, so editors only add structure where it pays off.

- **+** Covers all three examples cleanly; B is just "one input".
- **+** Server builds a Zod validator per challenge from the definition, so validation stays data-driven.
- **−** Slightly more Studio UI for editors; mitigated by sensible defaults and a Sanity validation rule on the final challenge.

**Recommendation: C, with a deliberately small `kind` set.** Answering the brief's questions directly:

- *Separate fields for director + films, instrument + device?* Decided (2026-12-06): one question per challenge, so they become separate challenges instead ("Choose a director", "Choose two films").
- *Offline actions with no evidence?* A `confirm` input ("I've recorded my one-minute hum") plus optional short note. Honour system — the app is about motivation, not proctoring.
- *Configurable per challenge via a dedicated field/model?* Yes, as an inline object type in the activity schema (not a separate document type — challenges aren't reused across activities).
- *Simple text for early steps, rich final step (§4B of the brief)?* Adopted as the rule (2026-12-06): challenges before the last have one tick, short text or long text input; only the last can have several inputs, links or files.

### Proposed shape

```ts
type ChallengeInputKind =
  | "confirm"     // checkbox, honour system
  | "short_text"  // single line, default max 120
  | "long_text"   // multiline, default max 5,000
  | "url"         // https only, optional host allowlist
  | "file"        // final challenge only (stage 4)

type ChallengeInput = {
  key: string            // Sanity _key — stable across edits
  label: string
  kind: ChallengeInputKind
  required: boolean
  maxLength?: number     // text kinds
  allowedHosts?: string[]// url kind, e.g. ["soundcloud.com", "on.soundcloud.com"]
  accept?: ("image" | "pdf")[] // file kind
}

type ActivityChallenge = {
  key: string            // Sanity _key
  title: string
  instructions?: string  // plain text, short
  inputs: ChallengeInput[] // empty → confirm + optional note
}

// Activity gains: materials?: string[] (bullet list) and challenges?: ActivityChallenge[]
```

Sanity validation rules:
- The **last** challenge must contain at least one `long_text`, `url` or `file` input marked required (the brief's "tangible proof" rule).
- Every challenge before the last has **at most one input**, and it must be `confirm`, `short_text` or `long_text`. No inputs means "tick it off". Input labels are phrased as questions.
- The last challenge can have up to 4 inputs of any kind.
- Max 8 challenges.

Keys come from Sanity's automatic `_key` (projected as `"key": _key`) so progress stays attached when editors reword or reorder a challenge.

### The examples in this shape

**Watch a Director's Full Filmography** (authored in Sanity)
1. Choose a director — `short_text`
2. Choose two of their films — `short_text`
3. Watch the first film — `long_text` Notes (cinematography, acting, themes)
4. Watch the second film — `long_text` Notes
5. Compare the two films — `long_text` Essay (required, final proof)

**Compose a 1-Minute Song** (mock)
1. Record a minute of humming, starting with setting up the recording device and getting the instrument — no inputs (tick)
2. Review your recording — `long_text` What were you thinking about?
3. Record again with lyrics — `confirm`
4. Upload your song to SoundCloud — `url` SoundCloud link, `allowedHosts: soundcloud.com, on.soundcloud.com` (final proof)

**Develop a Personal Cookbook** (mock)
1. Set up your book — `short_text` What is your cookbook called?
2. Write your first recipe in a separate notepad or your phone — `short_text` What is the name of your first recipe?
3. Cook your recipe — `long_text` What would you change?
4. Write down the final recipe — `file` Photo of your recipe page (required), `file` Photo of your cooked dish (optional)

The cookbook can't be completed until file uploads exist (stage 4); this is accepted.

---

## 3. Models

There are two layers. **Content** (what a challenge is) lives in Sanity, next to tips and instructions. **User data** (what someone has done) lives in Postgres.

There is deliberately no Postgres `challenges` table. Challenge definitions are written by editors, so copying them into Postgres would create a second source of truth kept in sync by a webhook or job. User data points at a challenge by its stable Sanity `_key`, and the API checks that key against the live activity because a foreign key can't.

```
Sanity (content)
  Activity.challenges[]   Challenge { key, title, instructions?, inputs[] }
                          ChallengeInput { key, label, kind, required, maxLength?, allowedHosts?, accept? }

Postgres (user data)
  user_activities         id               uuid pk
                          profile_id       uuid fk → profiles (cascade)
                          activity_id      text           -- same id space as today's todo_list
                          activity_title   text           -- snapshot, so history survives catalog removal
                          status           text           -- 'todo' | 'in_progress' | 'completed'
                          added_at         timestamptz
                          started_at       timestamptz null
                          completed_at     timestamptz null
                          unique (profile_id, activity_id) where status <> 'completed'   -- partial index

  challenge_submissions   id                 uuid pk
                          user_activity_id   uuid fk → user_activities (cascade)
                          challenge_key      text
                          answers            jsonb   -- { [inputKey]: string | boolean | FileRef }
                          completed_at       timestamptz
                          updated_at         timestamptz
                          unique (user_activity_id, challenge_key)

  submission_files        (stage 4) id, submission_id fk, storage_key, content_type, size_bytes,
                          status ('pending' | 'ready' | 'rejected'), created_at
```

### `user_activities` replaces `profiles.todo_list`
The three pills on the To-do tab map directly to `status`:

| Pill | Rows | Actions |
|---|---|---|
| To-do | `status = 'todo'` | Remove (list icon), Start challenges |
| In progress | `status = 'in_progress'` | Continue; the list icon is replaced by an "In progress" pill; End challenges (with a reset warning) |
| Completed (n) | `status = 'completed'` | View submissions, Do it again |

A migration copies each profile's `todo_list` array into `todo` rows, and a later migration in the same release drops the column. That is safe only because `todo_list` reached QA but never production, so no production API reads it. This holds only if `qa` isn't merged to `main` until this branch is in `qa`; otherwise production gets the column alone and the drop must move to a later release. `GET /profile` currently returns `todoList`. Keep returning it, derived from `todo` and `in_progress` rows, so existing clients keep working.

### Lifecycle and server rules
- **Add to to-do**: `PUT /profile/to-do/:activityId` creates a `todo` row. It does nothing if a `todo` or `in_progress` row exists. A `completed` row doesn't block it.
- **Remove from to-do**: `DELETE /profile/to-do/:activityId` deletes only a row where `status = 'todo'`. An `in_progress` row returns **409 Conflict**. This is enforced on the server because the hidden icon alone doesn't stop the web build, older app builds or stale devices from sending the request. The mobile store's optimistic rollback handles the 409.
- **Start**: `POST /profile/activities/:activityId/start` changes `todo` to `in_progress`, or creates an `in_progress` row if none exists. It is idempotent.
- **Submit**: `PUT /profile/activities/:activityId/challenges/:challengeKey` upserts the submission after validating against that challenge's definition.
  - Challenges unlock in order: a submission is rejected unless every earlier challenge is complete.
  - When every current challenge key has a submission, the row becomes `completed` in the same statement.
- **Un-complete a step**: `DELETE …/challenges/:challengeKey` is allowed on the latest completed step only, which keeps the order rule consistent.
- **End challenges**: `POST /profile/activities/:activityId/reset` deletes the submissions and sets the row back to `todo` with `started_at = null`. From stage 4 it also deletes stored files.
- **Do it again**: `POST …/start` on an activity whose only row is `completed` creates a new `in_progress` row. Earlier completions stay in history.
- **Read**: `GET /profile/activities?status=…` returns rows plus activities for each pill. `GET /profile/activities/:activityId/progress` returns the open row and its submissions.

With neon-http, each multi-step write is a single CTE statement or a `db.batch()`, because interactive transactions aren't available. Each route checks ownership through `profile_id`, gets a `submissionLimiter`, and sets an explicit `express.json({ limit })`.

### Content drift
Submissions are checked against live content by `_key`. If an editor removes a challenge, its submissions are ignored. If an editor adds one, it becomes required for in-progress rows only. Completed rows are frozen.

---

## 4. Submission UX

- **To-do tab:** pills `To-do | In progress | Completed (n)`. In-progress cards show a progress bar ("2 of 4") and an "In progress" pill instead of the remove icon.
- **Activity page:** the commented-out CTA becomes "Start challenges" or "Continue (2 of 4)". "End challenges" sits lower on the page and opens a confirmation: "This resets all your progress".
- **Challenge screen:** a vertical stepper reusing the instructions timeline look. Each step is *done* (collapsed summary + Edit), *current* (expanded form) or *locked* (title only).
- **Forms:** one `react-hook-form` form per challenge, generated from its `inputs`. Save on "Mark complete". Keep an AsyncStorage draft for `long_text` so a long essay survives an app kill.
- **Confirm steps:** one tap, with an optional "Add a note".
- **Final step:** visibly different ("Show what you made"), with text, URL and/or file.
- **Completion:** a short celebration, then the activity moves to Completed, where "Do it again" starts a fresh run.

---

## 5. Security & privacy

### User text
- React Native `<Text>` (and react-native-web's text nodes) render strings as text, not HTML, so stored text isn't an XSS vector **as long as it is never rendered via HTML, Portable Text or markdown**. Rule: store raw, render as plain text, escape at the boundary if it ever reaches HTML (share page, email).
- Server: enforce max lengths, NFC-normalise, strip control characters. Don't HTML-escape on input; that corrupts the data.

### URLs
- Parse with `new URL()`. Allow `https:` only (reject `javascript:`, `data:`, `file:` and `intent:`). Apply the per-input `allowedHosts` (match the exact host or a subdomain). Cap at 2,048 chars.
- Re-validate on the client before `Linking.openURL`, and show the hostname ("Opens soundcloud.com").
- Never fetch user URLs server-side in the MVP (no link previews). Avoids SSRF entirely.

### Files (stage 4)
- **Direct-to-bucket upload with presigned URLs.** The API never handles the bytes, which matters on a 256 MB Fly VM.
- **Flow:** `POST /uploads` → server checks ownership, the final challenge and the quota, creates a `pending` row, and returns a presigned POST with a **content-length-range** and content-type condition → client uploads → `POST /uploads/:id/complete` → server checks the real size and magic bytes and marks it `ready`.
- **Allowlist:** JPEG / PNG / HEIC / PDF, ≤ 10 MB. Never SVG, HTML or Office macro formats.
- **Images:** re-encode server-side (or via a storage trigger). This strips EXIF, **including GPS location**, which is a real privacy leak for home cooking photos.
- **PDFs:** serve as `Content-Disposition: attachment` with `X-Content-Type-Options: nosniff`, from the bucket's own domain, never inline on the app origin. Malware scanning (ClamAV job, or S3 GuardDuty Malware Protection) is post-MVP unless files become shareable.
- **Keys:** random UUID object keys under `users/{profileId}/…`; original filenames are kept as sanitised metadata only.
- **Deletion:** Postgres cascades won't delete objects. Account deletion and attempt deletion need an explicit cleanup step, plus a periodic sweep of `pending` rows older than 24 h.

### Private by default, shareable on request
- Private bucket; reads go through short-lived presigned GETs (~5 min), issued only after an ownership check.
- **Sharing (post-MVP):** a per-attempt `share_token` (random, revocable). The share page renders text as text and files via presigned GETs.

### Restricting database admins
Three levels, increasing in protection and cost:

1. **Encryption at rest + least-privilege roles.** Neon and object stores already encrypt disks. This protects against stolen disks, not against anyone with SQL or console access.
2. **Application-level envelope encryption.** Encrypt `answers` (AES-256-GCM) with a key held in Fly secrets or a KMS, never in Neon. Neon console users, DB branches and backups only ever see ciphertext. Files get the same treatment via SSE with a key the bucket admin doesn't hold, or client-side encryption. The trade-off: anyone holding *both* the app secret and DB access can still decrypt, and server-side search over submissions is lost.
3. **End-to-end encryption** with keys on the device. Truly admin-proof, but it breaks sharing, multi-device use, account recovery and server-side validation (URL host checks, file verification).

**Recommendation:** level 1 for MVP. Level 2 post-MVP, once sharing exists and the data model has settled. Level 3 doesn't fit the product. Say this plainly in the privacy policy.

---

## 6. Storage & scalability

**Keep text and URLs in Postgres; keep files in object storage.** Never store files in Postgres:
- The current Neon project's branch limit is 1 GiB, so a few hundred photos would exhaust it.
- Files inflate branches, backups and restore times.
- They would force the API to proxy bytes.

Rough text budget: 10k users × 5 completed attempts × ~8 kB ≈ 400 MB. That fits, but it is close enough to the current limit that a paid Neon plan is likely before files even arrive.

| Option | Fit | Notes |
|---|---|---|
| **Neon Object Storage** | Good concept, blocked today | S3-style, branches with the DB (nice for QA), 5 GB on Free, presigned URLs, upload triggers. **Not available in `aws-ap-southeast-2`** (supported: us-east-1/2, eu-central-1, ap-southeast-1). Using it means moving the project to Singapore. Newer product, implements a subset of the S3 API (verify presigned POST support), no CDN |
| **Cloudflare R2** | **Recommended** | S3-compatible, generous free tier, no egress fees, presigned URLs. Independent of Neon's region |
| AWS S3 (ap-southeast-2) | Good | Most mature; native malware scanning option; egress costs |
| Sanity assets | No | Asset URLs are public CDN links; mixes private user data into the CMS dataset |

Indicative scale (verify current pricing): 10k users × 3 files × 3 MB ≈ 90 GB, which is a few dollars a month on R2 or S3.

---

## 7. Existing instructions (post-MVP)

Once an activity has challenges, its step-by-step `instructions` duplicate them. Options:
- **Layout:** when `challenges` exist, replace the Instructions timeline on the activity page with a read-only "What you'll do" preview (challenge titles), and hide `instructions`.
- **Content model:** add a short `guidance` field (≤ 5 one-line bullets, "quick read" style), and mark `instructions` with Sanity's `deprecated` property once guidance is populated.
- **Fallback:** activities without challenges keep showing instructions, so authors can migrate gradually.

---

## 8. Implementation plan

Each stage changes behaviour on its own and ends in a working state. The branches are stacked: stage 1 on `feat/activity-challenges`, and each later stage on a child branch of the one before.

**Stage 1 — Challenges as content (read-only)**
- Sanity `challenges` field with typed inputs and validation rules, plus a `materials` list.
- GROQ projection, both Zod schemas, shared types, and mock challenges for the song and cookbook activities.
- Activity page shows materials as bullets and challenges as a numbered checklist (only the first active); part B adds a screen per challenge.
- *Visible change:* editors can author challenges and users can see them.

**Stage 2 — `user_activities` and the three pills**
- Migration: create `user_activities` and copy `todo_list` into `todo` rows. To-do endpoints move onto the table, including the 409 on removing an in-progress activity.
- New `start` and `reset` endpoints.
- To-do tab gets the `To-do | In progress | Completed` pills. Cards show the "In progress" pill. The activity page gets "Start challenges" and "End challenges".
- *Visible change:* users can start an activity and see it under In progress.

**Stage 3 — Submissions and completion**
- `challenge_submissions` table, submit and un-complete endpoints with per-challenge Zod validation, the order rule, and completion.
- Challenge stepper screen, Completed pill contents, and "Do it again".
- *Visible change:* users can complete the song and director activities; the cookbook waits for stage 4.

**Stage 4 — File submissions on the final challenge**
- R2 bucket, presigned POST, finalise/verify, image re-encode, private presigned GETs, object cleanup on reset and account deletion.
- Add `expo-image-picker` / `expo-document-picker`.
- *Visible change:* PDF and photo proof.

**Post-MVP:** sharing via tokens, app-level encryption, malware scanning, instructions → guidance rework, templated prompts ("Watch *{Film 1}*"), and dropping `profiles.todo_list` once old clients are gone.

---

## 9. Decisions (2026-12-05)

1. **Content model:** Option C, typed inputs per challenge (`confirm / short_text / long_text / url / file`), defined in Sanity. No Postgres challenge table.
2. **Order:** challenges unlock sequentially, and the server enforces it.
3. **To-do tab:** pills `To-do | In progress | Completed`, backed by `user_activities` (which replaces `todo_list`).
   - Starting moves an activity to In progress.
   - An in-progress activity can't be removed from the to-do list. The server returns 409, and "End challenges" resets progress back to To-do.
   - Completing moves it to Completed.
4. **Storage:** Cloudflare R2. Its free tier includes 10 GB-month of storage, about 1M write and 10M read operations a month, and no egress fees. It needs a payment method on the account. Re-check the figures before stage 4.
5. **No repeatable challenges.** Superseded on 2026-12-06: every challenge before the last has a single tick, short text or long text input, and only the last challenge can have several inputs.
7. **Director activity** splits into "Choose a director" and "Choose two films" challenges, each with one short text question.
8. **Cookbook** proof is photos only, so it can't be completed until stage 4.
9. **Materials:** activities get an optional `materials` list, shown as bullet points.
6. **Sharing** is post-MVP.
