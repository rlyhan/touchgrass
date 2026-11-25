jest.mock("@/lib/to-do/api", () => ({
  fetchTodoList: jest.fn(),
  addToTodoList: jest.fn(),
  removeFromTodoList: jest.fn(),
}))

jest.mock("react-native-toast-message", () => ({
  __esModule: true,
  default: { show: jest.fn() },
}))

import { act, renderHook, waitFor } from "@testing-library/react-native"

import { addToTodoList, fetchTodoList, removeFromTodoList } from "@/lib/to-do/api"
import { clearTodoStore, toggleTodoListItem, useTodoList } from "@/lib/to-do/to-do-store"
import Toast from "react-native-toast-message"

const mockFetchTodoList = jest.mocked(fetchTodoList)
const mockAddToTodoList = jest.mocked(addToTodoList)
const mockRemoveFromTodoList = jest.mocked(removeFromTodoList)
const mockShowToast = jest.mocked(Toast.show)

const pedalboardId = "activity-build-a-guitar-pedalboard"
const boxingId = "activity-join-a-beginner-boxing-class"

async function renderLoadedTodoList(savedIds: string[]) {
  mockFetchTodoList.mockResolvedValueOnce(savedIds)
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

    expect(mockFetchTodoList).toHaveBeenCalledTimes(1)
  })

  it("adds an activity straight away and keeps the list the server returns", async () => {
    const { result } = await renderLoadedTodoList([pedalboardId])
    let resolveAdd: (ids: string[]) => void = () => {}
    mockAddToTodoList.mockReturnValueOnce(new Promise((resolve) => (resolveAdd = resolve)))

    act(() => {
      toggleTodoListItem(boxingId)
    })
    expect(result.current).toEqual([pedalboardId, boxingId])

    await act(async () => resolveAdd([pedalboardId, boxingId]))
    expect(mockAddToTodoList).toHaveBeenCalledWith(boxingId)
    expect(result.current).toEqual([pedalboardId, boxingId])
    expect(mockShowToast).toHaveBeenCalledWith({
      type: "success",
      text1: "Added to your To-Do list.",
      visibilityTime: 3000,
    })
  })

  it("removes an activity that is already in the list", async () => {
    const { result } = await renderLoadedTodoList([pedalboardId, boxingId])
    mockRemoveFromTodoList.mockResolvedValueOnce([boxingId])

    await act(() => toggleTodoListItem(pedalboardId))

    expect(mockRemoveFromTodoList).toHaveBeenCalledWith(pedalboardId)
    expect(result.current).toEqual([boxingId])
    expect(mockShowToast).toHaveBeenCalledWith({
      type: "info",
      text1: "Removed from your To-Do list.",
      visibilityTime: 3000,
    })
  })

  it("rolls the change back when the request fails", async () => {
    const { result } = await renderLoadedTodoList([pedalboardId])
    mockAddToTodoList.mockRejectedValueOnce(new Error("Network down"))

    await act(() => toggleTodoListItem(boxingId))

    expect(result.current).toEqual([pedalboardId])
    expect(mockShowToast).toHaveBeenCalledWith({
      type: "error",
      text1: "There was an error adding this activity to your To-Do list. Please try again later.",
      visibilityTime: 5000,
    })
  })

  it("rolls back a failed removal and shows the removal error", async () => {
    const { result } = await renderLoadedTodoList([pedalboardId])
    mockRemoveFromTodoList.mockRejectedValueOnce(new Error("Network down"))

    await act(() => toggleTodoListItem(pedalboardId))

    expect(result.current).toEqual([pedalboardId])
    expect(mockShowToast).toHaveBeenCalledWith({
      type: "error",
      text1: "There was an error removing this activity from your To-Do list. Please try again later.",
      visibilityTime: 5000,
    })
  })

  it("ignores a response that arrives after logout", async () => {
    const { result } = await renderLoadedTodoList([pedalboardId])
    let resolveAdd: (ids: string[]) => void = () => {}
    mockAddToTodoList.mockReturnValueOnce(new Promise((resolve) => (resolveAdd = resolve)))

    act(() => {
      toggleTodoListItem(boxingId)
    })
    act(() => clearTodoStore())
    await act(async () => resolveAdd([pedalboardId, boxingId]))

    expect(result.current).toEqual([])
    expect(mockShowToast).not.toHaveBeenCalled()
  })
})
