jest.mock("@/lib/to-do/api", () => ({
  fetchActivityLists: jest.fn(),
  addToTodoList: jest.fn(),
  removeFromTodoList: jest.fn(),
  startActivity: jest.fn(),
  resetActivity: jest.fn(),
}))

jest.mock("react-native-toast-message", () => ({
  __esModule: true,
  default: { show: jest.fn() },
}))

import { act, renderHook, waitFor } from "@testing-library/react-native"

import {
  addToTodoList,
  fetchActivityLists,
  removeFromTodoList,
  resetActivity as requestResetActivity,
  startActivity as requestStartActivity,
} from "@/lib/to-do/api"
import {
  clearTodoStore,
  markActivityCompleted,
  useCompletedList,
  useInProgressList,
  useResetActivity,
  useStartActivity,
  useTodoList,
  useTodoListLoaded,
  useToggleTodo,
} from "@/lib/to-do/to-do-store"
import Toast from "react-native-toast-message"

const mockFetchActivityLists = jest.mocked(fetchActivityLists)
const mockRequestStartActivity = jest.mocked(requestStartActivity)
const mockRequestResetActivity = jest.mocked(requestResetActivity)
const mockAddToTodoList = jest.mocked(addToTodoList)
const mockRemoveFromTodoList = jest.mocked(removeFromTodoList)
const mockShowToast = jest.mocked(Toast.show)

const pedalboardId = "activity-build-a-guitar-pedalboard"
const boxingId = "activity-join-a-beginner-boxing-class"
const ATTEMPT_ID = "6f1c9a52-3d7e-4b8a-9c21-0e5f4d3b2a19"

async function renderLoadedTodoList(savedIds: string[]) {
  mockFetchActivityLists.mockResolvedValueOnce({ todoList: savedIds, inProgressList: [], completedList: [] })
  const hook = renderHook(() => useTodoList())
  await waitFor(() => expect(hook.result.current).toEqual(savedIds))
  return hook
}

describe("to-do store", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    clearTodoStore()
  })

  it("loads the saved to-do list on first use", async () => {
    await renderLoadedTodoList([pedalboardId])

    expect(mockFetchActivityLists).toHaveBeenCalledTimes(1)
  })

  it("adds an activity straight away and keeps the list the server returns", async () => {
    const toggleTodo = renderHook(() => useToggleTodo()).result.current
    const { result } = await renderLoadedTodoList([pedalboardId])
    let resolveAdd: (ids: string[]) => void = () => {}
    mockAddToTodoList.mockReturnValueOnce(new Promise((resolve) => (resolveAdd = resolve)))

    act(() => {
      toggleTodo(boxingId)
    })
    await waitFor(() => expect(result.current).toEqual([pedalboardId, boxingId]))

    await act(async () => resolveAdd([pedalboardId, boxingId]))
    expect(mockAddToTodoList).toHaveBeenCalledWith(boxingId)
    await waitFor(() => expect(result.current).toEqual([pedalboardId, boxingId]))
    expect(mockShowToast).toHaveBeenCalledWith({
      type: "success",
      text1: "Added to your To-Do list.",
      visibilityTime: 3000,
    })
  })

  it("removes an activity that is already in the list", async () => {
    const toggleTodo = renderHook(() => useToggleTodo()).result.current
    const { result } = await renderLoadedTodoList([pedalboardId, boxingId])
    mockRemoveFromTodoList.mockResolvedValueOnce([boxingId])

    await act(() => toggleTodo(pedalboardId))

    expect(mockRemoveFromTodoList).toHaveBeenCalledWith(pedalboardId)
    await waitFor(() => expect(result.current).toEqual([boxingId]))
    expect(mockShowToast).toHaveBeenCalledWith({
      type: "info",
      text1: "Removed from your To-Do list.",
      visibilityTime: 3000,
    })
  })

  it("rolls the change back when the request fails", async () => {
    const toggleTodo = renderHook(() => useToggleTodo()).result.current
    const { result } = await renderLoadedTodoList([pedalboardId])
    mockAddToTodoList.mockRejectedValueOnce(new Error("Network down"))

    await act(() => toggleTodo(boxingId))

    await waitFor(() => expect(result.current).toEqual([pedalboardId]))
    expect(mockShowToast).toHaveBeenCalledWith({
      type: "error",
      text1: "There was an error adding this activity to your To-Do list. Please try again later.",
      visibilityTime: 5000,
    })
  })

  it("rolls back a failed removal and shows the removal error", async () => {
    const toggleTodo = renderHook(() => useToggleTodo()).result.current
    const { result } = await renderLoadedTodoList([pedalboardId])
    mockRemoveFromTodoList.mockRejectedValueOnce(new Error("Network down"))

    await act(() => toggleTodo(pedalboardId))

    await waitFor(() => expect(result.current).toEqual([pedalboardId]))
    expect(mockShowToast).toHaveBeenCalledWith({
      type: "error",
      text1: "There was an error removing this activity from your To-Do list. Please try again later.",
      visibilityTime: 5000,
    })
  })

  it("ignores a response that arrives after logout", async () => {
    const toggleTodo = renderHook(() => useToggleTodo()).result.current
    const { result } = await renderLoadedTodoList([pedalboardId])
    let resolveAdd: (ids: string[]) => void = () => {}
    mockAddToTodoList.mockReturnValueOnce(new Promise((resolve) => (resolveAdd = resolve)))

    act(() => {
      toggleTodo(boxingId)
    })
    act(() => clearTodoStore())
    await act(async () => resolveAdd([pedalboardId, boxingId]))

    await waitFor(() => expect(result.current).toEqual([]))
    expect(mockShowToast).not.toHaveBeenCalled()
  })
  it("moves an activity from the to-do list to in progress when it is started", async () => {
    const { startActivity } = renderHook(() => useStartActivity()).result.current
    const { result } = await renderLoadedTodoList([pedalboardId, boxingId])
    const inProgress = renderHook(() => useInProgressList())
    mockRequestStartActivity.mockResolvedValueOnce({ todoList: [boxingId], inProgressList: [pedalboardId] })

    await act(async () => startActivity(pedalboardId))

    expect(mockRequestStartActivity).toHaveBeenCalledWith(pedalboardId)
    await waitFor(() => expect(result.current).toEqual([boxingId]))
    await waitFor(() => expect(inProgress.result.current).toEqual([pedalboardId]))
  })

  it("puts a started activity back on the to-do list and shows an error when starting fails", async () => {
    const { startActivity } = renderHook(() => useStartActivity()).result.current
    const { result } = await renderLoadedTodoList([pedalboardId])
    const inProgress = renderHook(() => useInProgressList())
    mockRequestStartActivity.mockRejectedValueOnce(new Error("network error"))

    await act(async () => startActivity(pedalboardId))

    await waitFor(() => expect(result.current).toEqual([pedalboardId]))
    await waitFor(() => expect(inProgress.result.current).toEqual([]))
    expect(mockShowToast).toHaveBeenCalledWith(expect.objectContaining({ type: "error" }))
  })

  it("doesn't toggle an activity that is in progress", async () => {
    const { startActivity } = renderHook(() => useStartActivity()).result.current
    const toggleTodo = renderHook(() => useToggleTodo()).result.current
    await renderLoadedTodoList([pedalboardId])
    mockRequestStartActivity.mockResolvedValueOnce({ todoList: [], inProgressList: [pedalboardId] })
    await act(async () => startActivity(pedalboardId))

    await act(async () => toggleTodo(pedalboardId))

    expect(mockAddToTodoList).not.toHaveBeenCalled()
    expect(mockRemoveFromTodoList).not.toHaveBeenCalled()
  })

  it("moves an in-progress activity back to the to-do list when it is reset", async () => {
    const resetActivity = renderHook(() => useResetActivity()).result.current
    const { startActivity } = renderHook(() => useStartActivity()).result.current
    const { result } = await renderLoadedTodoList([pedalboardId, boxingId])
    const inProgress = renderHook(() => useInProgressList())
    mockRequestStartActivity.mockResolvedValueOnce({ todoList: [boxingId], inProgressList: [pedalboardId] })
    await act(async () => startActivity(pedalboardId))
    mockRequestResetActivity.mockResolvedValueOnce({ todoList: [boxingId, pedalboardId], inProgressList: [], reset: true })

    await act(async () => resetActivity(pedalboardId, ATTEMPT_ID))

    expect(mockRequestResetActivity).toHaveBeenCalledWith(pedalboardId, ATTEMPT_ID)
    await waitFor(() => expect(result.current).toEqual([boxingId, pedalboardId]))
    await waitFor(() => expect(inProgress.result.current).toEqual([]))
  })

  it("re-syncs the lists instead of resetting when the server did not reset the activity", async () => {
    const resetActivity = renderHook(() => useResetActivity()).result.current
    const { startActivity } = renderHook(() => useStartActivity()).result.current
    await renderLoadedTodoList([])
    const inProgress = renderHook(() => useInProgressList())
    const completed = renderHook(() => useCompletedList())
    mockRequestStartActivity.mockResolvedValueOnce({ todoList: [], inProgressList: [pedalboardId] })
    await act(async () => startActivity(pedalboardId))
    mockRequestResetActivity.mockResolvedValueOnce({ todoList: [], inProgressList: [], reset: false })
    mockFetchActivityLists.mockResolvedValueOnce({ todoList: [], inProgressList: [], completedList: [pedalboardId] })

    await act(async () => resetActivity(pedalboardId, ATTEMPT_ID))

    await waitFor(() => expect(inProgress.result.current).toEqual([]))
    await waitFor(() => expect(completed.result.current).toEqual([pedalboardId]))
    expect(mockShowToast).toHaveBeenCalledWith(expect.objectContaining({ type: "info", text1: "This activity has already been updated." }))
  })

  it("restores the activity and shows an error when a skipped reset cannot be re-synced", async () => {
    const resetActivity = renderHook(() => useResetActivity()).result.current
    const { startActivity } = renderHook(() => useStartActivity()).result.current
    const { result } = await renderLoadedTodoList([pedalboardId])
    const inProgress = renderHook(() => useInProgressList())
    mockRequestStartActivity.mockResolvedValueOnce({ todoList: [], inProgressList: [pedalboardId] })
    await act(async () => startActivity(pedalboardId))
    mockRequestResetActivity.mockResolvedValueOnce({ todoList: [pedalboardId], inProgressList: [], reset: false })
    mockFetchActivityLists.mockRejectedValueOnce(new Error("network error"))

    await act(async () => resetActivity(pedalboardId, ATTEMPT_ID))

    await waitFor(() => expect(result.current).toEqual([]))
    await waitFor(() => expect(inProgress.result.current).toEqual([pedalboardId]))
    expect(mockShowToast).toHaveBeenCalledWith(expect.objectContaining({ type: "error" }))
    expect(mockShowToast).not.toHaveBeenCalledWith(expect.objectContaining({ text1: "This activity has already been updated." }))
  })

  it("keeps the activity in progress and shows an error when resetting fails", async () => {
    const resetActivity = renderHook(() => useResetActivity()).result.current
    const { startActivity } = renderHook(() => useStartActivity()).result.current
    const { result } = await renderLoadedTodoList([pedalboardId])
    const inProgress = renderHook(() => useInProgressList())
    mockRequestStartActivity.mockResolvedValueOnce({ todoList: [], inProgressList: [pedalboardId] })
    await act(async () => startActivity(pedalboardId))
    mockRequestResetActivity.mockRejectedValueOnce(new Error("network error"))

    await act(async () => resetActivity(pedalboardId, ATTEMPT_ID))

    await waitFor(() => expect(result.current).toEqual([]))
    await waitFor(() => expect(inProgress.result.current).toEqual([pedalboardId]))
    expect(mockShowToast).toHaveBeenCalledWith(expect.objectContaining({ type: "error" }))
  })

  it("moves an in-progress activity to the front of the completed list once it is completed", async () => {
    mockFetchActivityLists.mockResolvedValueOnce({ todoList: [], inProgressList: [pedalboardId], completedList: [boxingId] })
    const completed = renderHook(() => useCompletedList())
    await waitFor(() => expect(completed.result.current).toEqual([boxingId]))
    const inProgress = renderHook(() => useInProgressList())

    act(() => markActivityCompleted(pedalboardId))

    await waitFor(() => expect(inProgress.result.current).toEqual([]))
    await waitFor(() => expect(completed.result.current).toEqual([pedalboardId, boxingId]))
  })

  it("takes a completed activity out of the completed list when it is started again", async () => {
    const { startActivity } = renderHook(() => useStartActivity()).result.current
    mockFetchActivityLists.mockResolvedValueOnce({ todoList: [], inProgressList: [], completedList: [pedalboardId] })
    const completed = renderHook(() => useCompletedList())
    await waitFor(() => expect(completed.result.current).toEqual([pedalboardId]))
    mockRequestStartActivity.mockResolvedValueOnce({ todoList: [], inProgressList: [pedalboardId] })

    await act(async () => startActivity(pedalboardId))

    await waitFor(() => expect(completed.result.current).toEqual([]))
  })

  it("keeps an activity completed when its start response arrives after it was completed", async () => {
    const { startActivity } = renderHook(() => useStartActivity()).result.current
    await renderLoadedTodoList([pedalboardId])
    const inProgress = renderHook(() => useInProgressList())
    const completed = renderHook(() => useCompletedList())
    let resolveStart: (lists: { todoList: string[]; inProgressList: string[] }) => void = () => {}
    mockRequestStartActivity.mockReturnValueOnce(new Promise((resolve) => (resolveStart = resolve)))

    let started: Promise<boolean> = Promise.resolve(false)
    act(() => {
      started = startActivity(pedalboardId)
    })
    act(() => markActivityCompleted(pedalboardId))
    await act(async () => resolveStart({ todoList: [], inProgressList: [pedalboardId] }))

    await expect(started).resolves.toBe(true)
    await waitFor(() => expect(inProgress.result.current).toEqual([]))
    await waitFor(() => expect(completed.result.current).toEqual([pedalboardId]))
  })

  it("puts a restarted activity back in the completed list when starting fails", async () => {
    const { startActivity } = renderHook(() => useStartActivity()).result.current
    mockFetchActivityLists.mockResolvedValueOnce({ todoList: [], inProgressList: [], completedList: [pedalboardId] })
    const completed = renderHook(() => useCompletedList())
    await waitFor(() => expect(completed.result.current).toEqual([pedalboardId]))
    mockRequestStartActivity.mockRejectedValueOnce(new Error("network error"))

    await act(async () => startActivity(pedalboardId))

    await waitFor(() => expect(completed.result.current).toEqual([pedalboardId]))
  })

  it("keeps other activities' completions when a failed start restores its own", async () => {
    const { startActivity } = renderHook(() => useStartActivity()).result.current
    mockFetchActivityLists.mockResolvedValueOnce({ todoList: [], inProgressList: [boxingId], completedList: [pedalboardId] })
    const completed = renderHook(() => useCompletedList())
    await waitFor(() => expect(completed.result.current).toEqual([pedalboardId]))
    let rejectStart: (error: Error) => void = () => {}
    mockRequestStartActivity.mockReturnValueOnce(new Promise((_, reject) => (rejectStart = reject)))

    let started: Promise<boolean> = Promise.resolve(true)
    act(() => {
      started = startActivity(pedalboardId)
    })
    act(() => markActivityCompleted(boxingId))
    await act(async () => rejectStart(new Error("network error")))

    await expect(started).resolves.toBe(false)
    await waitFor(() => expect(completed.result.current).toEqual([pedalboardId, boxingId]))
  })

  it("keeps an activity in progress when it is started before the first load finishes", async () => {
    const notStarted = { todoList: [pedalboardId], inProgressList: [], completedList: [] }
    const started = { todoList: [], inProgressList: [pedalboardId], completedList: [] }
    let serverStarted = false
    let resolveLoad: (lists: typeof notStarted) => void = () => {}
    mockFetchActivityLists.mockReturnValueOnce(new Promise((resolve) => (resolveLoad = resolve)))
    mockFetchActivityLists.mockImplementation(() => Promise.resolve(serverStarted ? started : notStarted))
    let resolveStart: (lists: { todoList: string[]; inProgressList: string[] }) => void = () => {}
    mockRequestStartActivity.mockReturnValueOnce(new Promise((resolve) => (resolveStart = resolve)))
    const inProgress = renderHook(() => useInProgressList())
    const { startActivity } = renderHook(() => useStartActivity()).result.current

    act(() => {
      void startActivity(pedalboardId)
    })
    await act(async () => resolveLoad(notStarted))
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
    expect(inProgress.result.current).toEqual([pedalboardId])

    serverStarted = true
    await act(async () => resolveStart({ todoList: [], inProgressList: [pedalboardId] }))
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
    expect(inProgress.result.current).toEqual([pedalboardId])
  })

  it("gives a second caller the pending start's result instead of reporting it started", async () => {
    await renderLoadedTodoList([pedalboardId])
    let rejectStart: (error: Error) => void = () => {}
    mockRequestStartActivity.mockReturnValueOnce(new Promise((_resolve, reject) => (rejectStart = reject)))
    const first = renderHook(() => useStartActivity()).result.current
    const second = renderHook(() => useStartActivity()).result.current

    let firstResult: Promise<boolean> = Promise.resolve(true)
    let secondResult: Promise<boolean> = Promise.resolve(true)
    act(() => {
      firstResult = first.startActivity(pedalboardId)
    })
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
    act(() => {
      secondResult = second.startActivity(pedalboardId)
    })
    await act(async () => rejectStart(new Error("network")))

    await expect(firstResult).resolves.toBe(false)
    await expect(secondResult).resolves.toBe(false)
    expect(mockRequestStartActivity).toHaveBeenCalledTimes(1)
  })

  it("doesn't report the lists loaded when only a local edit follows a failed load", async () => {
    mockFetchActivityLists.mockRejectedValueOnce(new Error("network"))
    const loaded = renderHook(() => useTodoListLoaded())
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
    let rejectRefetch: (error: Error) => void = () => {}
    mockFetchActivityLists.mockReturnValueOnce(new Promise((_resolve, reject) => (rejectRefetch = reject)))
    mockAddToTodoList.mockResolvedValueOnce([pedalboardId])
    const toggle = renderHook(() => useToggleTodo()).result.current

    await act(async () => toggle(pedalboardId))
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
    expect(loaded.result.current).toBe(false)

    await act(async () => rejectRefetch(new Error("network")))
    expect(loaded.result.current).toBe(false)
  })
})
