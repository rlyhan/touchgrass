import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native"

jest.mock("expo-router", () => ({
  router: { back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn() },
  useLocalSearchParams: jest.fn(),
}))

jest.mock("@/lib/recommendations/api", () => ({
  getCachedActivity: jest.fn(),
  fetchActivityBySlug: jest.fn(),
}))

jest.mock("@/lib/auth/fetch", () => ({ authedFetch: jest.fn() }))

jest.mock("@/lib/challenges/api", () => ({
  ...jest.requireActual("@/lib/challenges/api"),
  submitChallenge: jest.fn(),
  fetchProgress: jest.fn(),
}))

jest.mock("@/lib/to-do/to-do-store", () => ({ markActivityCompleted: jest.fn(), refreshTodoLists: jest.fn(() => Promise.resolve(true)) }))

jest.mock("react-native-toast-message", () => ({ __esModule: true, default: { show: jest.fn() } }))

jest.mock("react-native-safe-area-context", () => require("@/test-utils/mocks").safeAreaMock)

jest.mock("lucide-react-native", () => require("@/test-utils/mocks").lucideMock)

import * as ChallengesApi from "@/lib/challenges/api"
import * as Api from "@/lib/recommendations/api"
import * as TodoStore from "@/lib/to-do/to-do-store"
import { RECOMMENDATIONS } from "@touchgrass/mocks/recommendations"
import type { Activity } from "@touchgrass/types"
import * as ExpoRouter from "expo-router"
import Toast from "react-native-toast-message"

import ChallengePage from "@/app/(authed)/activities/[slug]/challenges/[challengeKey]"

const cookbook: Activity = {
  ...RECOMMENDATIONS[0],
  slug: "develop-a-personal-cookbook",
  challenges: [
    {
      key: "set-up-book",
      title: "Set up your book",
      instructions: "Find a pen and a blank notebook.",
      inputs: [{ key: "cookbook-title", label: "What is your cookbook called?", kind: "short_text", required: true }],
    },
    { key: "record", title: "Record a minute of humming", inputs: [] },
    {
      key: "record-with-lyrics",
      title: "Record again with lyrics",
      inputs: [{ key: "recorded", label: "I've recorded my song with lyrics", kind: "confirm", required: true }],
    },
    {
      key: "write-final-recipe",
      title: "Write down the final recipe",
      inputs: [
        { key: "notes", label: "What would you change?", kind: "long_text", required: true },
        { key: "link", label: "SoundCloud link", kind: "url", required: true },
        { key: "dish-photo", label: "Photo of your cooked dish", kind: "file", required: false, accept: ["image"] },
      ],
    },
  ],
}

const mockUseLocalSearchParams = jest.mocked(ExpoRouter.useLocalSearchParams)
const mockGetCachedActivity = jest.mocked(Api.getCachedActivity)
const mockFetchActivityBySlug = jest.mocked(Api.fetchActivityBySlug)
const mockSubmitChallenge = jest.mocked(ChallengesApi.submitChallenge)
const ATTEMPT_ID = "6f1c9a52-3d7e-4b8a-9c21-0e5f4d3b2a19"
const mockFetchProgress = jest.mocked(ChallengesApi.fetchProgress)
const mockBack = jest.mocked(ExpoRouter.router.back)
const mockCanGoBack = jest.mocked(ExpoRouter.router.canGoBack)

describe("ChallengePage", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockFetchProgress.mockResolvedValue({ attemptId: ATTEMPT_ID, status: "in_progress", submissions: [] })
  })

  it("shows the challenge's position, title, instructions and question", () => {
    mockUseLocalSearchParams.mockReturnValue({ slug: cookbook.slug, challengeKey: "set-up-book" })
    mockGetCachedActivity.mockReturnValue(cookbook)
    render(<ChallengePage />)

    expect(screen.getByText("Challenge 1 of 4")).toBeTruthy()
    expect(screen.getByText("Set up your book")).toBeTruthy()
    expect(screen.getByText("Find a pen and a blank notebook.")).toBeTruthy()
    expect(screen.getByLabelText("What is your cookbook called?")).toBeTruthy()
    expect(mockFetchActivityBySlug).not.toHaveBeenCalled()
  })

  it("shows no inputs for a challenge that is just ticked off", () => {
    mockUseLocalSearchParams.mockReturnValue({ slug: cookbook.slug, challengeKey: "record" })
    mockGetCachedActivity.mockReturnValue(cookbook)
    render(<ChallengePage />)

    expect(screen.getByText("Challenge 2 of 4")).toBeTruthy()
    expect(screen.queryByRole("checkbox")).toBeNull()
  })

  it("toggles a tick box input", () => {
    mockUseLocalSearchParams.mockReturnValue({ slug: cookbook.slug, challengeKey: "record-with-lyrics" })
    mockGetCachedActivity.mockReturnValue(cookbook)
    render(<ChallengePage />)

    const checkbox = screen.getByRole("checkbox", { name: "I've recorded my song with lyrics" })
    expect(checkbox.props.accessibilityState).toEqual({ checked: false })
    fireEvent.press(checkbox)
    expect(checkbox.props.accessibilityState).toEqual({ checked: true })
  })

  it("shows long text and link inputs", () => {
    mockUseLocalSearchParams.mockReturnValue({ slug: cookbook.slug, challengeKey: "write-final-recipe" })
    mockGetCachedActivity.mockReturnValue(cookbook)
    render(<ChallengePage />)

    expect(screen.getByLabelText("What would you change?")).toBeTruthy()
    expect(screen.getByLabelText("SoundCloud link")).toBeTruthy()
  })

  it("shows a placeholder for photo inputs", () => {
    mockUseLocalSearchParams.mockReturnValue({ slug: cookbook.slug, challengeKey: "write-final-recipe" })
    mockGetCachedActivity.mockReturnValue(cookbook)
    render(<ChallengePage />)

    expect(screen.getByText("Photo of your cooked dish (optional)")).toBeTruthy()
    expect(screen.getByText("Photo uploads are coming soon")).toBeTruthy()
  })

  it("fetches the activity when it isn't cached", async () => {
    mockUseLocalSearchParams.mockReturnValue({ slug: cookbook.slug, challengeKey: "set-up-book" })
    mockGetCachedActivity.mockReturnValue(undefined)
    mockFetchActivityBySlug.mockResolvedValue(cookbook)
    render(<ChallengePage />)

    expect(await screen.findByText("Set up your book")).toBeTruthy()
    expect(mockFetchActivityBySlug).toHaveBeenCalledWith(cookbook.slug)
  })

  it("says the challenge wasn't found for an unknown key", () => {
    mockUseLocalSearchParams.mockReturnValue({ slug: cookbook.slug, challengeKey: "nope" })
    mockGetCachedActivity.mockReturnValue(cookbook)
    render(<ChallengePage />)

    expect(screen.getByText("Challenge not found.")).toBeTruthy()
  })

  it("shows an error when the activity can't be loaded", async () => {
    mockUseLocalSearchParams.mockReturnValue({ slug: cookbook.slug, challengeKey: "set-up-book" })
    mockGetCachedActivity.mockReturnValue(undefined)
    mockFetchActivityBySlug.mockRejectedValue(new Error("network error"))
    render(<ChallengePage />)

    await waitFor(() => expect(screen.getByText("Couldn't load challenge.")).toBeTruthy())
  })

  describe("Mark complete", () => {
    function markComplete() {
      return screen.getByRole("button", { name: "Mark complete" })
    }

    it("is disabled until every required input is answered", async () => {
      mockUseLocalSearchParams.mockReturnValue({ slug: cookbook.slug, challengeKey: "set-up-book" })
      mockGetCachedActivity.mockReturnValue(cookbook)
      render(<ChallengePage />)
      await act(async () => {})

      expect(markComplete().props.accessibilityState).toEqual({ disabled: true })
      fireEvent.changeText(screen.getByLabelText("What is your cookbook called?"), "   ")
      expect(markComplete().props.accessibilityState).toEqual({ disabled: true })
      fireEvent.changeText(screen.getByLabelText("What is your cookbook called?"), "Family dinners")
      expect(markComplete().props.accessibilityState).toEqual({ disabled: false })
    })

    it("saves the answers and goes back to the activity", async () => {
      mockUseLocalSearchParams.mockReturnValue({ slug: cookbook.slug, challengeKey: "record-with-lyrics" })
      mockGetCachedActivity.mockReturnValue(cookbook)
      mockSubmitChallenge.mockResolvedValue({ attemptId: ATTEMPT_ID, status: "in_progress", submissions: [] })
      mockCanGoBack.mockReturnValue(true)
      render(<ChallengePage />)
      await act(async () => {})

      fireEvent.press(screen.getByRole("checkbox", { name: "I've recorded my song with lyrics" }))
      await act(async () => fireEvent.press(markComplete()))

      expect(mockSubmitChallenge).toHaveBeenCalledWith(cookbook.id, "record-with-lyrics", ATTEMPT_ID, { recorded: true })
      expect(mockBack).toHaveBeenCalled()
      expect(TodoStore.markActivityCompleted).not.toHaveBeenCalled()
    })

    it("marks the activity completed when the server says the last challenge finished it", async () => {
      mockUseLocalSearchParams.mockReturnValue({ slug: cookbook.slug, challengeKey: "record" })
      mockGetCachedActivity.mockReturnValue(cookbook)
      mockSubmitChallenge.mockResolvedValue({ attemptId: ATTEMPT_ID, status: "completed", submissions: [] })
      render(<ChallengePage />)
      await act(async () => {})

      await act(async () => fireEvent.press(markComplete()))

      expect(TodoStore.markActivityCompleted).toHaveBeenCalledWith(cookbook.id)
    })

    it("can be pressed straight away for a challenge with no inputs", async () => {
      mockUseLocalSearchParams.mockReturnValue({ slug: cookbook.slug, challengeKey: "record" })
      mockGetCachedActivity.mockReturnValue(cookbook)
      mockSubmitChallenge.mockResolvedValue({ attemptId: ATTEMPT_ID, status: "in_progress", submissions: [] })
      render(<ChallengePage />)
      await act(async () => {})

      await act(async () => fireEvent.press(markComplete()))

      expect(mockSubmitChallenge).toHaveBeenCalledWith(cookbook.id, "record", ATTEMPT_ID, {})
    })

    it("shows which answer the server rejected and stays on the screen", async () => {
      mockUseLocalSearchParams.mockReturnValue({ slug: cookbook.slug, challengeKey: "write-final-recipe" })
      mockGetCachedActivity.mockReturnValue(cookbook)
      mockSubmitChallenge.mockRejectedValue(new ChallengesApi.ChallengeAnswerError("link", "must be an http or https link"))
      render(<ChallengePage />)
      await act(async () => {})

      fireEvent.changeText(screen.getByLabelText("What would you change?"), "Less salt")
      fireEvent.changeText(screen.getByLabelText("SoundCloud link"), "soundcloud")
      await act(async () => fireEvent.press(markComplete()))

      expect(mockSubmitChallenge).toHaveBeenCalledWith(cookbook.id, "write-final-recipe", ATTEMPT_ID, {
        notes: "Less salt",
        link: "soundcloud",
      })
      expect(screen.getByText("SoundCloud link: must be an http or https link")).toBeTruthy()
      expect(mockBack).not.toHaveBeenCalled()
    })

    it("fills in saved answers and offers to save changes", async () => {
      mockUseLocalSearchParams.mockReturnValue({ slug: cookbook.slug, challengeKey: "set-up-book" })
      mockGetCachedActivity.mockReturnValue(cookbook)
      mockFetchProgress.mockResolvedValue({
        attemptId: ATTEMPT_ID,
        status: "in_progress",
        submissions: [{ challengeKey: "set-up-book", answers: { "cookbook-title": "Family dinners" }, completedAt: "2026-12-06T00:00:00Z" }],
      })
      render(<ChallengePage />)

      expect(await screen.findByRole("button", { name: "Save changes" })).toBeTruthy()
      expect(mockFetchProgress).toHaveBeenCalledWith(cookbook.id)
      expect(screen.getByLabelText("What is your cookbook called?").props.value).toBe("Family dinners")
    })

    it("shows a general error when saving fails", async () => {
      mockUseLocalSearchParams.mockReturnValue({ slug: cookbook.slug, challengeKey: "record" })
      mockGetCachedActivity.mockReturnValue(cookbook)
      mockSubmitChallenge.mockRejectedValue(new Error("network error"))
      render(<ChallengePage />)
      await act(async () => {})

      await act(async () => fireEvent.press(markComplete()))

      expect(screen.getByText("There was an error saving this challenge. Please try again later.")).toBeTruthy()
    })

    it("goes back to the activity when its attempt was replaced on another device", async () => {
      mockUseLocalSearchParams.mockReturnValue({ slug: cookbook.slug, challengeKey: "record" })
      mockGetCachedActivity.mockReturnValue(cookbook)
      mockSubmitChallenge.mockRejectedValue(new ChallengesApi.AttemptReplacedError())
      mockCanGoBack.mockReturnValue(true)
      render(<ChallengePage />)
      await act(async () => {})

      await act(async () => fireEvent.press(markComplete()))

      expect(Toast.show).toHaveBeenCalledWith(expect.objectContaining({ type: "info", text1: "This activity was updated on another device." }))
      expect(TodoStore.refreshTodoLists).toHaveBeenCalled()
      expect(mockBack).toHaveBeenCalled()
      expect(screen.queryByText("There was an error saving this challenge. Please try again later.")).toBeNull()
    })
  })
})
