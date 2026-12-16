import { fireEvent, render, screen } from "@testing-library/react-native"

// ── native deps ───────────────────────────────────────────────────────────────
// We mock expo-image so we can drive its onError handler from the test.
jest.mock("expo-image", () => {
  const { Pressable } = require("react-native")
  return {
    Image: ({ onError }: { onError?: () => void }) => (
      <Pressable testID="card-image" onPress={() => onError?.()} />
    ),
  }
})

jest.mock("expo-linear-gradient", () => {
  const { View } = require("react-native")
  return {
    LinearGradient: (p: object) => <View {...p} />,
  }
})

jest.mock("lucide-react-native", () => require("@/test-utils/mocks").lucideMock)

// Mock the icons module so we can verify the right lookups happen and so we
// don't have to render real lucide SVGs.
jest.mock("@/lib/icons", () => {
  const { View } = require("react-native")
  const TypeIcon = (p: object) => <View testID="type-icon" {...p} />
  const FieldIcon = (p: object) => <View testID="field-icon" {...p} />
  return {
    TimeIcon: (p: object) => <View testID="time-icon" {...p} />,
    getActivityTypeIcon: jest.fn(() => TypeIcon),
    getFieldIcon: jest.fn(() => FieldIcon),
  }
})

import * as Icons from "@/lib/icons"
import { ActivityCard } from "@/components/activities/activity-card"
import { RECOMMENDATIONS } from "@touchgrass/mocks/recommendations"
import type { MatchLabel } from "@touchgrass/types"

const mockGetActivityTypeIcon = jest.mocked(Icons.getActivityTypeIcon)
const mockGetFieldIcon = jest.mocked(Icons.getFieldIcon)

const ACTIVITY = RECOMMENDATIONS[0]
const BASE_PROPS = {
  title: ACTIVITY.title,
  imageUrl: ACTIVITY.imageUrl,
  type: ACTIVITY.type,
  field: ACTIVITY.field,
  estimatedTime: ACTIVITY.estimated_time,
}

describe("ActivityCard", () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it("renders the title and the type and field labels", () => {
    render(<ActivityCard {...BASE_PROPS} />)
    expect(screen.getByText(BASE_PROPS.title)).toBeTruthy()
    expect(screen.getByText(BASE_PROPS.type)).toBeTruthy()
    expect(screen.getByText(BASE_PROPS.field)).toBeTruthy()
  })

  it("renders the estimated-time row when provided", () => {
    render(<ActivityCard {...BASE_PROPS} />)
    expect(screen.getByText(BASE_PROPS.estimatedTime!)).toBeTruthy()
    expect(screen.getByTestId("time-icon")).toBeTruthy()
  })

  it("omits the estimated-time row when not provided", () => {
    render(<ActivityCard {...BASE_PROPS} estimatedTime={undefined} />)
    expect(screen.queryByText(BASE_PROPS.estimatedTime!)).toBeNull()
    expect(screen.queryByTestId("time-icon")).toBeNull()
  })

  it("looks up icons via the activity type and field", () => {
    render(<ActivityCard {...BASE_PROPS} />)
    expect(mockGetActivityTypeIcon).toHaveBeenCalledWith(BASE_PROPS.type)
    expect(mockGetFieldIcon).toHaveBeenCalledWith(BASE_PROPS.field)
    expect(screen.getByTestId("type-icon")).toBeTruthy()
    expect(screen.getByTestId("field-icon")).toBeTruthy()
  })

  it("shows no match label without one", () => {
    render(<ActivityCard {...BASE_PROPS} />)
    expect(screen.queryByText("Personality match")).toBeNull()
    expect(screen.queryByText("In your recommendations")).toBeNull()
  })

  const labelsWithText: [MatchLabel, string][] = [
    [{ kind: "recommended", sharedActivityTypesByMotivation: { challenge_push_myself: ["Competitive"] } }, "In your recommendations"],
    [{ kind: "personality", patternId: "4-LH", sharedActivityTypesByMotivation: {} }, "Personality match"],
  ]

  it.each(labelsWithText)("shows the %o label as %s", (matchLabel, labelText) => {
    render(<ActivityCard {...BASE_PROPS} matchLabel={matchLabel} />)
    expect(screen.getByText(labelText)).toBeTruthy()
  })

  it("swaps the image for a fallback view when the image errors", () => {
    render(<ActivityCard {...BASE_PROPS} />)
    expect(screen.getByTestId("card-image")).toBeTruthy()

    fireEvent.press(screen.getByTestId("card-image"))

    expect(screen.queryByTestId("card-image")).toBeNull()
  })
})

describe("ActivityCard to-do button", () => {
  it("shows no to-do button without an onTodoPress handler", () => {
    render(<ActivityCard {...BASE_PROPS} />)

    expect(screen.queryByRole("button", { name: /to-do list/ })).toBeNull()
  })

  it("offers to add the activity when it is not in the to-do list", () => {
    render(<ActivityCard {...BASE_PROPS} onTodoPress={jest.fn()} />)

    expect(screen.getByLabelText(`Add ${ACTIVITY.title} to to-do list`)).toBeTruthy()
    expect(screen.getByTestId("clipboard-icon")).toBeTruthy()
    expect(screen.getByTestId("plus-icon")).toBeTruthy()
  })

  it("shows a tick and offers removal when the activity is in the to-do list", () => {
    render(<ActivityCard {...BASE_PROPS} inTodoList onTodoPress={jest.fn()} />)

    expect(screen.getByLabelText(`Remove ${ACTIVITY.title} from to-do list`)).toBeTruthy()
    expect(screen.getByTestId("clipboard-icon")).toBeTruthy()
    expect(screen.getByTestId("check-icon")).toBeTruthy()
  })

  it("calls onTodoPress when the button is pressed", () => {
    const onTodoPress = jest.fn()
    render(<ActivityCard {...BASE_PROPS} onTodoPress={onTodoPress} />)

    fireEvent.press(screen.getByLabelText(`Add ${ACTIVITY.title} to to-do list`))

    expect(onTodoPress).toHaveBeenCalledTimes(1)
  })

  it("shows an In progress pill instead of the button when the activity is in progress", () => {
    render(<ActivityCard {...BASE_PROPS} inTodoList={false} inProgress onTodoPress={jest.fn()} />)

    expect(screen.getByText("In progress")).toBeTruthy()
    expect(screen.queryByRole("button", { name: /to-do list/ })).toBeNull()
  })
})
