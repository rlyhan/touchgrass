import { Platform, Text, View } from "react-native"
import type { ToastConfig } from "react-native-toast-message"

import { colors } from "@/lib/theme/colors"

export type ToastVariant = "success" | "info" | "error"

const VARIANT_COLORS: Record<ToastVariant, { background: string; text: string }> = {
  success: { background: colors.emerald[800], text: colors.white },
  info: { background: colors.warm.bg, text: colors.warm.accent },
  error: { background: colors.gray[100], text: colors.gray[900] },
}

const toastShadow = Platform.select({
  ios: {
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
  },
  android: { elevation: 6 },
  default: { boxShadow: "0px 4px 10px rgba(0, 0, 0, 0.15)" } as object,
})

type Props = {
  message: string
  variant?: ToastVariant
}

export function Toast({ message, variant = "success" }: Props) {
  const { background, text } = VARIANT_COLORS[variant]

  return (
    <View className="w-full px-4">
      <View
        testID="toast"
        className="rounded-2xl px-4 py-3"
        style={[{ backgroundColor: background }, toastShadow]}
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
      >
        <Text className="text-sm font-semibold leading-5" style={{ color: text }}>
          {message}
        </Text>
      </View>
    </View>
  )
}

export const toastConfig: ToastConfig = {
  success: ({ text1 }) => <Toast message={text1 ?? ""} variant="success" />,
  info: ({ text1 }) => <Toast message={text1 ?? ""} variant="info" />,
  error: ({ text1 }) => <Toast message={text1 ?? ""} variant="error" />,
}
