import { act, fireEvent, render, screen } from "@testing-library/react-native"
import { ActivityIndicator } from "react-native"

const mockFocusEffects: (() => void)[] = []

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn() },
  useFocusEffect: (effect: () => void) => {
    const { useEffect } = require("react")
    useEffect(() => {
      mockFocusEffects.push(effect)
      effect()
    }, [effect])
  },
}))

jest.mock("@/lib/completions/api", () => ({ fetchCompletedActivities: jest.fn() }))

jest.mock("react-native-safe-area-context", () => require("@/test-utils/mocks").safeAreaMock)

jest.mock("@/components/icons/grass-logo", () => require("@/test-utils/mocks").grassLogoMock)

import * as ExpoRouter from "expo-router"

import CompletedPage from "@/app/(authed)/(tabs)/completed"
import { UnauthenticatedError } from "@/lib/auth/errors"
import * as CompletionsApi from "@/lib/completions/api"

const mockFetchCompletedActivities = jest.mocked(CompletionsApi.fetchCompletedActivities)
const mockReplace = jest.mocked(ExpoRouter.router.replace)
const mockPush = jest.mocked(ExpoRouter.router.push)

describe("Completed page", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockFocusEffects.length = 0
    mockFetchCompletedActivities.mockResolvedValue([
      { id: "screenplay", title: "Write a horror screenplay", count: 2, completions: [] },
      { id: "pottery", title: "Take a pottery wheel class", count: 1, completions: [] },
    ])
  })

  it("shows a spinner, then a row per completed activity in the order received", async () => {
    const tree = render(<CompletedPage />)
    expect(tree.UNSAFE_getByType(ActivityIndicator)).toBeTruthy()

    expect(await screen.findByText("Write a horror screenplay (2)")).toBeTruthy()
    const rows = screen.getAllByText(/^(Write|Take)/).map((row) => row.props.children)
    expect(rows).toEqual(["Write a horror screenplay (2)", "Take a pottery wheel class"])
  })

  it("opens the completed activity when its row is tapped", async () => {
    render(<CompletedPage />)

    fireEvent.press(await screen.findByText("Write a horror screenplay (2)"))

    expect(mockPush).toHaveBeenCalledWith("/completions/screenplay")
  })

  it("shows an empty state when nothing is completed", async () => {
    mockFetchCompletedActivities.mockResolvedValue([])
    render(<CompletedPage />)

    expect(await screen.findByText(/Nothing completed yet/)).toBeTruthy()
  })

  it("refetches when the tab is focused again", async () => {
    render(<CompletedPage />)
    await screen.findByText("Take a pottery wheel class")
    expect(mockFetchCompletedActivities).toHaveBeenCalledTimes(1)

    mockFetchCompletedActivities.mockResolvedValue([{ id: "song", title: "Compose a song", count: 1, completions: [] }])
    act(() => mockFocusEffects.at(-1)?.())

    expect(await screen.findByText("Compose a song")).toBeTruthy()
    expect(mockFetchCompletedActivities).toHaveBeenCalledTimes(2)
  })

  it("offers a retry when loading fails", async () => {
    mockFetchCompletedActivities.mockRejectedValueOnce(new Error("boom"))
    render(<CompletedPage />)

    fireEvent.press(await screen.findByText("Try again"))

    expect(await screen.findByText("Take a pottery wheel class")).toBeTruthy()
  })

  it("sends the user to sign in when the session has expired", async () => {
    mockFetchCompletedActivities.mockRejectedValue(new UnauthenticatedError())
    render(<CompletedPage />)

    await screen.findByText(/Nothing completed yet/)
    expect(mockReplace).toHaveBeenCalledWith("/sign-in")
  })
})
