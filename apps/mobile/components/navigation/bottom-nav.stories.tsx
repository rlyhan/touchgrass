import { useState } from "react"
import type { Meta, StoryObj } from "@storybook/react-native"
import { fn } from "storybook/test"

import { BottomNav, type BottomNavTab } from "./bottom-nav"

const meta = {
  title: "Navigation/BottomNav",
  component: BottomNav,
  args: {
    activeTab: "home",
    onTabPress: fn(),
    onMenuPress: fn(),
  },
  argTypes: {
    activeTab: { control: "radio", options: ["home", "todo", "completed", "browse"] },
  },
} satisfies Meta<typeof BottomNav>

export default meta

type Story = StoryObj<typeof meta>

export const HomeActive: Story = {}

export const TodoActive: Story = {
  args: { activeTab: "todo" },
}

export const CompletedActive: Story = {
  args: { activeTab: "completed" },
}

export const BrowseActive: Story = {
  args: { activeTab: "browse" },
}

function InteractiveBottomNav() {
  const [tab, setTab] = useState<BottomNavTab>("home")
  return <BottomNav activeTab={tab} onTabPress={setTab} onMenuPress={fn()} />
}

export const Interactive: Story = {
  render: () => <InteractiveBottomNav />,
}
