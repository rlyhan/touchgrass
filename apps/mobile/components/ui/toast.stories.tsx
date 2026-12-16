import type { Meta, StoryObj } from "@storybook/react-native"

import { Toast } from "./toast"

const meta = {
  title: "UI/Toast",
  component: Toast,
  args: {
    message: "Added to your To-Do list.",
    variant: "success",
  },
  argTypes: {
    message: { control: "text" },
    variant: { control: "select", options: ["success", "info", "error"] },
  },
} satisfies Meta<typeof Toast>

export default meta

type Story = StoryObj<typeof meta>

export const Added: Story = {}

export const Removed: Story = {
  args: { message: "Removed from your To-Do list.", variant: "info" },
}

export const Failed: Story = {
  args: {
    message: "There was an error adding this activity to your To-Do list. Please try again later.",
    variant: "error",
  },
}
