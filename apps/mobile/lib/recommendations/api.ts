import type {
  Activity,
  RecommendationsResponse,
} from "@touchgrass/types"

import { UnauthenticatedError } from "@/lib/auth/errors"
import { authedFetch } from "@/lib/auth/fetch"
import { apiUrl } from "@/lib/config"

export { UnauthenticatedError } from "@/lib/auth/errors"

const activityCache = new Map<string, Activity>()

export function getCachedActivity(slug: string): Activity | undefined {
  return activityCache.get(slug)
}

export class ProfileNotFoundError extends Error {
  constructor() {
    super("Profile not found")
    this.name = "ProfileNotFoundError"
  }
}

export async function fetchRecommendations({ signal }: { signal?: AbortSignal } = {}): Promise<RecommendationsResponse> {
  const response = await authedFetch(apiUrl("/recommendations"), { signal })

  if (response.status === 401) {
    throw new UnauthenticatedError()
  }

  if (response.status === 404) {
    throw new ProfileNotFoundError()
  }

  if (!response.ok) {
    throw new Error(`Failed to fetch recommendations (${response.status})`)
  }

  const body = (await response.json()) as RecommendationsResponse
  const recommendations = body.recommendations ?? []
  // A logout resets the query, aborting this signal; its response must not refill the catalog cache.
  if (!signal?.aborted) for (const activity of recommendations) activityCache.set(activity.slug, activity)
  return {
    recommendations,
    patternWeights: body.patternWeights,
    matchLabels: body.matchLabels ?? {},
    interests: body.interests ?? [],
  }
}

export async function fetchActivityBySlug(slug: string): Promise<Activity | null> {
  const response = await authedFetch(
    apiUrl(`/activities/${encodeURIComponent(slug)}`),
  )

  if (response.status === 401) throw new UnauthenticatedError()
  if (response.status === 404) return null
  if (!response.ok) {
    throw new Error(`Failed to fetch activity (${response.status})`)
  }

  const body = (await response.json()) as { activity: Activity }
  activityCache.set(body.activity.slug, body.activity)
  return body.activity
}
