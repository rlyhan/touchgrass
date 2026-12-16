import { Redirect, Stack, type Href } from "expo-router"
import { ActivityIndicator, View } from "react-native"
import ToastMessage from "react-native-toast-message"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { toastConfig } from "@/components/ui/toast"
import { useSession } from "@/lib/auth/client"
import { colors } from "@/lib/theme/colors"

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

  return (
    <>
      <Stack screenOptions={{ headerShown: false }} />
      <ToastMessage config={toastConfig} topOffset={top + 8} />
    </>
  )
}
