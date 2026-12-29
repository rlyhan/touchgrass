import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react-native"
import { ActivityIndicator } from "react-native"

// ── router ────────────────────────────────────────────────────────────────────
// jest.mock factories are hoisted above const declarations, so we must define
// mock fns inline and reference them via the module after import.
jest.mock("expo-router", () => ({
  router: { back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(), push: jest.fn() },
  useLocalSearchParams: jest.fn(),
  useFocusEffect: (effect: () => void) => {
    const { useEffect } = require("react")
    useEffect(effect, [effect])
  },
}))

jest.mock("@/lib/challenges/api", () => ({
  fetchProgress: jest.fn(() => Promise.resolve({ attemptId: null, status: null, submissions: [] })),
}))

// ── api ───────────────────────────────────────────────────────────────────────
jest.mock("@/lib/recommendations/api", () => ({
  getCachedActivity: jest.fn(),
  fetchActivityBySlug: jest.fn(),
  fetchRecommendations: jest.fn(() => Promise.resolve({ recommendations: [], matchLabels: {}, interests: [] })),
}))

// ── heavy native deps ─────────────────────────────────────────────────────────
jest.mock("react-native-safe-area-context", () => require("@/test-utils/mocks").safeAreaMock)

jest.mock("@/components/activities/activity-card", () => require("@/test-utils/mocks").activityCardMock)

jest.mock("@/components/ui/primary-button", () => ({
  PrimaryButton: ({ label }: { label: string }) => {
    const { Text } = require("react-native")
    return <Text testID="primary-button">{label}</Text>
  },
}))

jest.mock("@/lib/to-do/api", () => require("@/test-utils/mocks").todoApiMock)

jest.mock("lucide-react-native", () => require("@/test-utils/mocks").lucideMock)

// ── typed references to mocked modules ────────────────────────────────────────
import * as ChallengesApi from "@/lib/challenges/api"
import * as Api from "@/lib/recommendations/api"
import * as TodoApi from "@/lib/to-do/api"
import { clearTodoStore } from "@/lib/to-do/to-do-store"
import { queryClient } from "@/lib/query-client"
import { clearRecommendationStore } from "@/lib/recommendations/recommendation-store"
import { recommendationsResponse, setInterests, setMatchLabels } from "@/test-utils/recommendations"
import { RECOMMENDATIONS } from "@touchgrass/mocks/recommendations"
import type { Activity } from "@touchgrass/types"
import * as ExpoRouter from "expo-router"

// Strip description/instructions/tips so each section's empty-state can be
// asserted independently; the section-present cases construct their own
// fixtures below.
const ATTEMPT_ID = "6f1c9a52-3d7e-4b8a-9c21-0e5f4d3b2a19"

const ACTIVITY: Activity = {
  ...RECOMMENDATIONS[0],
  description: undefined,
  instructions: undefined,
  tips: undefined,
  materials: undefined,
  challenges: undefined,
}
const ACTIVITY_WITH_DESCRIPTION: Activity = {
  ...ACTIVITY,
  description: [
    {
      _type: "block",
      _key: "p1",
      style: "normal",
      children: [{ _type: "span", _key: "p1s1", text: "First paragraph.", marks: [] }],
      markDefs: [],
    },
    {
      _type: "block",
      _key: "p2",
      style: "normal",
      children: [{ _type: "span", _key: "p2s1", text: "Second paragraph.", marks: [] }],
      markDefs: [],
    },
  ],
}

const ACTIVITY_WITH_INSTRUCTIONS: Activity = {
  ...ACTIVITY,
  instructions: [
    { title: "Gather materials", description: "Buy a board and pedals." },
    { title: "Assemble the board", description: "Attach pedals with velcro." },
    { title: "Wire it up" },
  ],
}

const ACTIVITY_WITH_TIPS: Activity = {
  ...ACTIVITY,
  tips: [
    { key: "tip-a", description: "Start with a small board." },
    { key: "tip-b", description: "Use velcro for flexibility." },
  ],
}

const ACTIVITY_WITH_MATERIALS: Activity = {
  ...ACTIVITY,
  materials: ["A blank notebook", "A pen"],
}

const ACTIVITY_WITH_CHALLENGES: Activity = {
  ...ACTIVITY,
  challenges: [
    {
      key: "choose-films",
      title: "Choose a director and two films",
      instructions: "Pick films you haven't seen.",
      inputs: [{ key: "choices", label: "Which director and films did you choose?", kind: "short_text", required: true }],
    },
    {
      key: "record-humming",
      title: "Record a minute of humming",
      inputs: [],
    },
    {
      key: "cook-recipe",
      title: "Cook your recipe",
      inputs: [{ key: "changes", label: "What would you change?", kind: "long_text", required: true }],
    },
  ],
}

const mockBack = jest.mocked(ExpoRouter.router.back)
const mockReplace = jest.mocked(ExpoRouter.router.replace)
const mockPush = jest.mocked(ExpoRouter.router.push)
const mockCanGoBack = jest.mocked(ExpoRouter.router.canGoBack)
const mockUseLocalSearchParams = jest.mocked(ExpoRouter.useLocalSearchParams)
const mockGetCachedActivity = jest.mocked(Api.getCachedActivity)
const mockFetchActivityBySlug = jest.mocked(Api.fetchActivityBySlug)
const mockFetchRecommendations = jest.mocked(Api.fetchRecommendations)

import ActivityDetailPage from "@/app/(authed)/activities/[slug]"
import { ActivityCard } from "@/components/activities/activity-card"

// ── tests ─────────────────────────────────────────────────────────────────────
describe("ActivityDetailPage", () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  describe("activity not found", () => {
    it("shows not-found message when slug is absent", () => {
      mockUseLocalSearchParams.mockReturnValue({})
      render(<ActivityDetailPage />)
      expect(screen.getByText("Activity not found.")).toBeTruthy()
      expect(screen.queryByTestId("activity-card")).toBeNull()
    })

    it("shows a spinner while fetching, then not-found when the server has no such activity", async () => {
      mockUseLocalSearchParams.mockReturnValue({ slug: "unknown" })
      mockGetCachedActivity.mockReturnValue(undefined)
      mockFetchActivityBySlug.mockResolvedValue(null)

      render(<ActivityDetailPage />)

      expect(screen.UNSAFE_getByType(ActivityIndicator)).toBeTruthy()

      await waitFor(() => {
        expect(screen.getByText("Activity not found.")).toBeTruthy()
      })
      expect(screen.queryByTestId("activity-card")).toBeNull()
    })

    it("fetches the activity from the network when the cache misses and renders it", async () => {
      mockUseLocalSearchParams.mockReturnValue({ slug: ACTIVITY.slug })
      mockGetCachedActivity.mockReturnValue(undefined)
      mockFetchActivityBySlug.mockResolvedValue(ACTIVITY)

      render(<ActivityDetailPage />)

      await waitFor(() => {
        expect(screen.getByText(ACTIVITY.title)).toBeTruthy()
      })
      expect(mockFetchActivityBySlug).toHaveBeenCalledWith(ACTIVITY.slug)
    })

    it("shows an error message when the activity fetch rejects", async () => {
      mockUseLocalSearchParams.mockReturnValue({ slug: ACTIVITY.slug })
      mockGetCachedActivity.mockReturnValue(undefined)
      mockFetchActivityBySlug.mockRejectedValue(new Error("network error"))

      render(<ActivityDetailPage />)

      await waitFor(() => {
        expect(screen.getByText("Couldn't load activity.")).toBeTruthy()
      })
    })
  })

  describe("activity found", () => {
    beforeEach(() => {
      mockUseLocalSearchParams.mockReturnValue({ slug: ACTIVITY.slug })
      mockGetCachedActivity.mockReturnValue(ACTIVITY)
      // Default revalidation: server returns the same activity. Tests that
      // care about specific revalidation behavior override this.
      mockFetchActivityBySlug.mockResolvedValue(ACTIVITY)
    })

    it("revalidates from the network even when the activity is cached", () => {
      render(<ActivityDetailPage />)
      expect(mockFetchActivityBySlug).toHaveBeenCalledWith(ACTIVITY.slug)
    })

    it("keeps showing the cached activity if revalidation fails", async () => {
      mockFetchActivityBySlug.mockRejectedValue(new Error("network error"))
      render(<ActivityDetailPage />)

      await waitFor(() => expect(mockFetchActivityBySlug).toHaveBeenCalled())
      expect(screen.getByTestId("activity-card")).toBeTruthy()
      expect(screen.queryByText("Couldn't load activity.")).toBeNull()
    })

    it("updates the displayed activity when revalidation returns fresh data", async () => {
      const fresh: Activity = { ...ACTIVITY, title: "Fresh title from Sanity" }
      mockFetchActivityBySlug.mockResolvedValue(fresh)
      render(<ActivityDetailPage />)

      await waitFor(() => {
        expect(screen.getByText("Fresh title from Sanity")).toBeTruthy()
      })
    })

    it("renders the cached card and CTA", () => {
      render(<ActivityDetailPage />)

      expect(screen.getByTestId("activity-card")).toBeTruthy()
      expect(screen.getByText(ACTIVITY.title)).toBeTruthy()
      // expect(screen.getByTestId("primary-button")).toBeTruthy()
    })

    it("renders the description as paragraphs when set on the activity", () => {
      mockGetCachedActivity.mockReturnValue(ACTIVITY_WITH_DESCRIPTION)
      mockFetchActivityBySlug.mockResolvedValue(ACTIVITY_WITH_DESCRIPTION)
      render(<ActivityDetailPage />)

      expect(screen.getByText("About this activity")).toBeTruthy()
      expect(screen.getByText("First paragraph.")).toBeTruthy()
      expect(screen.getByText("Second paragraph.")).toBeTruthy()
    })

    it("hides the description section when the activity has no description", () => {
      // Default ACTIVITY has no description
      render(<ActivityDetailPage />)
      expect(screen.queryByText("About this activity")).toBeNull()
    })

    it("renders the instructions section with numbered items when present", () => {
      mockGetCachedActivity.mockReturnValue(ACTIVITY_WITH_INSTRUCTIONS)
      mockFetchActivityBySlug.mockResolvedValue(ACTIVITY_WITH_INSTRUCTIONS)
      render(<ActivityDetailPage />)

      expect(screen.getByText("Instructions")).toBeTruthy()
      expect(screen.getByText("1")).toBeTruthy()
      expect(screen.getByText("2")).toBeTruthy()
      expect(screen.getByText("3")).toBeTruthy()
      expect(screen.getByText("Gather materials")).toBeTruthy()
      expect(screen.getByText("Assemble the board")).toBeTruthy()
      expect(screen.getByText("Wire it up")).toBeTruthy()
      expect(screen.getByText("Buy a board and pedals.")).toBeTruthy()
      expect(screen.getByText("Attach pedals with velcro.")).toBeTruthy()
    })

    it("joins the instruction steps with a trail that stops at the last step", () => {
      mockGetCachedActivity.mockReturnValue(ACTIVITY_WITH_INSTRUCTIONS)
      mockFetchActivityBySlug.mockResolvedValue(ACTIVITY_WITH_INSTRUCTIONS)
      render(<ActivityDetailPage />)

      expect(screen.getAllByTestId("instruction-trail")).toHaveLength(2)
    })

    it("hides the instructions section when the activity has no instructions", () => {
      // Default ACTIVITY has no instructions
      render(<ActivityDetailPage />)
      expect(screen.queryByText("Instructions")).toBeNull()
    })

    it("hides the instructions section when instructions is an empty array", () => {
      const empty: Activity = { ...ACTIVITY, instructions: [] }
      mockGetCachedActivity.mockReturnValue(empty)
      mockFetchActivityBySlug.mockResolvedValue(empty)
      render(<ActivityDetailPage />)
      expect(screen.queryByText("Instructions")).toBeNull()
    })

    it("lists the challenges as a checklist with only the first one enabled and described", () => {
      mockGetCachedActivity.mockReturnValue(ACTIVITY_WITH_CHALLENGES)
      mockFetchActivityBySlug.mockResolvedValue(ACTIVITY_WITH_CHALLENGES)
      render(<ActivityDetailPage />)

      expect(screen.getByText("Challenges")).toBeTruthy()
      expect(screen.getByText("To complete this activity, complete the following challenges.")).toBeTruthy()
      expect(screen.getByText("Choose a director and two films")).toBeTruthy()
      expect(screen.getByText("Record a minute of humming")).toBeTruthy()
      expect(screen.getByText("Cook your recipe")).toBeTruthy()
      expect(screen.queryByText(/Asks for/)).toBeNull()
      expect(screen.getByText("Pick films you haven't seen.")).toBeTruthy()
      expect(screen.getAllByText("Tap to begin the challenge")).toHaveLength(1)
      expect(screen.getByText("1")).toBeTruthy()
      expect(screen.getByText("2")).toBeTruthy()
      expect(screen.getByText("3")).toBeTruthy()
      const items = screen.getAllByTestId("challenge-item")
      expect(items.map((item) => item.props.className.includes("opacity-40"))).toEqual([false, true, true])
    })

    it("lists the materials as bullet points when present", () => {
      mockGetCachedActivity.mockReturnValue(ACTIVITY_WITH_MATERIALS)
      mockFetchActivityBySlug.mockResolvedValue(ACTIVITY_WITH_MATERIALS)
      render(<ActivityDetailPage />)

      expect(screen.getByText("Materials")).toBeTruthy()
      expect(screen.getByText("A blank notebook")).toBeTruthy()
      expect(screen.getByText("A pen")).toBeTruthy()
      expect(screen.getAllByText("•")).toHaveLength(2)
    })

    it("hides the materials section when the activity has no materials", () => {
      render(<ActivityDetailPage />)
      expect(screen.queryByText("Materials")).toBeNull()
    })

    it("hides the materials section when materials is an empty array", () => {
      const empty: Activity = { ...ACTIVITY, materials: [] }
      mockGetCachedActivity.mockReturnValue(empty)
      mockFetchActivityBySlug.mockResolvedValue(empty)
      render(<ActivityDetailPage />)
      expect(screen.queryByText("Materials")).toBeNull()
    })

    it("opens the first challenge's screen when it is pressed", async () => {
      mockGetCachedActivity.mockReturnValue(ACTIVITY_WITH_CHALLENGES)
      mockFetchActivityBySlug.mockResolvedValue(ACTIVITY_WITH_CHALLENGES)
      render(<ActivityDetailPage />)

      fireEvent.press(screen.getByRole("button", { name: "Challenge 1: Choose a director and two films" }))

      await waitFor(() =>
        expect(mockPush).toHaveBeenCalledWith(`/activities/${ACTIVITY.slug}/challenges/choose-films`),
      )
      expect(TodoApi.startActivity).toHaveBeenCalledWith(ACTIVITY.id)
      clearTodoStore()
    })

    it("ignores challenge presses while the activity is starting, then opens the challenge once", async () => {
      let resolveStart: (lists: { todoList: string[]; inProgressList: string[] }) => void = () => {}
      jest.mocked(TodoApi.startActivity).mockReturnValueOnce(new Promise((resolve) => (resolveStart = resolve)))
      mockGetCachedActivity.mockReturnValue(ACTIVITY_WITH_CHALLENGES)
      mockFetchActivityBySlug.mockResolvedValue(ACTIVITY_WITH_CHALLENGES)
      render(<ActivityDetailPage />)
      await act(async () => {})
      const first = screen.getByRole("button", { name: "Challenge 1: Choose a director and two films" })

      fireEvent.press(first)
      await screen.findByRole("button", { name: "End challenges" })
      fireEvent.press(first)
      expect(mockPush).not.toHaveBeenCalled()

      await act(async () => resolveStart({ todoList: [], inProgressList: [ACTIVITY.id] }))

      expect(TodoApi.startActivity).toHaveBeenCalledTimes(1)
      expect(mockPush).toHaveBeenCalledTimes(1)
      clearTodoStore()
    })

    it("doesn't open later challenges, which are disabled", () => {
      mockGetCachedActivity.mockReturnValue(ACTIVITY_WITH_CHALLENGES)
      mockFetchActivityBySlug.mockResolvedValue(ACTIVITY_WITH_CHALLENGES)
      render(<ActivityDetailPage />)

      const second = screen.getByRole("button", { name: "Challenge 2: Record a minute of humming" })
      fireEvent.press(second)

      expect(second.props.accessibilityState).toEqual({ disabled: true })
      expect(mockPush).not.toHaveBeenCalled()
    })

    it("hides the challenges section when the activity has no challenges", () => {
      render(<ActivityDetailPage />)
      expect(screen.queryByText("Challenges")).toBeNull()
    })

    it("asks to continue the current challenge once the activity is started", async () => {
      clearTodoStore()
      jest.mocked(TodoApi.fetchActivityLists).mockResolvedValue({ todoList: [], inProgressList: [ACTIVITY.id], completedList: [] })
      mockGetCachedActivity.mockReturnValue(ACTIVITY_WITH_CHALLENGES)
      mockFetchActivityBySlug.mockResolvedValue(ACTIVITY_WITH_CHALLENGES)
      render(<ActivityDetailPage />)

      expect(await screen.findByText("Tap to continue this challenge")).toBeTruthy()
      expect(screen.queryByText("Tap to begin the challenge")).toBeNull()
      clearTodoStore()
    })

    it("ticks completed challenges and unlocks the next one", async () => {
      clearTodoStore()
      jest.mocked(TodoApi.fetchActivityLists).mockResolvedValue({ todoList: [], inProgressList: [ACTIVITY.id], completedList: [] })
      jest.mocked(ChallengesApi.fetchProgress).mockResolvedValue({
        attemptId: ATTEMPT_ID,
        status: "in_progress",
        submissions: [{ challengeKey: "choose-films", answers: { choices: "Carpenter" }, completedAt: "2026-12-06T00:00:00Z" }],
      })
      mockGetCachedActivity.mockReturnValue(ACTIVITY_WITH_CHALLENGES)
      mockFetchActivityBySlug.mockResolvedValue(ACTIVITY_WITH_CHALLENGES)
      render(<ActivityDetailPage />)

      const first = await screen.findByRole("button", { name: "Challenge 1: Choose a director and two films, completed" })
      expect(ChallengesApi.fetchProgress).toHaveBeenCalledWith(ACTIVITY.id)
      expect(first.props.accessibilityState).toEqual({ disabled: false })
      expect(screen.getByTestId("check-icon")).toBeTruthy()
      const second = screen.getByRole("button", { name: "Challenge 2: Record a minute of humming" })
      expect(second.props.accessibilityState).toEqual({ disabled: false })
      expect(screen.getByText("Tap to continue this challenge")).toBeTruthy()
      const third = screen.getByRole("button", { name: "Challenge 3: Cook your recipe" })
      expect(third.props.accessibilityState).toEqual({ disabled: true })

      fireEvent.press(second)
      await waitFor(() =>
        expect(mockPush).toHaveBeenCalledWith(`/activities/${ACTIVITY.slug}/challenges/record-humming`),
      )
      clearTodoStore()
    })

    it("shows a completed activity with every challenge ticked and disabled", async () => {
      clearTodoStore()
      jest.mocked(TodoApi.fetchActivityLists).mockResolvedValue({ todoList: [], inProgressList: [], completedList: [ACTIVITY.id] })
      jest.mocked(ChallengesApi.fetchProgress).mockResolvedValue({
        attemptId: ATTEMPT_ID,
        status: "completed",
        submissions: ["choose-films", "record-humming", "cook-recipe"].map((challengeKey) => ({
          challengeKey,
          answers: {},
          completedAt: "2026-12-06T00:00:00Z",
        })),
      })
      mockGetCachedActivity.mockReturnValue(ACTIVITY_WITH_CHALLENGES)
      mockFetchActivityBySlug.mockResolvedValue(ACTIVITY_WITH_CHALLENGES)
      render(<ActivityDetailPage />)

      expect(await screen.findByText("You've completed all the challenges for this activity.")).toBeTruthy()
      const items = screen.getAllByTestId("challenge-item")
      expect(items.map((item) => item.props.accessibilityState)).toEqual([
        { disabled: true },
        { disabled: true },
        { disabled: true },
      ])
      expect(items.every((item) => item.props.className.includes("opacity-40"))).toBe(true)
      expect(screen.UNSAFE_getByType(ActivityCard).props.onTodoPress).toBeUndefined()
      expect(screen.getAllByTestId("check-icon")).toHaveLength(3)
      expect(screen.queryByRole("button", { name: "End challenges" })).toBeNull()
      clearTodoStore()
    })

    it("starts a fresh run when doing a completed activity again", async () => {
      clearTodoStore()
      jest.mocked(TodoApi.fetchActivityLists).mockResolvedValue({ todoList: [], inProgressList: [], completedList: [ACTIVITY.id] })
      jest.mocked(ChallengesApi.fetchProgress).mockResolvedValue({ attemptId: ATTEMPT_ID, status: "in_progress", submissions: [] })
      jest.mocked(ChallengesApi.fetchProgress).mockResolvedValueOnce({
        attemptId: ATTEMPT_ID,
        status: "completed",
        submissions: ["choose-films", "record-humming", "cook-recipe"].map((challengeKey) => ({
          challengeKey,
          answers: {},
          completedAt: "2026-12-06T00:00:00Z",
        })),
      })
      jest.mocked(TodoApi.startActivity).mockResolvedValue({ todoList: [], inProgressList: [ACTIVITY.id] })
      mockGetCachedActivity.mockReturnValue(ACTIVITY_WITH_CHALLENGES)
      mockFetchActivityBySlug.mockResolvedValue(ACTIVITY_WITH_CHALLENGES)
      render(<ActivityDetailPage />)

      fireEvent.press(await screen.findByRole("button", { name: "Do this challenge again" }))
      expect(screen.getByText("Do this challenge again?")).toBeTruthy()
      await act(async () => {
        fireEvent.press(screen.getByRole("button", { name: "Start again" }))
      })

      expect(TodoApi.startActivity).toHaveBeenCalledWith(ACTIVITY.id)
      expect(screen.queryByText("You've completed all the challenges for this activity.")).toBeNull()
      const first = screen.getByRole("button", { name: "Challenge 1: Choose a director and two films" })
      expect(first.props.accessibilityState).toEqual({ disabled: false })
      expect(screen.getByRole("button", { name: "End challenges" })).toBeTruthy()
      clearTodoStore()
    })

    describe("End challenges", () => {
      const mockFetchActivityLists = jest.mocked(TodoApi.fetchActivityLists)

      beforeEach(() => {
        clearTodoStore()
      })

      afterEach(() => {
        clearTodoStore()
      })

      it("is hidden when the activity hasn't been started", async () => {
        mockFetchActivityLists.mockResolvedValue({ todoList: [], inProgressList: [], completedList: [] })
        render(<ActivityDetailPage />)
        await waitFor(() => expect(mockFetchActivityLists).toHaveBeenCalled())

        expect(screen.queryByRole("button", { name: "End challenges" })).toBeNull()
      })

      it("resets the attempt the warning was shown for once it is confirmed", async () => {
        mockFetchActivityLists.mockResolvedValue({ todoList: [], inProgressList: [ACTIVITY.id], completedList: [] })
        jest.mocked(ChallengesApi.fetchProgress).mockResolvedValue({ attemptId: ATTEMPT_ID, status: "in_progress", submissions: [] })
        render(<ActivityDetailPage />)

        const endButton = await screen.findByRole("button", { name: "End challenges" })
        await waitFor(() => expect(endButton.props.accessibilityState).toEqual(expect.objectContaining({ disabled: false })))
        fireEvent.press(endButton)
        expect(screen.getByText(/resets all your progress/)).toBeTruthy()
        await act(async () => {
          fireEvent.press(screen.getAllByRole("button", { name: "End challenges" }).at(-1)!)
        })

        expect(TodoApi.resetActivity).toHaveBeenCalledWith(ACTIVITY.id, ATTEMPT_ID)
      })

      it("can't be pressed until the attempt being ended is known", async () => {
        mockFetchActivityLists.mockResolvedValue({ todoList: [], inProgressList: [ACTIVITY.id], completedList: [] })
        jest.mocked(ChallengesApi.fetchProgress).mockReturnValueOnce(new Promise(() => {}))
        render(<ActivityDetailPage />)

        const endButton = await screen.findByRole("button", { name: "End challenges" })

        expect(endButton.props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }))
      })

      it("leaves the activity in progress when the warning is cancelled", async () => {
        mockFetchActivityLists.mockResolvedValue({ todoList: [], inProgressList: [ACTIVITY.id], completedList: [] })
        jest.mocked(ChallengesApi.fetchProgress).mockResolvedValue({ attemptId: ATTEMPT_ID, status: "in_progress", submissions: [] })
        render(<ActivityDetailPage />)

        const endButton = await screen.findByRole("button", { name: "End challenges" })
        await waitFor(() => expect(endButton.props.accessibilityState).toEqual(expect.objectContaining({ disabled: false })))
        fireEvent.press(endButton)
        fireEvent.press(screen.getByRole("button", { name: "Cancel" }))

        expect(TodoApi.resetActivity).not.toHaveBeenCalled()
        expect(screen.queryByText(/resets all your progress/)).toBeNull()
        expect(screen.getByRole("button", { name: "End challenges" })).toBeTruthy()
      })
    })

    it("hides the challenges section when challenges is an empty array", () => {
      const empty: Activity = { ...ACTIVITY, challenges: [] }
      mockGetCachedActivity.mockReturnValue(empty)
      mockFetchActivityBySlug.mockResolvedValue(empty)
      render(<ActivityDetailPage />)
      expect(screen.queryByText("Challenges")).toBeNull()
    })

    it("renders each tip with the 'Tip:' prefix and a lightbulb icon when present", () => {
      mockGetCachedActivity.mockReturnValue(ACTIVITY_WITH_TIPS)
      mockFetchActivityBySlug.mockResolvedValue(ACTIVITY_WITH_TIPS)
      render(<ActivityDetailPage />)

      expect(screen.getAllByTestId("lightbulb-icon")).toHaveLength(2)
      expect(screen.getAllByText("Tip: ")).toHaveLength(2)
      expect(screen.getByText(/Start with a small board\./)).toBeTruthy()
      expect(screen.getByText(/Use velcro for flexibility\./)).toBeTruthy()
    })

    it("hides the tips section when the activity has no tips", () => {
      // Default ACTIVITY has no tips
      render(<ActivityDetailPage />)
      expect(screen.queryByTestId("lightbulb-icon")).toBeNull()
    })

    it("hides the tips section when tips is an empty array", () => {
      const empty: Activity = { ...ACTIVITY, tips: [] }
      mockGetCachedActivity.mockReturnValue(empty)
      mockFetchActivityBySlug.mockResolvedValue(empty)
      render(<ActivityDetailPage />)
      expect(screen.queryByTestId("lightbulb-icon")).toBeNull()
    })

    it("calls router.back when the back button is pressed and history exists", async () => {
      mockCanGoBack.mockReturnValue(true)
      render(<ActivityDetailPage />)

      const backButton = screen.getByRole("button", { name: "Go back" })
      await act(async () => {
        fireEvent.press(backButton)
      })

      expect(mockBack).toHaveBeenCalledTimes(1)
      expect(mockReplace).not.toHaveBeenCalled()
    })

    it("redirects to recommendations when the back button is pressed and there's no history (deep link)", async () => {
      mockCanGoBack.mockReturnValue(false)
      render(<ActivityDetailPage />)

      const backButton = screen.getByRole("button", { name: "Go back" })
      await act(async () => {
        fireEvent.press(backButton)
      })

      expect(mockReplace).toHaveBeenCalledWith("/recommendations")
      expect(mockBack).not.toHaveBeenCalled()
    })
  })

  describe("why this matches you", () => {
    beforeEach(() => {
      queryClient.clear()
      mockUseLocalSearchParams.mockReturnValue({ slug: ACTIVITY.slug })
      mockGetCachedActivity.mockReturnValue(ACTIVITY)
      mockFetchActivityBySlug.mockResolvedValue(ACTIVITY)
    })

    afterEach(() => {
      clearRecommendationStore()
    })

    it("shows the pattern from a recommended label that carries one", () => {
      setMatchLabels({ [ACTIVITY.slug]: { kind: "recommended", patternId: "4-HH", sharedActivityTypesByMotivation: {} } })
      render(<ActivityDetailPage />)

      expect(screen.getByText("Why this matches you")).toBeTruthy()
      expect(screen.getByText("Enchanting Visionary")).toBeTruthy()
    })

    it("shows the pattern and a pill per shared motivation", () => {
      setMatchLabels({
        [ACTIVITY.slug]: {
          kind: "personality",
          patternId: "4-HH",
          sharedActivityTypesByMotivation: { explore_creative: ["Artistic", "Creative"], connect_with_people: ["Social"] },
        },
      })
      render(<ActivityDetailPage />)

      expect(screen.getByText("Enchanting Visionary")).toBeTruthy()
      const motivationReasons = within(screen.getByTestId("motivation-reasons"))
      expect(motivationReasons.getByText("Motivations")).toBeTruthy()
      expect(motivationReasons.getByText("Explore my creative side")).toBeTruthy()
      expect(motivationReasons.getByText("Connect with people and share experiences")).toBeTruthy()
    })

    it("doesn't show a pattern for an activity without a label", () => {
      setInterests([ACTIVITY.field])
      render(<ActivityDetailPage />)

      expect(within(screen.getByTestId("interest-reason-box")).getByText(ACTIVITY.field)).toBeTruthy()
      expect(screen.queryByTestId("pattern-reason-box")).toBeNull()
    })

    it("doesn't show a pattern for a label without one", () => {
      setMatchLabels({ [ACTIVITY.slug]: { kind: "recommended", sharedActivityTypesByMotivation: { explore_creative: ["Artistic"] } } })
      render(<ActivityDetailPage />)

      expect(screen.getByText("Explore my creative side")).toBeTruthy()
      expect(screen.queryByTestId("pattern-reason-box")).toBeNull()
    })

    it("shows the interest row alongside the label's reasons when the activity's field is an interest", () => {
      setMatchLabels({ [ACTIVITY.slug]: { kind: "personality", patternId: "4-HH", sharedActivityTypesByMotivation: {} } })
      setInterests([ACTIVITY.field])
      render(<ActivityDetailPage />)

      expect(within(screen.getByTestId("pattern-reason-box")).getByText("Enchanting Visionary")).toBeTruthy()
      expect(within(screen.getByTestId("interest-reason-box")).getByText(ACTIVITY.field)).toBeTruthy()
    })

    it("shows the section with only the interest row for an unlabelled activity in one of the user's interests", () => {
      setInterests([ACTIVITY.field])
      render(<ActivityDetailPage />)

      expect(screen.getByText("Why this matches you")).toBeTruthy()
      expect(within(screen.getByTestId("interest-reason-box")).getByText(ACTIVITY.field)).toBeTruthy()
      expect(screen.queryByTestId("pattern-reason-box")).toBeNull()
    })

    it("says the activity is the best pick of its type in the user's interests when picked for variety", () => {
      setMatchLabels({ [ACTIVITY.slug]: { kind: "recommended", sharedActivityTypesByMotivation: {}, pickedForVariety: true } })
      setInterests([ACTIVITY.field])
      render(<ActivityDetailPage />)

      expect(screen.getByText(ACTIVITY.type)).toBeTruthy()
      expect(screen.getByText(/pick in your interests\./)).toBeTruthy()
      expect(within(screen.getByTestId("variety-reason")).getByTestId("wrench-icon")).toBeTruthy()
    })

    it("leaves out 'in your interests' for a variety pick outside the user's interests", () => {
      setMatchLabels({ [ACTIVITY.slug]: { kind: "recommended", sharedActivityTypesByMotivation: {}, pickedForVariety: true } })
      render(<ActivityDetailPage />)

      expect(screen.getByText(/Your best-matching/)).toBeTruthy()
      expect(screen.queryByText(/in your interests/)).toBeNull()
    })

    it("shows no variety row for a recommended activity that wasn't picked for variety", () => {
      setMatchLabels({ [ACTIVITY.slug]: { kind: "recommended", sharedActivityTypesByMotivation: { explore_creative: ["Artistic"] } } })
      render(<ActivityDetailPage />)

      expect(screen.queryByText(/Your best-matching/)).toBeNull()
    })

    it("leaves out the interest row when the activity's field isn't one of the user's interests", () => {
      setMatchLabels({ [ACTIVITY.slug]: { kind: "personality", patternId: "4-HH", sharedActivityTypesByMotivation: {} } })
      setInterests(["Martial Arts"])
      render(<ActivityDetailPage />)

      expect(screen.getByText("Why this matches you")).toBeTruthy()
      expect(screen.queryByTestId("interest-reason-box")).toBeNull()
    })

    it("hides the section for an activity with no label or recommendations screen pattern", () => {
      render(<ActivityDetailPage />)

      expect(screen.queryByText("Why this matches you")).toBeNull()
    })

    it("fetches recommendations when none are loaded, then shows the reasons", async () => {
      mockFetchRecommendations.mockImplementationOnce(async () => recommendationsResponse({ matchLabels: { [ACTIVITY.slug]: { kind: "personality", patternId: "4-HH", sharedActivityTypesByMotivation: {} } } }))
      render(<ActivityDetailPage />)

      await waitFor(() => expect(mockFetchRecommendations).toHaveBeenCalledTimes(1))
      expect(await screen.findByText("Enchanting Visionary")).toBeTruthy()
    })

    it("doesn't fetch recommendations when they're already loaded", () => {
      setMatchLabels({ [ACTIVITY.slug]: { kind: "recommended", sharedActivityTypesByMotivation: {} } })
      render(<ActivityDetailPage />)

      expect(mockFetchRecommendations).not.toHaveBeenCalled()
    })

    it("still shows the activity when fetching recommendations fails", async () => {
      mockFetchRecommendations.mockRejectedValueOnce(new Error("network error"))
      render(<ActivityDetailPage />)

      await waitFor(() => expect(mockFetchRecommendations).toHaveBeenCalledTimes(1))
      await act(async () => {})
      expect(screen.getByTestId("activity-card")).toBeTruthy()
      expect(screen.queryByText("Why this matches you")).toBeNull()
    })

    it("leaves out the motivations heading when no motivation is shared", () => {
      setMatchLabels({ [ACTIVITY.slug]: { kind: "personality", patternId: "4-HH", sharedActivityTypesByMotivation: {} } })
      render(<ActivityDetailPage />)

      expect(screen.queryByTestId("motivation-reasons")).toBeNull()
    })

    it("shows the matched pattern's name in the pattern box", () => {
      setMatchLabels({ [ACTIVITY.slug]: { kind: "personality", patternId: "4-HH", sharedActivityTypesByMotivation: {} } })
      render(<ActivityDetailPage />)

      expect(within(screen.getByTestId("pattern-reason-box")).getByText("Enchanting Visionary")).toBeTruthy()
    })

    it("shows the field's icon in the interest box", () => {
      setInterests([ACTIVITY.field])
      render(<ActivityDetailPage />)

      expect(within(screen.getByTestId("interest-reason-box")).getByTestId("guitar-icon")).toBeTruthy()
    })
  })
})
