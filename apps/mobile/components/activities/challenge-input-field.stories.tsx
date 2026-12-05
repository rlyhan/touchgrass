import type { Meta, StoryObj } from "@storybook/react-native"

import { ChallengeInputField } from "./challenge-input-field"

const meta = {
  title: "Activities/ChallengeInputField",
  component: ChallengeInputField,
  args: {
    input: { key: "cookbook-title", label: "What is your cookbook called?", kind: "short_text", required: true },
  },
  argTypes: {
    input: { control: "object" },
  },
} satisfies Meta<typeof ChallengeInputField>

export default meta

type Story = StoryObj<typeof meta>

export const ShortText: Story = {}

export const LongText: Story = {
  args: { input: { key: "changes", label: "What would you change?", kind: "long_text", required: true } },
}

export const Url: Story = {
  args: { input: { key: "soundcloud-url", label: "SoundCloud link", kind: "url", required: true } },
}
