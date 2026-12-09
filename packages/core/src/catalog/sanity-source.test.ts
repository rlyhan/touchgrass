import { strict as assert } from "node:assert"
import { test } from "node:test"

import {
  createFetchActivitiesFromSanity,
  readSanityConfigFromEnv,
} from "./sanity-source.js"
import type { SanityActivity } from "./source.js"

test("createFetchActivitiesFromSanity returns activities from the injected client", async () => {
  const sanityActivity: SanityActivity = {
    id: "activity-from-sanity",
    slug: "from-sanity",
    title: "From Sanity",
  }
  const fakeClient = {
    fetch: async <T,>(_query: string): Promise<T> => [sanityActivity] as T,
  }

  const fetchActivities = createFetchActivitiesFromSanity(fakeClient)
  const result = await fetchActivities()

  assert.deepEqual(result, [sanityActivity])
})

test("createFetchActivitiesFromSanity drops docs that fail schema validation", async () => {
  const valid: SanityActivity = { id: "activity-ok", slug: "ok", title: "OK" }
  const invalid = { id: "activity-no-title", slug: "no-title" } // missing required title
  const fakeClient = {
    fetch: async <T,>(_query: string): Promise<T> => [valid, invalid] as T,
  }

  const fetchActivities = createFetchActivitiesFromSanity(fakeClient)
  const result = await fetchActivities()

  assert.equal(result.length, 1)
  assert.equal(result[0]?.slug, "ok")
})

test("createFetchActivitiesFromSanity returns [] when Sanity returns a non-array", async () => {
  const fakeClient = {
    fetch: async <T,>(_query: string): Promise<T> => ({ not: "an array" } as T),
  }

  const fetchActivities = createFetchActivitiesFromSanity(fakeClient)
  const result = await fetchActivities()

  assert.deepEqual(result, [])
})

test("createFetchActivitiesFromSanity falls back to [] on fetch error", async () => {
  const fakeClient = {
    fetch: async <T,>(_query: string): Promise<T> => {
      throw new Error("Sanity is down")
    },
  }

  const fetchActivities = createFetchActivitiesFromSanity(fakeClient)
  const result = await fetchActivities()

  assert.deepEqual(result, [])
})

test("readSanityConfigFromEnv throws when SANITY_PROJECT_ID is missing", () => {
  const original = { ...process.env }
  delete process.env.SANITY_PROJECT_ID
  process.env.SANITY_DATASET = "production"
  process.env.SANITY_API_VERSION = "2024-01-01"

  try {
    assert.throws(
      () => readSanityConfigFromEnv(),
      /SANITY_PROJECT_ID is not set/,
    )
  } finally {
    process.env = original
  }
})

test("readSanityConfigFromEnv throws when SANITY_API_VERSION is not a dated YYYY-MM-DD string", () => {
  const original = { ...process.env }
  process.env.SANITY_PROJECT_ID = "test-project"
  process.env.SANITY_DATASET = "test-dataset"
  process.env.SANITY_API_VERSION = "v1"

  try {
    assert.throws(
      () => readSanityConfigFromEnv(),
      /SANITY_API_VERSION must be a dated string/,
    )
  } finally {
    process.env = original
  }
})

test("readSanityConfigFromEnv returns the config when all vars are set", () => {
  const original = { ...process.env }
  process.env.SANITY_PROJECT_ID = "test-project"
  process.env.SANITY_DATASET = "test-dataset"
  process.env.SANITY_API_VERSION = "2024-01-01"

  try {
    const config = readSanityConfigFromEnv()
    assert.equal(config.projectId, "test-project")
    assert.equal(config.dataset, "test-dataset")
    assert.equal(config.apiVersion, "2024-01-01")
  } finally {
    process.env = original
  }
})

test("createFetchActivitiesFromSanity turns unset challenge fields into defaults", async () => {
  const sanityDoc = {
    id: "activity-with-challenges",
    slug: "with-challenges",
    title: "With Challenges",
    challenges: [
      {
        key: "pick-films",
        title: "Pick two films",
        instructions: null,
        inputs: [
          { key: "film-1", label: "Film 1", kind: "short_text", required: null, maxLength: null, allowedHosts: null, accept: null },
        ],
      },
      { key: "watch", title: "Watch them", instructions: null, inputs: null },
    ],
  }
  const fakeClient = {
    fetch: async <T,>(_query: string): Promise<T> => [sanityDoc] as T,
  }

  const [activity] = await createFetchActivitiesFromSanity(fakeClient)()

  assert.deepEqual(activity?.challenges, [
    {
      key: "pick-films",
      title: "Pick two films",
      instructions: undefined,
      inputs: [
        { key: "film-1", label: "Film 1", kind: "short_text", required: true, maxLength: undefined, allowedHosts: undefined, accept: undefined },
      ],
    },
    { key: "watch", title: "Watch them", instructions: undefined, inputs: [] },
  ])
})

test("createFetchActivitiesFromSanity drops docs with an unknown challenge input kind", async () => {
  const sanityDoc = {
    id: "activity-bad-challenge",
    slug: "bad-challenge",
    title: "Bad Challenge",
    challenges: [{ key: "c1", title: "Do it", inputs: [{ key: "i1", label: "Video", kind: "video" }] }],
  }
  const fakeClient = {
    fetch: async <T,>(_query: string): Promise<T> => [sanityDoc] as T,
  }

  const result = await createFetchActivitiesFromSanity(fakeClient)()

  assert.deepEqual(result, [])
})
