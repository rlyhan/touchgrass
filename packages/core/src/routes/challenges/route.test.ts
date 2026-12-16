import { strict as assert } from "node:assert"
import { test } from "node:test"

import type { Activity } from "@touchgrass/types"

import type { ActivityProgress } from "../../db/queries.js"
import { createMocks } from "../../test-utils/mocks.js"
import { AUTH_USER_ID } from "../../test-utils/profile.js"
import { setupTestApp } from "../../test-utils/test-app.js"

const USER_ACTIVITY_ID = "11111111-1111-1111-1111-111111111111"

const song: Activity = {
  id: "activity-compose-a-song",
  slug: "compose-a-song",
  title: "Compose a Song",
  imageUrl: "https://example.com/song.jpg",
  type: "Creative",
  field: "Music",
  estimated_time: "2 hours",
  challenges: [
    {
      key: "hum",
      title: "Record some humming",
      inputs: [{ key: "recorded", label: "I've recorded it", kind: "confirm", required: true }],
    },
    {
      key: "review",
      title: "Review the recording",
      inputs: [{ key: "changes", label: "What would you change?", kind: "long_text", required: true }],
    },
    {
      key: "publish",
      title: "Publish your song",
      inputs: [
        { key: "link", label: "SoundCloud link", kind: "url", required: true, allowedHosts: ["soundcloud.com"] },
        { key: "notes", label: "Anything to add?", kind: "short_text", required: false },
        { key: "cover", label: "Cover art", kind: "file", required: false, accept: ["image"] },
      ],
    },
  ],
}

const cookbook: Activity = {
  ...song,
  id: "activity-cookbook",
  challenges: [
    {
      key: "photos",
      title: "Photograph your dish",
      inputs: [{ key: "dish", label: "Photo of your dish", kind: "file", required: true, accept: ["image"] }],
    },
  ],
}

const ATTEMPT_ID = "22222222-2222-4222-8222-222222222222"

function inProgress(completedKeys: string[]): ActivityProgress {
  return {
    userActivityId: USER_ACTIVITY_ID,
    attemptId: ATTEMPT_ID,
    status: "in_progress",
    submissions: completedKeys.map((challengeKey) => ({
      challengeKey,
      answers: {},
      completedAt: new Date("2026-12-01T00:00:00Z"),
    })),
  }
}

const mocks = createMocks({
  getActivitiesByIds: async (ids) => [song, cookbook].filter((activity) => ids.includes(activity.id)),
})
const { getSessionUserId, getActivityProgress, saveChallengeSubmission, completeActivity } = mocks
const api = setupTestApp(mocks)

function submit(challengeKey: string, body: unknown, activityId = song.id) {
  return fetch(`${api.baseUrl}/profile/activities/${activityId}/challenges/${challengeKey}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ attemptId: ATTEMPT_ID, ...(body as object) }),
  })
}

test("GET /profile/activities/:activityId/progress returns the status and saved answers", async () => {
  getActivityProgress.mock.mockImplementation(async () => inProgress(["hum"]))

  const res = await fetch(`${api.baseUrl}/profile/activities/${song.id}/progress`)

  assert.equal(res.status, 200)
  assert.deepEqual(await res.json(), {
    attemptId: ATTEMPT_ID,
    status: "in_progress",
    submissions: [{ challengeKey: "hum", answers: {}, completedAt: "2026-12-01T00:00:00.000Z" }],
  })
  assert.deepEqual(getActivityProgress.mock.calls[0]?.arguments, [AUTH_USER_ID, song.id])
})

test("GET /profile/activities/:activityId/progress returns 404 when the user has no profile", async () => {
  const res = await fetch(`${api.baseUrl}/profile/activities/${song.id}/progress`)

  assert.equal(res.status, 404)
})

test("GET /profile/activities/:activityId/progress returns 400 for a malformed ID", async () => {
  const res = await fetch(`${api.baseUrl}/profile/activities/drafts.${song.id}/progress`)

  assert.equal(res.status, 400)
  assert.equal(getActivityProgress.mock.callCount(), 0)
})

test("PUT a challenge saves cleaned answers and returns the updated progress", async () => {
  getActivityProgress.mock.mockImplementation(async () => inProgress(["hum"]))

  const res = await submit("review", { answers: { changes: "  Slower\u0007 chorus\n " } })

  assert.equal(res.status, 200)
  assert.deepEqual(saveChallengeSubmission.mock.calls[0]?.arguments, [
    USER_ACTIVITY_ID,
    ATTEMPT_ID,
    "review",
    { changes: "Slower chorus" },
  ])
  const body = (await res.json()) as { status: string }
  assert.equal(body.status, "in_progress")
})

test("PUT a challenge accepts a link on an allowed host and leaves optional inputs out", async () => {
  getActivityProgress.mock.mockImplementation(async () => inProgress(["hum", "review"]))

  const res = await submit("publish", { answers: { link: "https://on.soundcloud.com/abc" } })

  assert.equal(res.status, 200)
  assert.deepEqual(saveChallengeSubmission.mock.calls[0]?.arguments[3], { link: "https://on.soundcloud.com/abc" })
})

test("PUT the last challenge completes the activity", async () => {
  getActivityProgress.mock.mockImplementation(async () => inProgress(["hum", "review"]))

  const res = await submit("publish", { answers: { link: "https://soundcloud.com/a" } })

  assert.equal(res.status, 200)
  assert.deepEqual(completeActivity.mock.calls[0]?.arguments, [USER_ACTIVITY_ID, ATTEMPT_ID, song.challenges])
})

test("PUT the last challenge returns 409 when the attempt was replaced before completion", async () => {
  getActivityProgress.mock.mockImplementation(async () => inProgress(["hum", "review"]))
  completeActivity.mock.mockImplementationOnce(async () => "replaced" as const)

  const res = await submit("publish", { answers: { link: "https://soundcloud.com/a" } })

  assert.equal(res.status, 409)
  assert.equal(((await res.json()) as { code: string }).code, "attempt_replaced")
})

test("PUT an earlier challenge leaves the activity in progress", async () => {
  getActivityProgress.mock.mockImplementation(async () => inProgress(["hum"]))

  const res = await submit("review", { answers: { changes: "Slower chorus" } })

  assert.equal(res.status, 200)
  assert.equal(completeActivity.mock.callCount(), 0)
})

test("PUT a challenge returns 409 once the activity is completed", async () => {
  getActivityProgress.mock.mockImplementation(async () => ({
    ...inProgress(["hum", "review", "publish"]),
    status: "completed" as const,
  }))

  const res = await submit("review", { answers: { changes: "Faster" } })

  assert.equal(res.status, 409)
  assert.equal(((await res.json()) as { code: string }).code, "attempt_replaced")
  assert.equal(saveChallengeSubmission.mock.callCount(), 0)
})

test("PUT a challenge rejects invalid answers", async () => {
  getActivityProgress.mock.mockImplementation(async () => inProgress(["hum", "review"]))
  const invalid: [string, unknown][] = [
    ["hum", { answers: { recorded: false } }],
    ["hum", { answers: {} }],
    ["hum", { answers: { recorded: true, extra: "x" } }],
    ["review", { answers: { changes: "   " } }],
    ["publish", { answers: { link: "https://example.com/song" } }],
    ["publish", { answers: { link: "javascript:alert(1)" } }],
    ["publish", { answers: { link: "https://" } }],
    ["publish", { answers: { link: "https://soundcloud.com/a", cover: "photo.jpg" } }],
  ]

  for (const [challengeKey, body] of invalid) {
    const res = await submit(challengeKey, body)
    assert.equal(res.status, 400, JSON.stringify(body))
  }
  assert.equal(saveChallengeSubmission.mock.callCount(), 0)
})

test("PUT a challenge without the attempt it was opened for is rejected", async () => {
  getActivityProgress.mock.mockImplementation(async () => inProgress([]))

  const res = await submit("hum", { attemptId: undefined, answers: { recorded: true } })

  assert.equal(res.status, 400)
  assert.equal(saveChallengeSubmission.mock.callCount(), 0)
})

test("PUT a challenge opened for a replaced attempt returns 409 without saving", async () => {
  getActivityProgress.mock.mockImplementation(async () => inProgress(["hum", "review"]))

  const res = await submit("publish", {
    attemptId: "33333333-3333-4333-8333-333333333333",
    answers: { link: "https://on.soundcloud.com/abc" },
  })

  assert.equal(res.status, 409)
  assert.equal(((await res.json()) as { code: string }).code, "attempt_replaced")
  assert.equal(saveChallengeSubmission.mock.callCount(), 0)
  assert.equal(completeActivity.mock.callCount(), 0)
})

test("PUT a challenge whose attempt was ended elsewhere reports it as replaced", async () => {
  getActivityProgress.mock.mockImplementation(async () => ({
    ...inProgress([]),
    attemptId: "33333333-3333-4333-8333-333333333333",
    status: "todo" as const,
  }))

  const res = await submit("hum", { answers: { recorded: true } })

  assert.equal(res.status, 409)
  assert.equal(((await res.json()) as { code: string }).code, "attempt_replaced")
  assert.equal(saveChallengeSubmission.mock.callCount(), 0)
})

test("PUT a challenge with a required file input is rejected until uploads exist", async () => {
  getActivityProgress.mock.mockImplementation(async () => inProgress([]))

  const res = await submit("photos", { answers: { dish: "photo.jpg" } }, cookbook.id)

  assert.equal(res.status, 400)
})

test("PUT a challenge returns 409 when the activity was restarted before the save", async () => {
  getActivityProgress.mock.mockImplementation(async () => inProgress(["hum"]))
  saveChallengeSubmission.mock.mockImplementationOnce(async () => false)

  const res = await submit("review", { answers: { changes: "Slower chorus" } })

  assert.equal(res.status, 409)
  assert.equal(((await res.json()) as { code: string }).code, "attempt_replaced")
  assert.equal(completeActivity.mock.callCount(), 0)
})

test("PUT a challenge returns 409 when the activity hasn't been started", async () => {
  getActivityProgress.mock.mockImplementation(async () => ({ userActivityId: null, attemptId: null, status: null, submissions: [] }))

  const res = await submit("hum", { answers: { recorded: true } })

  assert.equal(res.status, 409)
  assert.equal(saveChallengeSubmission.mock.callCount(), 0)
})

test("PUT a challenge returns 409 until the earlier challenges are complete", async () => {
  getActivityProgress.mock.mockImplementation(async () => inProgress(["hum"]))

  const res = await submit("publish", { answers: { link: "https://soundcloud.com/a" } })

  assert.equal(res.status, 409)
  assert.equal(saveChallengeSubmission.mock.callCount(), 0)
})

test("PUT a challenge returns 404 for a challenge the activity doesn't have", async () => {
  const res = await submit("missing", { answers: {} })

  assert.equal(res.status, 404)
})

test("PUT a challenge returns 404 when the user has no profile", async () => {
  const res = await submit("hum", { answers: { recorded: true } })

  assert.equal(res.status, 404)
})

test("PUT a challenge returns 401 when there is no session", async () => {
  getSessionUserId.mock.mockImplementation(async () => null)

  const res = await submit("hum", { answers: { recorded: true } })

  assert.equal(res.status, 401)
})
