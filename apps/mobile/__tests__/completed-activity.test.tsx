import { fireEvent, render, screen } from "@testing-library/react-native"

const mockParams = { activityId: "screenplay" }

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: () => mockParams,
}))

jest.mock("@/lib/completions/api", () => ({ fetchCompletedActivities: jest.fn() }))

jest.mock("lucide-react-native", () => require("@/test-utils/mocks").lucideMock)

jest.mock("react-native-safe-area-context", () => require("@/test-utils/mocks").safeAreaMock)

import * as ExpoRouter from "expo-router"

import CompletedActivityPage from "@/app/(authed)/completions/[activityId]"
import { UnauthenticatedError } from "@/lib/auth/errors"
import * as CompletionsApi from "@/lib/completions/api"

const mockFetchCompletedActivities = jest.mocked(CompletionsApi.fetchCompletedActivities)
const mockReplace = jest.mocked(ExpoRouter.router.replace)
const mockBack = jest.mocked(ExpoRouter.router.back)

const LATEST = "2026-12-05T12:00:00.000Z"
const EARLIER = "2026-11-20T12:00:00.000Z"

function heading(iso: string) {
  return `Completed ${new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}`
}

describe("Completed activity page", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockParams.activityId = "screenplay"
    mockFetchCompletedActivities.mockResolvedValue([
      {
        id: "screenplay",
        title: "Write a horror screenplay",
        count: 2,
        completions: [
          {
            completedAt: LATEST,
            answers: [
              { label: "What's the logline?", value: "A house that remembers" },
              { label: "Link to your script", value: "https://example.com/v2" },
              { label: "Anything to add?", value: "Second draft" },
            ],
          },
          {
            completedAt: EARLIER,
            answers: [{ label: "What's the logline?", value: "A lighthouse keeper's last night" }],
          },
        ],
      },
    ])
  })

  it("shows each completion under its date, newest first, with input labels and answers", async () => {
    render(<CompletedActivityPage />)

    expect(await screen.findByText("Write a horror screenplay")).toBeTruthy()
    const dates = screen.getAllByText(/^Completed /).map((node) => node.props.children.join(""))
    expect(dates).toEqual([heading(LATEST), heading(EARLIER)])
    expect(screen.getAllByText("What's the logline?")).toHaveLength(2)
    expect(screen.getByText("A house that remembers")).toBeTruthy()
    expect(screen.getByText("A lighthouse keeper's last night")).toBeTruthy()
    expect(screen.getByText("https://example.com/v2")).toBeTruthy()
    expect(screen.getByText("Second draft")).toBeTruthy()
  })

  it("shows the date for a single completion too", async () => {
    mockFetchCompletedActivities.mockResolvedValue([
      {
        id: "screenplay",
        title: "Write a horror screenplay",
        count: 1,
        completions: [{ completedAt: LATEST, answers: [{ label: "What's the logline?", value: "An idea" }] }],
      },
    ])
    render(<CompletedActivityPage />)

    expect(await screen.findByText("An idea")).toBeTruthy()
    expect(screen.getAllByText(/^Completed /)).toHaveLength(1)
  })

  it("says so when the activity has no completions", async () => {
    mockParams.activityId = "unknown"
    render(<CompletedActivityPage />)

    expect(await screen.findByText("Completed activity not found.")).toBeTruthy()
  })

  it("offers a retry when loading fails", async () => {
    mockFetchCompletedActivities.mockRejectedValueOnce(new Error("boom"))
    render(<CompletedActivityPage />)

    fireEvent.press(await screen.findByText("Try again"))

    expect(await screen.findByText("Write a horror screenplay")).toBeTruthy()
  })

  it("sends the user to sign in when the session has expired", async () => {
    mockFetchCompletedActivities.mockRejectedValue(new UnauthenticatedError())
    render(<CompletedActivityPage />)

    await screen.findByText("Completed activity not found.")
    expect(mockReplace).toHaveBeenCalledWith("/sign-in")
  })

  it("goes back when the back button is pressed", async () => {
    render(<CompletedActivityPage />)
    await screen.findByText("Write a horror screenplay")

    fireEvent.press(screen.getByRole("button", { name: "Go back" }))

    expect(mockBack).toHaveBeenCalledTimes(1)
  })
})
