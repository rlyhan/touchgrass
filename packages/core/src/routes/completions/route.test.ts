import { strict as assert } from "node:assert"
import { test } from "node:test"

import type { Activity } from "@touchgrass/types"

import type { ActivityCompletion } from "../../db/queries.js"
import { createMocks } from "../../test-utils/mocks.js"
import { AUTH_USER_ID } from "../../test-utils/profile.js"
import { setupTestApp } from "../../test-utils/test-app.js"

const screenplay: Activity = {
  id: "activity-write-a-horror-screenplay",
  slug: "write-a-horror-screenplay",
  title: "Write a Horror Screenplay",
  imageUrl: "https://example.com/screenplay.jpg",
  type: "Creative",
  field: "Film",
  estimated_time: "4 hours",
  challenges: [
    {
      key: "idea",
      title: "Pitch your idea",
      inputs: [{ key: "logline", label: "What's the logline?", kind: "short_text", required: true }],
    },
    { key: "outline", title: "Outline the acts", inputs: [] },
    {
      key: "read",
      title: "Read it aloud",
      inputs: [{ key: "done", label: "Did you read it aloud?", kind: "confirm", required: true }],
    },
    {
      key: "share",
      title: "Share your screenplay",
      inputs: [
        { key: "link", label: "Link to your script", kind: "url", required: true },
        { key: "notes", label: "Anything to add?", kind: "long_text", required: false },
      ],
    },
  ],
}

const pottery: Activity = {
  ...screenplay,
  id: "activity-pottery",
  slug: "take-a-pottery-wheel-class",
  title: "Take a Pottery Wheel Class",
  challenges: [],
}

const mocks = createMocks({
  getActivitiesByIds: async (ids) => [screenplay, pottery].filter((activity) => ids.includes(activity.id)),
})
const { getActivityCompletions, getSessionUserId } = mocks
const api = setupTestApp(mocks)

function completion(
  activityId: string, completedAt: string, submissions: ActivityCompletion["submissions"] = [], title: string | null = null,
) {
  return { activityId, completedAt: new Date(completedAt), submissions, title }
}

type CompletionsBody = {
  activities: { id: string; title: string | null; count: number; completions: { completedAt: string }[] }[]
}

test("GET /profile/completions groups completions by activity, most recently completed first", async () => {
  getActivityCompletions.mock.mockImplementation(async () => [
    completion(pottery.id, "2026-12-05T00:00:00Z"),
    completion(screenplay.id, "2026-12-03T00:00:00Z"),
    completion(pottery.id, "2026-12-01T00:00:00Z"),
  ])

  const res = await fetch(`${api.baseUrl}/profile/completions`)

  assert.equal(res.status, 200)
  const body = (await res.json()) as CompletionsBody
  assert.deepEqual(
    body.activities.map(({ id, title, count, completions }) => ({
      id,
      title,
      count,
      dates: completions.map(({ completedAt }) => completedAt),
    })),
    [
      { id: pottery.id, title: pottery.title, count: 2, dates: ["2026-12-05T00:00:00.000Z", "2026-12-01T00:00:00.000Z"] },
      { id: screenplay.id, title: screenplay.title, count: 1, dates: ["2026-12-03T00:00:00.000Z"] },
    ],
  )
  assert.deepEqual(getActivityCompletions.mock.calls[0]?.arguments, [AUTH_USER_ID])
})

test("GET /profile/completions keeps completions whose activity is no longer in the catalog, without a title", async () => {
  getActivityCompletions.mock.mockImplementation(async () => [
    completion("activity-removed", "2026-12-05T00:00:00Z", [
      { challengeKey: "share", inputKey: "link", label: "Link to your work", value: "https://example.com/work" },
    ]),
    completion(screenplay.id, "2026-12-03T00:00:00Z"),
  ])

  const res = await fetch(`${api.baseUrl}/profile/completions`)

  assert.equal(res.status, 200)
  const body = (await res.json()) as CompletionsBody
  assert.deepEqual(body.activities[0], {
    id: "activity-removed",
    title: null,
    count: 1,
    completions: [
      { completedAt: "2026-12-05T00:00:00.000Z", answers: [{ label: "Link to your work", value: "https://example.com/work" }] },
    ],
  })
  assert.equal(body.activities[1]?.title, screenplay.title)
})

test("GET /profile/completions titles an activity missing from the catalog with its newest saved title", async () => {
  getActivityCompletions.mock.mockImplementation(async () => [
    completion("activity-renamed", "2026-12-05T00:00:00Z", [], null),
    completion("activity-renamed", "2026-12-03T00:00:00Z", [], "Bake Sourdough"),
    completion("activity-renamed", "2026-12-01T00:00:00Z", [], "Bake Bread"),
  ])

  const res = await fetch(`${api.baseUrl}/profile/completions`)

  assert.equal(res.status, 200)
  const body = (await res.json()) as CompletionsBody
  assert.equal(body.activities[0]?.title, "Bake Sourdough")
})

test("GET /profile/completions prefers the catalog title over a saved one", async () => {
  getActivityCompletions.mock.mockImplementation(async () => [
    completion(screenplay.id, "2026-12-03T00:00:00Z", [], "Old Screenplay Title"),
  ])

  const res = await fetch(`${api.baseUrl}/profile/completions`)

  assert.equal(res.status, 200)
  const body = (await res.json()) as CompletionsBody
  assert.equal(body.activities[0]?.title, screenplay.title)
})

test("GET /profile/completions lists each saved text answer with its label", async () => {
  getActivityCompletions.mock.mockImplementation(async () => [
    completion(screenplay.id, "2026-12-03T00:00:00Z", [
      { challengeKey: "idea", inputKey: "logline", label: "What's the logline?", value: "A house that remembers" },
      { challengeKey: "read", inputKey: "done", label: "Did you read it aloud?", value: true },
      { challengeKey: "share", inputKey: "link", label: "Link to your script", value: "https://example.com/script" },
      { challengeKey: "share", inputKey: "notes", label: "Anything to add?", value: "" },
    ]),
  ])

  const res = await fetch(`${api.baseUrl}/profile/completions`)

  assert.equal(res.status, 200)
  const body = (await res.json()) as { activities: { completions: unknown[] }[] }
  assert.deepEqual(body.activities[0]?.completions, [
    {
      completedAt: "2026-12-03T00:00:00.000Z",
      answers: [
        { label: "What's the logline?", value: "A house that remembers" },
        { label: "Link to your script", value: "https://example.com/script" },
      ],
    },
  ])
})

test("GET /profile/completions returns an empty list when nothing is completed", async () => {
  getActivityCompletions.mock.mockImplementation(async () => [])

  const res = await fetch(`${api.baseUrl}/profile/completions`)

  assert.equal(res.status, 200)
  assert.deepEqual(await res.json(), { activities: [] })
})

test("GET /profile/completions returns 404 when the user has no profile", async () => {
  const res = await fetch(`${api.baseUrl}/profile/completions`)

  assert.equal(res.status, 404)
})

test("GET /profile/completions returns 401 when signed out", async () => {
  getSessionUserId.mock.mockImplementation(async () => null)

  const res = await fetch(`${api.baseUrl}/profile/completions`)

  assert.equal(res.status, 401)
  assert.equal(getActivityCompletions.mock.callCount(), 0)
})
