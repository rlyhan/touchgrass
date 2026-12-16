import { strict as assert } from "node:assert"
import { test } from "node:test"

import { RECOMMENDATIONS } from "@touchgrass/mocks/recommendations"

import {
  createActivitiesByIdGetter,
  createActivityBySlugGetter,
  createActivityLoader,
  type SanityActivity,
} from "./source.js"

test("returns all mocks when Sanity has no activities", async () => {
  const load = createActivityLoader(async () => [])

  const result = await load()

  assert.deepEqual(result, RECOMMENDATIONS)
})

test("Sanity activities with a matching slug override the mock's fields", async () => {
  const target = RECOMMENDATIONS[0]
  assert.ok(target, "expected at least one mock")
  const override: SanityActivity = {
    id: target.id,
    slug: target.slug,
    title: "Title From Sanity",
  }

  const result = await createActivityLoader(async () => [override])()

  const matched = result.find((r) => r.slug === target.slug)
  assert.ok(matched)
  assert.equal(matched.title, "Title From Sanity")
})

test("null/undefined Sanity fields fall through to the mock value", async () => {
  const target = RECOMMENDATIONS[0]
  assert.ok(target, "expected at least one mock")
  // Simulates a partially-migrated Sanity doc: title set, image not uploaded yet.
  const partial = {
    id: target.id,
    slug: target.slug,
    title: "Title From Sanity",
    imageUrl: null,
  } as unknown as SanityActivity

  const result = await createActivityLoader(async () => [partial])()

  const matched = result.find((r) => r.slug === target.slug)
  assert.ok(matched)
  assert.equal(matched.title, "Title From Sanity")
  assert.equal(matched.imageUrl, target.imageUrl)
})

test("Sanity-only activities (no matching mock) pass through as-is", async () => {
  const sanityOnly: SanityActivity = {
    id: "activity-brand-new-sanity-activity",
    slug: "brand-new-sanity-activity",
    title: "Brand New",
    imageUrl: "https://example.com/new.jpg",
    type: "Active",
    field: "Music",
    estimated_time: "1 hour",
  }

  const result = await createActivityLoader(async () => [sanityOnly])()

  assert.equal(result.length, RECOMMENDATIONS.length + 1)
  assert.equal(result[0]?.slug, "brand-new-sanity-activity")
})

test("instructions from Sanity are merged onto a matching mock", async () => {
  const target = RECOMMENDATIONS[0]
  assert.ok(target, "expected at least one mock")
  const override: SanityActivity = {
    id: target.id,
    slug: target.slug,
    title: target.title,
    instructions: [
      { title: "Step one", description: "Do the first thing." },
      { title: "Step two" },
    ],
  }

  const result = await createActivityLoader(async () => [override])()

  const matched = result.find((r) => r.slug === target.slug)
  assert.ok(matched)
  assert.deepEqual(matched.instructions, override.instructions)
})

test("null instructions from Sanity fall through to the mock's value", async () => {
  const target = RECOMMENDATIONS[0]
  assert.ok(target, "expected at least one mock")
  const partial = {
    id: target.id,
    slug: target.slug,
    title: target.title,
    instructions: null,
  } as unknown as SanityActivity

  const result = await createActivityLoader(async () => [partial])()

  const matched = result.find((r) => r.slug === target.slug)
  assert.ok(matched)
  assert.deepEqual(matched.instructions, target.instructions)
})

test("Sanity-only activities with null optional fields are included (not dropped)", async () => {
  // Sanity returns null for unset fields; .optional() only accepts undefined,
  // so without the nullish→undefined transform these would fail activitySchema
  // and be silently dropped, producing a 404 on the detail route.
  const sanityOnly = {
    id: "activity-shoot-a-60-second-short-film",
    slug: "shoot-a-60-second-short-film",
    title: "Shoot a 60-Second Short Film",
    imageUrl: "https://cdn.sanity.io/images/example.jpg",
    type: "Creative",
    field: "Film",
    estimated_time: "An afternoon",
    tips: null,
    instructions: null,
    related_types: null,
  } as unknown as SanityActivity

  const result = await createActivityLoader(async () => [sanityOnly])()

  const matched = result.find((r) => r.slug === "shoot-a-60-second-short-film")
  assert.ok(matched, "Sanity-only activity with null optional fields should not be dropped")
  assert.equal(matched.title, "Shoot a 60-Second Short Film")
  assert.equal(matched.tips, undefined)
  assert.equal(matched.instructions, undefined)
  assert.equal(matched.related_types, undefined)
})

test("Sanity-only activities missing required Activity fields are dropped", async () => {
  // Only title + slug — missing imageUrl, type, field, estimated_time.
  const incomplete: SanityActivity = {
    id: "activity-incomplete-sanity-only",
    slug: "incomplete-sanity-only",
    title: "Incomplete",
  }

  const result = await createActivityLoader(async () => [incomplete])()

  assert.equal(result.length, RECOMMENDATIONS.length)
  assert.ok(!result.find((r) => r.slug === "incomplete-sanity-only"))
})

test("merged result has no duplicates by slug", async () => {
  const target = RECOMMENDATIONS[0]
  assert.ok(target, "expected at least one mock")
  const override: SanityActivity = {
    id: target.id,
    slug: target.slug,
    title: "Override",
  }

  const result = await createActivityLoader(async () => [override])()

  const slugs = result.map((r) => r.slug)
  assert.equal(new Set(slugs).size, slugs.length)
})

test("createActivityBySlugGetter returns the activity with the given slug", async () => {
  const target = RECOMMENDATIONS[0]
  assert.ok(target, "expected at least one mock")
  const getActivityBySlug = createActivityBySlugGetter(async () => RECOMMENDATIONS)

  assert.equal(await getActivityBySlug(target.slug), target)
})

test("createActivityBySlugGetter returns null for an unknown slug", async () => {
  const getActivityBySlug = createActivityBySlugGetter(async () => RECOMMENDATIONS)

  assert.equal(await getActivityBySlug("no-such-activity"), null)
})

test("createActivitiesByIdGetter returns only the activities with the given IDs", async () => {
  const [pedalboard, boxing] = RECOMMENDATIONS
  assert.ok(pedalboard && boxing, "expected at least two mocks")
  const getActivitiesByIds = createActivitiesByIdGetter(async () => RECOMMENDATIONS)

  const activities = await getActivitiesByIds([boxing.id, pedalboard.id, "activity-deleted-from-sanity"])

  assert.deepEqual(
    activities.map((activity) => activity.id).sort(),
    [boxing.id, pedalboard.id].sort(),
  )
})

test("challenges from Sanity are merged onto a matching mock", async () => {
  const target = RECOMMENDATIONS[0]
  assert.ok(target, "expected at least one mock")
  const override: SanityActivity = {
    id: target.id,
    slug: target.slug,
    title: target.title,
    challenges: [
      { key: "plan", title: "Plan your signal chain", inputs: [{ key: "chain", label: "Pedal order", kind: "long_text", required: true }] },
    ],
  }

  const result = await createActivityLoader(async () => [override])()

  const matched = result.find((r) => r.slug === target.slug)
  assert.ok(matched)
  assert.deepEqual(matched.challenges, override.challenges)
})

test("Sanity-only activities with null challenges have no challenges", async () => {
  const sanityOnly = {
    id: "activity-sanity-only-no-challenges",
    slug: "sanity-only-no-challenges",
    title: "Sanity Only",
    imageUrl: "https://cdn.sanity.io/images/example.jpg",
    type: "Creative",
    field: "Film",
    estimated_time: "An afternoon",
    challenges: null,
  } as unknown as SanityActivity

  const result = await createActivityLoader(async () => [sanityOnly])()

  const matched = result.find((r) => r.slug === "sanity-only-no-challenges")
  assert.ok(matched)
  assert.equal(matched.challenges, undefined)
})

test("materials from Sanity are merged onto a matching mock, and null falls through", async () => {
  const [withMaterials, withNull] = RECOMMENDATIONS
  assert.ok(withMaterials && withNull, "expected at least two mocks")
  const overrides = [
    { id: withMaterials.id, slug: withMaterials.slug, title: withMaterials.title, materials: ["A pen"] },
    { id: withNull.id, slug: withNull.slug, title: withNull.title, materials: null },
  ] as unknown as SanityActivity[]

  const result = await createActivityLoader(async () => overrides)()

  assert.deepEqual(result.find((r) => r.slug === withMaterials.slug)?.materials, ["A pen"])
  assert.deepEqual(result.find((r) => r.slug === withNull.slug)?.materials, withNull.materials)
})
