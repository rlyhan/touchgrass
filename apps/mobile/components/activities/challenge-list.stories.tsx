import type { Meta, StoryObj } from "@storybook/react-native"
import { fn } from "storybook/test"

import { RECOMMENDATIONS } from "@touchgrass/mocks/recommendations"

import { ChallengeList } from "./challenge-list"

const songChallenges = RECOMMENDATIONS.find((activity) => activity.slug === "compose-a-1-minute-song")?.challenges ?? []
const cookbookChallenges =
  RECOMMENDATIONS.find((activity) => activity.slug === "develop-a-personal-cookbook")?.challenges ?? []

const meta = {
  title: "Activities/ChallengeList",
  component: ChallengeList,
  args: { challenges: songChallenges, started: false, completedKeys: [], onChallengePress: fn() },
  argTypes: {
    challenges: { control: "object" },
    started: { control: "boolean" },
    completedKeys: { control: "object" },
    completed: { control: "boolean" },
  },
} satisfies Meta<typeof ChallengeList>

export default meta

type Story = StoryObj<typeof meta>

export const Song: Story = {}

export const Started: Story = {
  args: { started: true },
}

export const TwoCompleted: Story = {
  args: { started: true, completedKeys: songChallenges.slice(0, 2).map((challenge) => challenge.key) },
}

export const Completed: Story = {
  args: { completed: true, completedKeys: songChallenges.map((challenge) => challenge.key) },
}

export const Cookbook: Story = {
  args: { challenges: cookbookChallenges },
}
