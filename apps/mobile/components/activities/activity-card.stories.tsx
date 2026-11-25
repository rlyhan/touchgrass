import type { Meta, StoryObj } from "@storybook/react-native"
import { fn } from "storybook/test"

import { ActivityCard } from "./activity-card"

const meta = {
  title: "Activities/ActivityCard",
  component: ActivityCard,
  args: {
    title: "Beginner sourdough at a neighborhood class",
    imageUrl:
      "https://images.unsplash.com/photo-1509440159596-0249088772ff?w=800&q=80",
    type: "Constructive",
    field: "Cooking",
    estimatedTime: "2 hrs",
  },
  argTypes: {
    title: { control: "text" },
    imageUrl: { control: "text" },
    type: { control: "text" },
    field: { control: "text" },
    estimatedTime: { control: "text" },
    matchLabel: { control: "object" },
  },
} satisfies Meta<typeof ActivityCard>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const Outdoorsy: Story = {
  args: {
    title: "Sunset hike on a nearby trail",
    imageUrl:
      "https://images.unsplash.com/photo-1551632811-561732d1e306?w=800&q=80",
    type: "Outdoorsy",
    field: "Hiking",
    estimatedTime: "3 hrs",
  },
}

export const Creative: Story = {
  args: {
    title: "Try a 30-minute watercolor warmup",
    imageUrl:
      "https://images.unsplash.com/photo-1513475382585-d06e58bcb0e0?w=800&q=80",
    type: "Artistic",
    field: "Art",
    estimatedTime: "30 min",
  },
}

export const InYourRecommendations: Story = {
  args: {
    matchLabel: { kind: "recommended", sharedActivityTypesByMotivation: {} },
  },
}

export const PersonalityMatch: Story = {
  args: {
    matchLabel: { kind: "personality", patternId: "4-LH", sharedActivityTypesByMotivation: {} },
  },
}

export const NoTime: Story = {
  args: {
    estimatedTime: undefined,
  },
}

export const NotInTodoList: Story = {
  args: {
    onTodoPress: fn(),
  },
}

export const InTodoList: Story = {
  args: {
    inTodoList: true,
    onTodoPress: fn(),
    matchLabel: { kind: "recommended", sharedActivityTypesByMotivation: {} },
  },
}
