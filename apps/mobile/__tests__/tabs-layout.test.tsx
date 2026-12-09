import { fireEvent, render, screen } from "@testing-library/react-native"
import type { ReactNode } from "react"

jest.mock("expo-haptics", () => ({ selectionAsync: jest.fn() }))

jest.mock("lucide-react-native", () => require("@/test-utils/mocks").lucideMock)

jest.mock("react-native-safe-area-context", () => require("@/test-utils/mocks").safeAreaMock)

jest.mock("@/components/navigation/menu-drawer", () => {
  const { Pressable, Text } = require("react-native")
  return {
    MenuDrawer: ({ visible, onClose }: { visible: boolean; onClose: () => void }) =>
      visible ? (
        <Pressable testID="menu-drawer" onPress={onClose}>
          <Text>drawer</Text>
        </Pressable>
      ) : null,
  }
})

const mockNavigate = jest.fn()
const mockTabState = {
  index: 0,
  routes: [{ name: "recommendations/index" }, { name: "browse/index" }, { name: "to-do/index" }, { name: "completed/index" }],
}

jest.mock("expo-router", () => {
  const { View } = require("react-native")
  function Tabs({ tabBar }: { tabBar: (props: object) => ReactNode }) {
    return <View>{tabBar({ state: mockTabState, navigation: { navigate: mockNavigate } })}</View>
  }
  Tabs.Screen = () => null
  return { Tabs }
})

import TabsLayout from "@/app/(authed)/(tabs)/_layout"

describe("(tabs) layout", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockTabState.index = 0
  })

  it("highlights Home while recommendations is focused", () => {
    render(<TabsLayout />)

    expect(screen.getByRole("tab", { name: "Home" })).toBeSelected()
    expect(screen.getByRole("tab", { name: "Browse" })).not.toBeSelected()
  })

  it("highlights Browse while browse is focused", () => {
    mockTabState.index = 1
    render(<TabsLayout />)

    expect(screen.getByRole("tab", { name: "Browse" })).toBeSelected()
  })

  it("highlights To-Do while the to-do screen is focused", () => {
    mockTabState.index = 2
    render(<TabsLayout />)

    expect(screen.getByRole("tab", { name: "To-Do" })).toBeSelected()
    expect(screen.getByRole("tab", { name: "Home" })).not.toBeSelected()
  })

  it("navigates to the to-do screen from Home", () => {
    render(<TabsLayout />)

    fireEvent.press(screen.getByRole("tab", { name: "To-Do" }))

    expect(mockNavigate).toHaveBeenCalledWith("to-do/index")
  })

  it("highlights Completed while the completed screen is focused", () => {
    mockTabState.index = 3
    render(<TabsLayout />)

    expect(screen.getByRole("tab", { name: "Completed" })).toBeSelected()
  })

  it("navigates to the completed screen from Home", () => {
    render(<TabsLayout />)

    fireEvent.press(screen.getByRole("tab", { name: "Completed" }))

    expect(mockNavigate).toHaveBeenCalledWith("completed/index")
  })

  it("navigates to browse from Home", () => {
    render(<TabsLayout />)

    fireEvent.press(screen.getByRole("tab", { name: "Browse" }))

    expect(mockNavigate).toHaveBeenCalledWith("browse/index")
  })

  it("navigates to recommendations from Browse", () => {
    mockTabState.index = 1
    render(<TabsLayout />)

    fireEvent.press(screen.getByRole("tab", { name: "Home" }))

    expect(mockNavigate).toHaveBeenCalledWith("recommendations/index")
  })

  it("opens the menu drawer from the Menu button and closes it again", () => {
    render(<TabsLayout />)
    expect(screen.queryByTestId("menu-drawer")).toBeNull()

    fireEvent.press(screen.getByRole("button", { name: "Open menu" }))
    expect(screen.getByTestId("menu-drawer")).toBeTruthy()
    expect(mockNavigate).not.toHaveBeenCalled()

    fireEvent.press(screen.getByTestId("menu-drawer"))
    expect(screen.queryByTestId("menu-drawer")).toBeNull()
  })
})
