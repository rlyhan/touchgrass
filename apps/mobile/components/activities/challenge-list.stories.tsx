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
  args: { challenges: songChallenges, onChallengePress: fn() },
  argTypes: {
    challenges: { control: "object" },
  },
} satisfies Meta<typeof ChallengeList>

export default meta

type Story = StoryObj<typeof meta>

export const Song: Story = {}

export const Cookbook: Story = {
  args: { challenges: cookbookChallenges },
}
