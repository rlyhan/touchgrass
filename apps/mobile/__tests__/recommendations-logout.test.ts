// Per-user recommendation data must never outlive a logout, even when a request is still in flight.
// Only the helpers below know how recommendations are fetched, cleared and read; the tests describe
// behaviour, so moving to another data layer (e.g. TanStack Query) means rewriting just the helpers.
jest.mock("@/lib/auth/fetch", () => ({
  authedFetch: jest.fn(),
}))

jest.mock("@/lib/config", () => ({
  apiUrl: (path: string) => `http://test${path}`,
}))

import { act, renderHook, waitFor } from "@testing-library/react-native"
import type { ActivityField, PatternTypeId, RecommendationsResponse } from "@touchgrass/types"

import { authedFetch } from "@/lib/auth/fetch"
import { clearPatternWeightsCache, getCachedPatternWeights } from "@/lib/patterns/cache"
import { queryClient } from "@/lib/query-client"
import {
  clearRecommendationStore,
  useInterests,
  useMatchLabels,
  useRecommendations,
} from "@/lib/recommendations/recommendation-store"

const mockAuthedFetch = jest.mocked(authedFetch)

function responseFor(slug: string, patternId: PatternTypeId, interest: ActivityField): RecommendationsResponse {
  return {
    recommendations: [{ slug }],
    matchLabels: { [slug]: { kind: "personality", patternId, sharedActivityTypesByMotivation: {} } },
    patternWeights: { [patternId]: 1 },
    interests: [interest],
  } as unknown as RecommendationsResponse
}

function serverReply(body: RecommendationsResponse): Response {
  return { status: 200, ok: true, json: async () => body } as unknown as Response
}

// Starts a request whose reply is held back until `respond` is called.
function startRecommendationsRequest() {
  let reply!: (response: Response) => void
  mockAuthedFetch.mockReturnValueOnce(new Promise<Response>((resolve) => (reply = resolve)))
  renderHook(() => useRecommendations()).unmount()
  return async (body: RecommendationsResponse) => {
    reply(serverReply(body))
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
  }
}

async function loadRecommendations(body: RecommendationsResponse) {
  mockAuthedFetch.mockResolvedValueOnce(serverReply(body))
  const { result } = renderHook(() => useRecommendations())
  await waitFor(() => expect(result.current.isSuccess).toBe(true))
}

function logOut() {
  clearPatternWeightsCache()
  clearRecommendationStore()
}

function readRecommendationState() {
  const { result } = renderHook(() => ({
    matchLabels: useMatchLabels(),
    interests: [...useInterests()],
  }))
  return { ...result.current, patternWeights: getCachedPatternWeights() }
}

const userA = responseFor("pottery", "1-HH", "Art")
const userB = responseFor("climbing", "2-LL", "Sports")

beforeEach(() => {
  mockAuthedFetch.mockReset()
  logOut()
  queryClient.clear()
})

describe("recommendations across logout", () => {
  it("shows the loaded user's recommendations", async () => {
    await loadRecommendations(userA)

    expect(readRecommendationState()).toEqual({
      matchLabels: { pottery: { kind: "personality", patternId: "1-HH", sharedActivityTypesByMotivation: {} } },
      interests: ["Art"],
      patternWeights: { "1-HH": 1 },
    })
  })

  it("forgets everything on logout", async () => {
    await loadRecommendations(userA)

    logOut()

    expect(readRecommendationState()).toEqual({
      matchLabels: {},
      interests: [],
      patternWeights: undefined,
    })
  })

  it("ignores a reply to a request started before logout", async () => {
    const respond = startRecommendationsRequest()

    logOut()
    await respond(userA)

    expect(readRecommendationState()).toEqual({
      matchLabels: {},
      interests: [],
      patternWeights: undefined,
    })
  })

  it("keeps the next user's recommendations when the previous user's reply arrives late", async () => {
    const respondToA = startRecommendationsRequest()

    logOut()
    await loadRecommendations(userB)
    await respondToA(userA)

    expect(readRecommendationState()).toEqual({
      matchLabels: { climbing: { kind: "personality", patternId: "2-LL", sharedActivityTypesByMotivation: {} } },
      interests: ["Sports"],
      patternWeights: { "2-LL": 1 },
    })
  })
})
