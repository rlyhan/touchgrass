jest.mock("@/lib/to-do/api", () => ({
  fetchTodoList: jest.fn(),
  addToTodoList: jest.fn(),
  removeFromTodoList: jest.fn(),
}))

import { act, renderHook, waitFor } from "@testing-library/react-native"

import { addToTodoList, fetchTodoList, removeFromTodoList } from "@/lib/to-do/api"
import { clearTodoStore, toggleTodoListItem, useTodoList } from "@/lib/to-do/to-do-store"

const mockFetchTodoList = jest.mocked(fetchTodoList)
const mockAddToTodoList = jest.mocked(addToTodoList)
const mockRemoveFromTodoList = jest.mocked(removeFromTodoList)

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
  })

  it("removes an activity that is already in the list", async () => {
    const { result } = await renderLoadedTodoList([pedalboardId, boxingId])
    mockRemoveFromTodoList.mockResolvedValueOnce([boxingId])

    await act(() => toggleTodoListItem(pedalboardId))

    expect(mockRemoveFromTodoList).toHaveBeenCalledWith(pedalboardId)
    expect(result.current).toEqual([boxingId])
  })

  it("rolls the change back when the request fails", async () => {
    const { result } = await renderLoadedTodoList([pedalboardId])
    mockAddToTodoList.mockRejectedValueOnce(new Error("Network down"))

    await act(() => toggleTodoListItem(boxingId))

    expect(result.current).toEqual([pedalboardId])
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
  })
})
