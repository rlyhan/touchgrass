import { Text, TextInput, View } from "react-native"

import { TextField } from "@/components/ui/text-field"
import { colors } from "@/lib/theme/colors"
import type { ChallengeInput } from "@touchgrass/types"

type Props = {
  input: ChallengeInput
}

export function ChallengeInputField({ input }: Props) {
  if (input.kind === "short_text") {
    return <TextField label={input.label} maxLength={input.maxLength} />
  }

  if (input.kind === "url") {
    return (
      <TextField
        label={input.label}
        maxLength={input.maxLength}
        keyboardType="url"
        autoCapitalize="none"
        autoCorrect={false}
        placeholder="https://"
      />
    )
  }

  if (input.kind === "long_text") {
    return (
      <View className="gap-2">
        <Text className="text-sm font-medium text-gray-700">{input.label}</Text>
        <TextInput
          accessibilityLabel={input.label}
          maxLength={input.maxLength}
          multiline
          textAlignVertical="top"
          placeholderTextColor={colors.gray[400]}
          className="min-h-40 rounded-2xl border border-gray-200 bg-white px-4 py-3 text-base text-gray-900"
        />
      </View>
    )
  }

  return null
}
