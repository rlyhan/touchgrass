import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react-native"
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

jest.mock("@/lib/to-do/api", () => require("@/test-utils/mocks").todoApiMock)

jest.mock("react-native-toast-message", () => ({ __esModule: true, default: { show: jest.fn() } }))

jest.mock("react-native-safe-area-context", () => require("@/test-utils/mocks").safeAreaMock)

jest.mock("@/components/icons/grass-logo", () => require("@/test-utils/mocks").grassLogoMock)

jest.mock("@/components/activities/activity-card", () => require("@/test-utils/mocks").activityCardMock)

import { RECOMMENDATIONS } from "@touchgrass/mocks/recommendations"
import * as ExpoRouter from "expo-router"

import TodoPage from "@/app/(authed)/(tabs)/to-do"
import { ActivityCard } from "@/components/activities/activity-card"
import { UnauthenticatedError } from "@/lib/auth/errors"
import * as TodoApi from "@/lib/to-do/api"
import { clearTodoStore, markActivityCompleted, useStartActivity } from "@/lib/to-do/to-do-store"

const mockFetchTodoActivities = jest.mocked(TodoApi.fetchTodoActivities)
const mockFetchActivityLists = jest.mocked(TodoApi.fetchActivityLists)
const mockRemoveFromTodoList = jest.mocked(TodoApi.removeFromTodoList)
const mockStartActivity = jest.mocked(TodoApi.startActivity)
const mockPush = jest.mocked(ExpoRouter.router.push)
const mockReplace = jest.mocked(ExpoRouter.router.replace)

const [pedalboard, boxing] = RECOMMENDATIONS

describe("To-Do page", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockFocusEffects.length = 0
    clearTodoStore()
    mockFetchActivityLists.mockResolvedValue({ todoList: [pedalboard.id, boxing.id], inProgressList: [], completedList: [] })
    mockFetchTodoActivities.mockResolvedValue({ todo: [pedalboard, boxing], inProgress: [], completed: [] })
  })

  it("shows a spinner, then the saved activities", async () => {
    const tree = render(<TodoPage />)
    expect(tree.UNSAFE_getByType(ActivityIndicator)).toBeTruthy()

    expect(await screen.findByText(pedalboard.title)).toBeTruthy()
    expect(screen.getByText(boxing.title)).toBeTruthy()
    expect(screen.getByText("Your To-Do list")).toBeTruthy()
    expect(screen.UNSAFE_getAllByType(ActivityCard)[0]?.props.onTodoPress).toEqual(expect.any(Function))
  })

  it("drops an activity as soon as it is removed from the list", async () => {
    mockRemoveFromTodoList.mockResolvedValue([boxing.id])
    render(<TodoPage />)
    await screen.findByText(pedalboard.title)

    act(() => screen.UNSAFE_getAllByType(ActivityCard)[0]?.props.onTodoPress())

    await waitFor(() => expect(screen.queryByText(pedalboard.title)).toBeNull())
    expect(screen.getByText(boxing.title)).toBeTruthy()
  })

  it("refetches when the tab is focused again", async () => {
    render(<TodoPage />)
    await screen.findByText(pedalboard.title)
    expect(mockFetchTodoActivities).toHaveBeenCalledTimes(1)

    act(() => mockFocusEffects.at(-1)?.())

    await waitFor(() => expect(mockFetchTodoActivities).toHaveBeenCalledTimes(2))
  })

  it("shows an empty state that links to browse", async () => {
    mockFetchActivityLists.mockResolvedValue({ todoList: [], inProgressList: [], completedList: [] })
    mockFetchTodoActivities.mockResolvedValue({ todo: [], inProgress: [], completed: [] })
    render(<TodoPage />)

    fireEvent.press(await screen.findByText("Browse activities"))

    expect(mockPush).toHaveBeenCalledWith("/browse")
  })

  it("offers a retry when loading fails", async () => {
    mockFetchTodoActivities.mockRejectedValueOnce(new Error("Network down"))
    render(<TodoPage />)

    fireEvent.press(await screen.findByText("Try again"))

    expect(await screen.findByText(pedalboard.title)).toBeTruthy()
  })

  it("sends the user to sign in when the session has expired", async () => {
    mockFetchTodoActivities.mockRejectedValueOnce(new UnauthenticatedError())
    render(<TodoPage />)

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/sign-in"))
  })

  it("lists in-progress activities under the In progress pill", async () => {
    mockFetchActivityLists.mockResolvedValue({ todoList: [boxing.id], inProgressList: [pedalboard.id], completedList: [] })
    mockFetchTodoActivities.mockResolvedValue({ todo: [boxing], inProgress: [pedalboard], completed: [] })
    render(<TodoPage />)
    await screen.findByText(boxing.title)
    expect(screen.queryByText(pedalboard.title)).toBeNull()

    fireEvent.press(screen.getByRole("button", { name: "In progress" }))

    expect(screen.getByText(pedalboard.title)).toBeTruthy()
    expect(screen.queryByText(boxing.title)).toBeNull()
  })

  it("moves an activity to In progress as soon as it is started", async () => {
    const { startActivity } = renderHook(() => useStartActivity()).result.current
    mockStartActivity.mockResolvedValue({ todoList: [boxing.id], inProgressList: [pedalboard.id] })
    render(<TodoPage />)
    await screen.findByText(pedalboard.title)

    await act(() => startActivity(pedalboard.id))
    await waitFor(() => expect(screen.queryByText(pedalboard.title)).toBeNull())

    fireEvent.press(screen.getByRole("button", { name: "In progress" }))
    expect(screen.getByText(pedalboard.title)).toBeTruthy()
  })

  it("shows an empty state when nothing is in progress", async () => {
    render(<TodoPage />)
    await screen.findByText(pedalboard.title)

    fireEvent.press(screen.getByRole("button", { name: "In progress" }))

    expect(screen.getByText(/Nothing in progress yet/)).toBeTruthy()
  })

  it("lists completed activities under the Completed pill", async () => {
    mockFetchActivityLists.mockResolvedValue({ todoList: [boxing.id], inProgressList: [], completedList: [pedalboard.id] })
    mockFetchTodoActivities.mockResolvedValue({ todo: [boxing], inProgress: [], completed: [pedalboard] })
    render(<TodoPage />)
    await screen.findByText(boxing.title)
    expect(screen.queryByText(pedalboard.title)).toBeNull()

    fireEvent.press(screen.getByRole("button", { name: "Completed" }))

    expect(screen.getByText(pedalboard.title)).toBeTruthy()
    expect(screen.queryByText(boxing.title)).toBeNull()
    expect(screen.UNSAFE_getByType(ActivityCard).props.onTodoPress).toBeUndefined()
  })

  it("moves an activity to Completed as soon as it is completed", async () => {
    mockFetchActivityLists.mockResolvedValue({ todoList: [], inProgressList: [pedalboard.id], completedList: [] })
    mockFetchTodoActivities.mockResolvedValue({ todo: [], inProgress: [pedalboard], completed: [] })
    render(<TodoPage />)
    fireEvent.press(await screen.findByRole("button", { name: "In progress" }))
    await screen.findByText(pedalboard.title)

    act(() => markActivityCompleted(pedalboard.id))
    await waitFor(() => expect(screen.queryByText(pedalboard.title)).toBeNull())

    fireEvent.press(screen.getByRole("button", { name: "Completed" }))
    expect(screen.getByText(pedalboard.title)).toBeTruthy()
  })

  it("shows an empty state when nothing is completed", async () => {
    render(<TodoPage />)
    await screen.findByText(pedalboard.title)

    fireEvent.press(screen.getByRole("button", { name: "Completed" }))

    expect(screen.getByText(/Nothing completed yet/)).toBeTruthy()
  })
})
