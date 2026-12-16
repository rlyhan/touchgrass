import { strict as assert } from "node:assert"
import { test } from "node:test"

import type { Activity } from "@touchgrass/types"

import { createMocks } from "../../test-utils/mocks.js"
import { AUTH_USER_ID, makeProfile } from "../../test-utils/profile.js"
import { setupTestApp } from "../../test-utils/test-app.js"

const stargazing: Activity = {
  id: "activity-stargaze-from-a-rooftop",
  slug: "stargaze-from-a-rooftop",
  title: "Stargaze From a Rooftop",
  imageUrl: "https://example.com/stargaze.jpg",
  type: "Reflective",
  field: "Nature",
  estimated_time: "1 hour",
}

const pottery: Activity = {
  id: "0b6f1c2e-1d4a-4e8b-9f2a-3c5d7e9f1a2b",
  slug: "take-a-pottery-wheel-class",
  title: "Take a Pottery Wheel Class",
  imageUrl: "https://example.com/pottery.jpg",
  type: "Creative",
  field: "Art",
  estimated_time: "2 hours",
}

const mocks = createMocks({
  getActivitiesByIds: async (ids) => [stargazing, pottery].filter((activity) => ids.includes(activity.id)),
})
const {
  getSessionUserId,
  getProfileByAuthUserId,
  addToTodoList,
  removeFromTodoList,
  startActivity,
  resetActivity,
} = mocks
const api = setupTestApp(mocks)

test("GET /profile/to-do returns the saved activities", async () => {
  getProfileByAuthUserId.mock.mockImplementation(async () =>
    makeProfile({ todoList: [stargazing.id, pottery.id] }),
  )

  const res = await fetch(`${api.baseUrl}/profile/to-do`)

  assert.equal(res.status, 200)
  const body = (await res.json()) as { activities: Activity[] }
  assert.deepEqual(body.activities.map((activity) => activity.id), [stargazing.id, pottery.id])
})

test("GET /profile/to-do returns in-progress activities separately", async () => {
  getProfileByAuthUserId.mock.mockImplementation(async () =>
    makeProfile({ todoList: [pottery.id], inProgressList: [stargazing.id] }),
  )

  const res = await fetch(`${api.baseUrl}/profile/to-do`)

  assert.equal(res.status, 200)
  const body = (await res.json()) as { activities: Activity[]; inProgressActivities: Activity[] }
  assert.deepEqual(body.activities.map((activity) => activity.id), [pottery.id])
  assert.deepEqual(body.inProgressActivities.map((activity) => activity.id), [stargazing.id])
})

test("GET /profile/to-do returns completed activities, most recent first", async () => {
  getProfileByAuthUserId.mock.mockImplementation(async () =>
    makeProfile({ completedList: [pottery.id, stargazing.id] }),
  )

  const res = await fetch(`${api.baseUrl}/profile/to-do`)

  assert.equal(res.status, 200)
  const body = (await res.json()) as { completedActivities: Activity[] }
  assert.deepEqual(body.completedActivities.map((activity) => activity.id), [pottery.id, stargazing.id])
})

test("GET /profile/to-do returns 404 when the user has no profile", async () => {
  const res = await fetch(`${api.baseUrl}/profile/to-do`)

  assert.equal(res.status, 404)
})

test("GET /profile/to-do returns 401 when there is no session", async () => {
  getSessionUserId.mock.mockImplementation(async () => null)

  const res = await fetch(`${api.baseUrl}/profile/to-do`)

  assert.equal(res.status, 401)
})

test("PUT /profile/to-do/:activityId adds the activity and returns the updated IDs", async () => {
  addToTodoList.mock.mockImplementation(async () =>
    makeProfile({ todoList: [pottery.id] }),
  )

  const res = await fetch(`${api.baseUrl}/profile/to-do/${pottery.id}`, { method: "PUT" })

  assert.equal(res.status, 200)
  assert.deepEqual(await res.json(), { todoList: [pottery.id] })
  assert.deepEqual(addToTodoList.mock.calls[0]?.arguments, [AUTH_USER_ID, pottery.id])
})

test("PUT /profile/to-do/:activityId returns 404 for an unknown activity without saving it", async () => {
  const res = await fetch(`${api.baseUrl}/profile/to-do/activity-not-in-catalog`, { method: "PUT" })

  assert.equal(res.status, 404)
  assert.equal(addToTodoList.mock.callCount(), 0)
})

test("PUT /profile/to-do/:activityId returns 400 for a malformed ID", async () => {
  const res = await fetch(`${api.baseUrl}/profile/to-do/drafts.${stargazing.id}`, { method: "PUT" })

  assert.equal(res.status, 400)
  assert.equal(addToTodoList.mock.callCount(), 0)
})

test("PUT /profile/to-do/:activityId returns 404 when the user has no profile", async () => {
  const res = await fetch(`${api.baseUrl}/profile/to-do/${stargazing.id}`, { method: "PUT" })

  assert.equal(res.status, 404)
})

test("DELETE /profile/to-do/:activityId removes the activity and returns the updated IDs", async () => {
  removeFromTodoList.mock.mockImplementation(async () => makeProfile({ todoList: [] }))

  const res = await fetch(`${api.baseUrl}/profile/to-do/${stargazing.id}`, { method: "DELETE" })

  assert.equal(res.status, 200)
  assert.deepEqual(await res.json(), { todoList: [] })
  assert.deepEqual(removeFromTodoList.mock.calls[0]?.arguments, [AUTH_USER_ID, stargazing.id])
})

test("DELETE /profile/to-do/:activityId removes IDs that no longer match an activity", async () => {
  removeFromTodoList.mock.mockImplementation(async () => makeProfile({ todoList: [] }))

  const res = await fetch(`${api.baseUrl}/profile/to-do/activity-deleted-from-sanity`, { method: "DELETE" })

  assert.equal(res.status, 200)
})

test("DELETE /profile/to-do/:activityId returns 401 when there is no session", async () => {
  getSessionUserId.mock.mockImplementation(async () => null)

  const res = await fetch(`${api.baseUrl}/profile/to-do/${stargazing.id}`, { method: "DELETE" })

  assert.equal(res.status, 401)
  assert.equal(removeFromTodoList.mock.callCount(), 0)
})

test("DELETE /profile/to-do/:activityId returns 409 for an activity in progress", async () => {
  removeFromTodoList.mock.mockImplementation(async () => makeProfile({ inProgressList: [stargazing.id] }))

  const res = await fetch(`${api.baseUrl}/profile/to-do/${stargazing.id}`, { method: "DELETE" })

  assert.equal(res.status, 409)
})

test("POST /profile/activities/:activityId/start starts the activity and returns both lists", async () => {
  startActivity.mock.mockImplementation(async () =>
    makeProfile({ todoList: [pottery.id], inProgressList: [stargazing.id] }),
  )

  const res = await fetch(`${api.baseUrl}/profile/activities/${stargazing.id}/start`, { method: "POST" })

  assert.equal(res.status, 200)
  assert.deepEqual(await res.json(), { todoList: [pottery.id], inProgressList: [stargazing.id] })
  assert.deepEqual(startActivity.mock.calls[0]?.arguments, [AUTH_USER_ID, stargazing.id])
})

test("POST /profile/activities/:activityId/start returns 404 for an unknown activity without starting it", async () => {
  const res = await fetch(`${api.baseUrl}/profile/activities/activity-not-in-catalog/start`, { method: "POST" })

  assert.equal(res.status, 404)
  assert.equal(startActivity.mock.callCount(), 0)
})

test("POST /profile/activities/:activityId/start returns 400 for a malformed ID", async () => {
  const res = await fetch(`${api.baseUrl}/profile/activities/drafts.${stargazing.id}/start`, { method: "POST" })

  assert.equal(res.status, 400)
  assert.equal(startActivity.mock.callCount(), 0)
})

test("POST /profile/activities/:activityId/start returns 404 when the user has no profile", async () => {
  const res = await fetch(`${api.baseUrl}/profile/activities/${stargazing.id}/start`, { method: "POST" })

  assert.equal(res.status, 404)
})

test("POST /profile/activities/:activityId/start returns 401 when there is no session", async () => {
  getSessionUserId.mock.mockImplementation(async () => null)

  const res = await fetch(`${api.baseUrl}/profile/activities/${stargazing.id}/start`, { method: "POST" })

  assert.equal(res.status, 401)
  assert.equal(startActivity.mock.callCount(), 0)
})

const ATTEMPT_ID = "6f1c9a52-3d7e-4b8a-9c21-0e5f4d3b2a19"

function resetRequest(attemptId: string = ATTEMPT_ID): RequestInit {
  return {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ attemptId }),
  }
}

test("POST /profile/activities/:activityId/reset puts the activity back on the to-do list", async () => {
  resetActivity.mock.mockImplementation(async () => ({
    profile: makeProfile({ todoList: [stargazing.id], inProgressList: [] }),
    reset: true,
  }))

  const res = await fetch(`${api.baseUrl}/profile/activities/${stargazing.id}/reset`, resetRequest())

  assert.equal(res.status, 200)
  assert.deepEqual(await res.json(), { todoList: [stargazing.id], inProgressList: [], reset: true })
  assert.deepEqual(resetActivity.mock.calls[0]?.arguments, [AUTH_USER_ID, stargazing.id, ATTEMPT_ID])
})

test("POST /profile/activities/:activityId/reset reports when nothing was reset", async () => {
  resetActivity.mock.mockImplementation(async () => ({
    profile: makeProfile({ completedList: [stargazing.id] }),
    reset: false,
  }))

  const res = await fetch(`${api.baseUrl}/profile/activities/${stargazing.id}/reset`, resetRequest())

  assert.equal(res.status, 200)
  assert.deepEqual(await res.json(), { todoList: [], inProgressList: [], reset: false })
})

test("POST /profile/activities/:activityId/reset returns 400 for a malformed ID", async () => {
  const res = await fetch(`${api.baseUrl}/profile/activities/drafts.${stargazing.id}/reset`, resetRequest())

  assert.equal(res.status, 400)
  assert.equal(resetActivity.mock.callCount(), 0)
})

test("POST /profile/activities/:activityId/reset returns 400 without the attempt being ended", async () => {
  const res = await fetch(`${api.baseUrl}/profile/activities/${stargazing.id}/reset`, { method: "POST" })

  assert.equal(res.status, 400)
  assert.equal(resetActivity.mock.callCount(), 0)
})

test("POST /profile/activities/:activityId/reset returns 404 when the user has no profile", async () => {
  const res = await fetch(`${api.baseUrl}/profile/activities/${stargazing.id}/reset`, resetRequest())

  assert.equal(res.status, 404)
})

test("POST /profile/activities/:activityId/reset returns 401 when there is no session", async () => {
  getSessionUserId.mock.mockImplementation(async () => null)

  const res = await fetch(`${api.baseUrl}/profile/activities/${stargazing.id}/reset`, resetRequest())

  assert.equal(res.status, 401)
  assert.equal(resetActivity.mock.callCount(), 0)
})
