// The user's recommendations response, held in the TanStack Query cache. The recommendations screen lists it;
// browse and the activity page read why each activity matched and the user's interests from it.
import { useQuery } from "@tanstack/react-query"

import { setCachedPatternWeights } from "@/lib/patterns/cache"
import { queryClient } from "@/lib/query-client"
import { fetchRecommendations } from "@/lib/recommendations/api"
import type { ActivityField, MatchLabel, RecommendationsResponse } from "@touchgrass/types"

export const RECOMMENDATIONS_KEY = ["recommendations"] as const
const EMPTY_LABELS: Readonly<Record<string, MatchLabel>> = {}
const EMPTY_INTERESTS: readonly ActivityField[] = []

// Bumped on clear (logout, preferences save) so a fetch started before it doesn't cache the previous user's pattern weights.
let clearCount = 0

async function loadRecommendations(): Promise<RecommendationsResponse> {
  const generation = clearCount
  const response = await fetchRecommendations()
  if (generation === clearCount && response.patternWeights) setCachedPatternWeights(response.patternWeights)
  return response
}

// Drops the cached recommendations, cancelling a fetch in flight, and refetches them for screens still mounted.
export function clearRecommendationStore(): void {
  clearCount += 1
  void queryClient.resetQueries({ queryKey: RECOMMENDATIONS_KEY })
}

const selectMatchLabels = (response: RecommendationsResponse) => response.matchLabels
const selectInterests = (response: RecommendationsResponse) => response.interests

export function useRecommendations() {
  return useQuery({ queryKey: RECOMMENDATIONS_KEY, queryFn: loadRecommendations }, queryClient)
}

export function useMatchLabels(): Readonly<Record<string, MatchLabel>> {
  return useQuery({ queryKey: RECOMMENDATIONS_KEY, queryFn: loadRecommendations, select: selectMatchLabels }, queryClient).data ?? EMPTY_LABELS
}

export function useInterests(): readonly ActivityField[] {
  return useQuery({ queryKey: RECOMMENDATIONS_KEY, queryFn: loadRecommendations, select: selectInterests }, queryClient).data ?? EMPTY_INTERESTS
}
