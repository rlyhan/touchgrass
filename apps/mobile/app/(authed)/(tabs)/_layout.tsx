import type { BottomTabBarProps } from "@react-navigation/bottom-tabs"
import { Tabs } from "expo-router"
import { useState } from "react"

import { BottomNav, type BottomNavTab } from "@/components/navigation/bottom-nav"
import { MenuDrawer } from "@/components/navigation/menu-drawer"

const TAB_ROUTES: Record<BottomNavTab, string> = {
  home: "recommendations/index",
  todo: "to-do/index",
  completed: "completed/index",
  browse: "browse/index",
}

function TabBar({ state, navigation }: BottomTabBarProps) {
  const focusedRoute = state.routes[state.index].name
  const activeTab =
    (Object.keys(TAB_ROUTES) as BottomNavTab[]).find((tab) => TAB_ROUTES[tab] === focusedRoute) ?? "home"
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <>
      <BottomNav
        activeTab={activeTab}
        onTabPress={(tab) => navigation.navigate(TAB_ROUTES[tab])}
        onMenuPress={() => setMenuOpen(true)}
      />
      <MenuDrawer visible={menuOpen} onClose={() => setMenuOpen(false)} />
    </>
  )
}

export default function TabsLayout() {
  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name={TAB_ROUTES.home} />
      <Tabs.Screen name={TAB_ROUTES.todo} />
      <Tabs.Screen name={TAB_ROUTES.completed} />
      <Tabs.Screen name={TAB_ROUTES.browse} />
    </Tabs>
  )
}
