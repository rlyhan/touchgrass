import { fireEvent, render, screen } from "@testing-library/react-native"

jest.mock("expo-haptics", () => ({ selectionAsync: jest.fn() }))

jest.mock("lucide-react-native", () => require("@/test-utils/mocks").lucideMock)

jest.mock("react-native-safe-area-context", () => require("@/test-utils/mocks").safeAreaMock)

import * as Haptics from "expo-haptics"

import { BottomNav } from "@/components/navigation/bottom-nav"
import { safeAreaInsets } from "@/test-utils/mocks"

const mockSelectionAsync = jest.mocked(Haptics.selectionAsync)

describe("BottomNav", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    safeAreaInsets.bottom = 0
  })

  it("renders the To-Do and Completed tabs between Home and Browse", () => {
    render(<BottomNav activeTab="home" onTabPress={jest.fn()} onMenuPress={jest.fn()} />)

    const tabNames = screen.getAllByRole("tab").map((tab) => tab.props.accessibilityLabel)
    expect(tabNames).toEqual(["Home", "To-Do", "Completed", "Browse"])
    expect(screen.getByTestId("clipboard-icon")).toBeTruthy()
    expect(screen.getByTestId("trophy-icon")).toBeTruthy()
  })

  it("renders a labelled tab for Home and Browse", () => {
    render(<BottomNav activeTab="home" onTabPress={jest.fn()} onMenuPress={jest.fn()} />)

    expect(screen.getByRole("tab", { name: "Home" })).toBeTruthy()
    expect(screen.getByRole("tab", { name: "Browse" })).toBeTruthy()
    expect(screen.getByTestId("home-icon")).toBeTruthy()
    expect(screen.getByTestId("search-icon")).toBeTruthy()
  })

  it("marks only the active tab as selected", () => {
    render(<BottomNav activeTab="browse" onTabPress={jest.fn()} onMenuPress={jest.fn()} />)

    expect(screen.getByRole("tab", { name: "Browse" })).toBeSelected()
    expect(screen.getByRole("tab", { name: "Home" })).not.toBeSelected()
  })

  it("reports the pressed tab and gives haptic feedback", () => {
    const onTabPress = jest.fn()
    render(<BottomNav activeTab="home" onTabPress={onTabPress} onMenuPress={jest.fn()} />)

    fireEvent.press(screen.getByRole("tab", { name: "Browse" }))

    expect(onTabPress).toHaveBeenCalledWith("browse")
    expect(mockSelectionAsync).toHaveBeenCalledTimes(1)
  })

  it("ignores presses on the tab that is already active", () => {
    const onTabPress = jest.fn()
    render(<BottomNav activeTab="home" onTabPress={onTabPress} onMenuPress={jest.fn()} />)

    fireEvent.press(screen.getByRole("tab", { name: "Home" }))

    expect(onTabPress).not.toHaveBeenCalled()
    expect(mockSelectionAsync).not.toHaveBeenCalled()
  })

  it("opens the menu with haptic feedback", () => {
    const onMenuPress = jest.fn()
    render(<BottomNav activeTab="home" onTabPress={jest.fn()} onMenuPress={onMenuPress} />)

    fireEvent.press(screen.getByRole("button", { name: "Open menu" }))

    expect(onMenuPress).toHaveBeenCalledTimes(1)
    expect(mockSelectionAsync).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId("menu-icon")).toBeTruthy()
  })

  it("pads the bar above the home indicator", () => {
    safeAreaInsets.bottom = 34
    render(<BottomNav activeTab="home" onTabPress={jest.fn()} onMenuPress={jest.fn()} />)

    expect(screen.getByTestId("bottom-nav")).toHaveStyle({ paddingBottom: 34 })
  })

  it("keeps a minimum bottom padding on devices without an inset", () => {
    render(<BottomNav activeTab="home" onTabPress={jest.fn()} onMenuPress={jest.fn()} />)

    expect(screen.getByTestId("bottom-nav")).toHaveStyle({ paddingBottom: 8 })
  })
})
