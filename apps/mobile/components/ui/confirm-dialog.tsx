import { Modal, Pressable, Text, View } from "react-native"

type Props = {
  visible: boolean
  title: string
  message: string
  confirmLabel: string
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmDialog({ visible, title, message, confirmLabel, onConfirm, onCancel }: Props) {
  return (
    <Modal transparent visible={visible} animationType="fade" statusBarTranslucent onRequestClose={onCancel}>
      <View className="flex-1 items-center justify-center bg-black/40 px-6">
        <View className="w-full max-w-sm rounded-3xl bg-white p-6">
          <Text className="text-xl font-semibold text-gray-900">{title}</Text>
          <Text className="mt-2 text-base leading-relaxed text-gray-600">{message}</Text>
          <View className="mt-6 flex-row gap-3">
            <Pressable
              onPress={onCancel}
              accessibilityRole="button"
              accessibilityLabel="Cancel"
              className="h-12 flex-1 items-center justify-center rounded-2xl bg-gray-100 active:bg-gray-200"
            >
              <Text className="text-base font-semibold text-gray-900">Cancel</Text>
            </Pressable>
            <Pressable
              onPress={onConfirm}
              accessibilityRole="button"
              accessibilityLabel={confirmLabel}
              className="h-12 flex-1 items-center justify-center rounded-2xl bg-red-600 active:bg-red-700"
            >
              <Text className="text-base font-semibold text-white">{confirmLabel}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  )
}
