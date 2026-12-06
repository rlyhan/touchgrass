import type { Meta, StoryObj } from "@storybook/react-native"
import { useState } from "react"
import { fn } from "storybook/test"

import { ChallengeInputField } from "./challenge-input-field"

function ControlledChallengeInputField({ value, onChange, ...args }: React.ComponentProps<typeof ChallengeInputField>) {
  const [internal, setInternal] = useState(value)
  return (
    <ChallengeInputField
      {...args}
      value={internal}
      onChange={(next) => {
        setInternal(next)
        onChange(next)
      }}
    />
  )
}

const meta = {
  title: "Activities/ChallengeInputField",
  component: ChallengeInputField,
  render: (args) => <ControlledChallengeInputField {...args} />,
  args: {
    input: { key: "cookbook-title", label: "What is your cookbook called?", kind: "short_text", required: true },
    value: undefined,
    onChange: fn(),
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

export const Confirm: Story = {
  args: { input: { key: "recorded", label: "I've recorded my song with lyrics", kind: "confirm", required: true } },
}

export const OptionalFile: Story = {
  args: {
    input: { key: "dish-photo", label: "Photo of your cooked dish", kind: "file", required: false, accept: ["image"] },
  },
}
