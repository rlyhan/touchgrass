// Seeds the recommendations query cache the way a loaded recommendations response would.
import { queryClient } from "@/lib/query-client"
import { RECOMMENDATIONS_KEY } from "@/lib/recommendations/recommendation-store"
import type { ActivityField, MatchLabel, RecommendationsResponse } from "@touchgrass/types"

export function recommendationsResponse(changes: Partial<RecommendationsResponse> = {}): RecommendationsResponse {
  return { recommendations: [], matchLabels: {}, interests: [], ...changes } as RecommendationsResponse
}

function seedRecommendations(changes: Partial<RecommendationsResponse>) {
  const current = queryClient.getQueryData<RecommendationsResponse>(RECOMMENDATIONS_KEY)
  queryClient.setQueryData(RECOMMENDATIONS_KEY, recommendationsResponse({ ...current, ...changes }))
}

export function setMatchLabels(matchLabels: Record<string, MatchLabel>): void {
  seedRecommendations({ matchLabels })
}

export function setInterests(interests: ActivityField[]): void {
  seedRecommendations({ interests })
}
