import { router, type Href } from "expo-router"
import { LogOut, SlidersHorizontal, X } from "lucide-react-native"
import { useState } from "react"
import { Modal, Pressable, Text, View } from "react-native"
import Animated, { SlideInRight } from "react-native-reanimated"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { signOut, useSession } from "@/lib/auth/client"
import { clearPatternWeightsCache } from "@/lib/patterns/cache"
import { PREFERENCES_ROUTES } from "@/lib/preferences/routes"
import { clearRecommendationStore } from "@/lib/recommendations/recommendation-store"
import { clearTodoStore } from "@/lib/to-do/to-do-store"
import { colors } from "@/lib/theme/colors"

type Props = {
  visible: boolean
  onClose: () => void
}

export function MenuDrawer({ visible, onClose }: Props) {
  const { top, bottom } = useSafeAreaInsets()
  const { data: session } = useSession()
  const name = session?.user?.name?.trim()
  const [loggingOut, setLoggingOut] = useState(false)
  const [logOutFailed, setLogOutFailed] = useState(false)

  function handleClose() {
    setLogOutFailed(false)
    onClose()
  }

  async function handleLogOut() {
    setLoggingOut(true)
    setLogOutFailed(false)
    let failed: boolean
    try {
      const { error } = await signOut()
      failed = Boolean(error)
    } catch {
      failed = true
    }
    setLoggingOut(false)
    if (failed) {
      setLogOutFailed(true)
      return
    }
    // Drop cached per-user data so the next user doesn't inherit it.
    clearPatternWeightsCache()
    clearRecommendationStore()
    clearTodoStore()
    onClose()
    router.replace("/sign-in" as Href)
  }

  function handleEditPreferences() {
    handleClose()
    router.push(PREFERENCES_ROUTES.interests as Href)
  }

  return (
    <Modal
      transparent
      visible={visible}
      animationType="fade"
      statusBarTranslucent
      onRequestClose={handleClose}
    >
      <Pressable
        onPress={handleClose}
        className="absolute inset-0 bg-black/40"
        accessibilityRole="button"
        accessibilityLabel="Close menu"
      />
      {/* Reanimated drops className on web, so styling lives on the inner View. */}
      <Animated.View
        entering={SlideInRight.duration(220)}
        style={{ marginLeft: "auto", height: "100%", width: "80%", maxWidth: 360 }}
      >
        <View
          className="flex-1 bg-white px-6"
          style={{ paddingTop: top + 16, paddingBottom: bottom + 16 }}
        >
          <View className="flex-row items-start">
            {name ? (
              <Text
                testID="menu-user-name"
                className="flex-1 pr-4 pt-2 text-2xl font-bold tracking-tight text-gray-900"
              >
                {name}
              </Text>
            ) : null}
            <Pressable
              onPress={handleClose}
              className="-mr-2 ml-auto h-11 w-11 items-center justify-center"
              accessibilityRole="button"
              accessibilityLabel="Close menu"
            >
              <X size={24} strokeWidth={2} color={colors.gray[600]} />
            </Pressable>
          </View>

          <View className="mt-6 border-t border-gray-200 pt-2">
            <Pressable
              onPress={handleEditPreferences}
              className="flex-row items-center gap-3 py-4"
              accessibilityRole="button"
              accessibilityLabel="Edit preferences"
            >
              <SlidersHorizontal size={22} strokeWidth={2} color={colors.gray[900]} />
              <Text className="text-base font-medium text-gray-900">Edit preferences</Text>
            </Pressable>
            <Pressable
              onPress={handleLogOut}
              disabled={loggingOut}
              className="flex-row items-center gap-3 py-4"
              accessibilityRole="button"
              accessibilityLabel={loggingOut ? "Logging out" : "Log out"}
              accessibilityState={{ disabled: loggingOut }}
            >
              <LogOut size={22} strokeWidth={2} color={colors.gray[900]} />
              <Text className="text-base font-medium text-gray-900">
                {loggingOut ? "Logging out…" : "Log out"}
              </Text>
            </Pressable>
            {logOutFailed ? (
              <Text accessibilityRole="alert" className="text-sm text-red-600">
                Couldn&apos;t log out. Try again.
              </Text>
            ) : null}
          </View>
        </View>
      </Animated.View>
    </Modal>
  )
}
