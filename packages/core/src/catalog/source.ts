import type { Activity } from "@touchgrass/types"

import { RECOMMENDATIONS } from "@touchgrass/mocks/recommendations"

import { activitySchema } from "./schema.js"

// Sanity always returns _id and enforces title + slug as required; every other field may be null
// while an editor is mid-migration. The merge layer treats nulls as "fall
// through to the mock value" so partial Sanity docs don't break the UI.
export type SanityActivity = Partial<Activity> & Pick<Activity, "id" | "title" | "slug">

export type LoadActivities = () => Promise<Activity[]>
export type LoadSanityActivities = () => Promise<SanityActivity[]>

export function createActivityLoader(
  fetchFromSanity: LoadSanityActivities,
): LoadActivities {
  return async () => {
    const fromSanity = await fetchFromSanity()
    const sanityBySlug = new Map(fromSanity.map((s) => [s.slug, s]))
    const mockSlugs = new Set(RECOMMENDATIONS.map((m) => m.slug))

    const mergedMocks = RECOMMENDATIONS.map((mock) => {
      const sanity = sanityBySlug.get(mock.slug)
      return sanity ? mergeNonNull(mock, sanity) : mock
    })

    const sanityOnly: Activity[] = []
    for (const s of fromSanity) {
      if (mockSlugs.has(s.slug)) continue
      const parsed = activitySchema.safeParse(s)
      if (parsed.success) {
        sanityOnly.push(parsed.data)
      } else {
        console.error(
          "Dropping Sanity-only activity that is missing required fields",
          { slug: s.slug, issues: parsed.error.issues },
        )
      }
    }

    return [...sanityOnly, ...mergedMocks]
  }
}

export function createActivityBySlugGetter(loadActivities: LoadActivities) {
  return async (slug: string): Promise<Activity | null> => {
    const activities = await loadActivities()
    return activities.find((a) => a.slug === slug) ?? null
  }
}

export function createActivitiesByIdGetter(loadActivities: LoadActivities) {
  return async (ids: string[]): Promise<Activity[]> => {
    const activities = await loadActivities()
    return activities.filter((a) => ids.includes(a.id))
  }
}

function mergeNonNull(base: Activity, override: SanityActivity): Activity {
  const result: Activity = { ...base }
  for (const key of Object.keys(override) as (keyof SanityActivity)[]) {
    const value = override[key]
    if (value !== null && value !== undefined) {
      // Casting is safe because each key on SanityActivity is a key on Activity
      // and the value type matches.
      ;(result as Record<string, unknown>)[key] = value
    }
  }
  return result
}
