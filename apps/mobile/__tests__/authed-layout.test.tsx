import { render, screen } from "@testing-library/react-native"
import { ActivityIndicator } from "react-native"

const mockUseSession = jest.fn()

jest.mock("@/lib/auth/client", () => ({
  useSession: () => mockUseSession(),
}))

jest.mock("expo-router", () => {
  const { Text } = require("react-native")
  return {
    Redirect: ({ href }: { href: string }) => (
      <Text testID="redirect">{String(href)}</Text>
    ),
    Stack: () => <Text testID="stack">stack</Text>,
  }
})

const mockClearPatternWeights = jest.fn()
const mockClearRecommendations = jest.fn()
const mockClearTodo = jest.fn()

jest.mock("@/lib/patterns/cache", () => ({
  clearPatternWeightsCache: () => mockClearPatternWeights(),
}))
jest.mock("@/lib/recommendations/recommendation-store", () => ({
  clearRecommendationStore: () => mockClearRecommendations(),
}))
jest.mock("@/lib/to-do/to-do-store", () => ({
  clearTodoStore: () => mockClearTodo(),
}))

jest.mock("react-native-safe-area-context", () => require("@/test-utils/mocks").safeAreaMock)

import { act } from "@testing-library/react-native"

import AuthedLayout from "@/app/(authed)/_layout"
import Toast from "react-native-toast-message"

describe("(authed) layout gate", () => {
  beforeEach(() => {
    mockUseSession.mockReset()
    mockClearPatternWeights.mockReset()
    mockClearRecommendations.mockReset()
    mockClearTodo.mockReset()
  })

  it("shows a spinner while the session is pending", () => {
    mockUseSession.mockReturnValue({ data: undefined, isPending: true })
    const tree = render(<AuthedLayout />)
    expect(tree.UNSAFE_getByType(ActivityIndicator)).toBeTruthy()
    expect(screen.queryByTestId("redirect")).toBeNull()
    expect(screen.queryByTestId("stack")).toBeNull()
  })

  it("redirects to /sign-in when there is no session", () => {
    mockUseSession.mockReturnValue({ data: null, isPending: false })
    render(<AuthedLayout />)
    expect(screen.getByTestId("redirect").props.children).toBe("/sign-in")
    expect(screen.queryByTestId("stack")).toBeNull()
  })

  it("renders the Stack when the user is signed in", () => {
    mockUseSession.mockReturnValue({
      data: { user: { id: "u1" } },
      isPending: false,
    })
    render(<AuthedLayout />)
    expect(screen.getByTestId("stack")).toBeTruthy()
    expect(screen.queryByTestId("redirect")).toBeNull()
  })

  it("shows toasts over the signed-in screens", () => {
    mockUseSession.mockReturnValue({ data: { user: { id: "u1" } }, isPending: false })
    render(<AuthedLayout />)

    act(() => Toast.show({ type: "info", text1: "Removed from your To-Do list." }))
    expect(screen.getByText("Removed from your To-Do list.")).toBeTruthy()
  })

  it("clears cached per-user data when a different user signs in", () => {
    mockUseSession.mockReturnValue({ data: { user: { id: "u1" } }, isPending: false })
    render(<AuthedLayout />).unmount()
    expect(mockClearTodo).not.toHaveBeenCalled()

    mockUseSession.mockReturnValue({ data: { user: { id: "u2" } }, isPending: false })
    render(<AuthedLayout />)
    expect(mockClearPatternWeights).toHaveBeenCalledTimes(1)
    expect(mockClearRecommendations).toHaveBeenCalledTimes(1)
    expect(mockClearTodo).toHaveBeenCalledTimes(1)
  })

  it("keeps cached data when the same user signs in again", () => {
    mockUseSession.mockReturnValue({ data: { user: { id: "u2" } }, isPending: false })
    render(<AuthedLayout />).unmount()
    render(<AuthedLayout />)
    expect(mockClearTodo).not.toHaveBeenCalled()
  })
})
