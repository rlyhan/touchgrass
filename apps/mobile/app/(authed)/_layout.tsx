import { Redirect, Stack, type Href } from "expo-router"
import { ActivityIndicator, View } from "react-native"
import ToastMessage from "react-native-toast-message"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { toastConfig } from "@/components/ui/toast"
import { useSession } from "@/lib/auth/client"
import { clearPatternWeightsCache } from "@/lib/patterns/cache"
import { clearRecommendationStore } from "@/lib/recommendations/recommendation-store"
import { colors } from "@/lib/theme/colors"
import { clearTodoStore } from "@/lib/to-do/to-do-store"

let lastUserId: string | undefined

function clearCachesIfUserChanged(userId: string): void {
  if (lastUserId !== undefined && lastUserId !== userId) {
    clearPatternWeightsCache()
    clearRecommendationStore()
    clearTodoStore()
  }
  lastUserId = userId
}

export default function AuthedLayout() {
  const { data: session, isPending } = useSession()
  const { top } = useSafeAreaInsets()

  if (isPending) {
    return (
      <View className="flex-1 items-center justify-center bg-white">
        <ActivityIndicator color={colors.emerald[500]} />
      </View>
    )
  }

  if (!session?.user) {
    return <Redirect href={"/sign-in" as Href} />
  }

  // Runs during render, not in an effect, so screens never read the previous user's cache.
  clearCachesIfUserChanged(session.user.id)

  return (
    <>
      <Stack screenOptions={{ headerShown: false }} />
      <ToastMessage config={toastConfig} topOffset={top + 8} />
    </>
  )
}
