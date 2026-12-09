import type { Meta, StoryObj } from "@storybook/react-native"
import { fn } from "storybook/test"

import { ConfirmDialog } from "./confirm-dialog"

const meta = {
  title: "UI/ConfirmDialog",
  component: ConfirmDialog,
  args: {
    visible: true,
    title: "End challenges?",
    message: "This resets all your progress and puts the activity back on your To-do list.",
    confirmLabel: "End challenges",
    onConfirm: fn(),
    onCancel: fn(),
  },
  argTypes: {
    visible: { control: "boolean" },
    title: { control: "text" },
    message: { control: "text" },
    confirmLabel: { control: "text" },
  },
} satisfies Meta<typeof ConfirmDialog>

export default meta

type Story = StoryObj<typeof meta>

export const EndChallenges: Story = {}
