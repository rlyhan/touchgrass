import { fireEvent, render, screen, waitFor } from "@testing-library/react-native"

jest.mock("expo-router", () => ({
  router: { back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn() },
  useLocalSearchParams: jest.fn(),
}))

jest.mock("@/lib/recommendations/api", () => ({
  getCachedActivity: jest.fn(),
  fetchActivityBySlug: jest.fn(),
}))

jest.mock("react-native-safe-area-context", () => require("@/test-utils/mocks").safeAreaMock)

jest.mock("lucide-react-native", () => require("@/test-utils/mocks").lucideMock)

import * as Api from "@/lib/recommendations/api"
import { RECOMMENDATIONS } from "@touchgrass/mocks/recommendations"
import type { Activity } from "@touchgrass/types"
import * as ExpoRouter from "expo-router"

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

describe("ChallengePage", () => {
  beforeEach(() => {
    jest.clearAllMocks()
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

  it("shows long text and link inputs", () => {
    mockUseLocalSearchParams.mockReturnValue({ slug: cookbook.slug, challengeKey: "write-final-recipe" })
    mockGetCachedActivity.mockReturnValue(cookbook)
    render(<ChallengePage />)

    expect(screen.getByLabelText("What would you change?")).toBeTruthy()
    expect(screen.getByLabelText("SoundCloud link")).toBeTruthy()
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
})
