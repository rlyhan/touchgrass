import { Check, ImagePlus } from "lucide-react-native"
import { Pressable, Text, TextInput, View } from "react-native"

import { TextField } from "@/components/ui/text-field"
import { colors } from "@/lib/theme/colors"
import type { ChallengeInput } from "@touchgrass/types"

type Props = {
  input: ChallengeInput
  value: string | boolean | undefined
  onChange: (value: string | boolean) => void
}

export function ChallengeInputField({ input, value, onChange }: Props) {
  const text = typeof value === "string" ? value : ""

  if (input.kind === "short_text") {
    return <TextField label={input.label} maxLength={input.maxLength} value={text} onChangeText={onChange} />
  }

  if (input.kind === "url") {
    return (
      <TextField
        label={input.label}
        maxLength={input.maxLength}
        value={text}
        onChangeText={onChange}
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
          value={text}
          onChangeText={onChange}
          multiline
          textAlignVertical="top"
          placeholderTextColor={colors.gray[400]}
          className="min-h-40 rounded-2xl border border-gray-200 bg-white px-4 py-3 text-base text-gray-900"
        />
      </View>
    )
  }

  if (input.kind === "confirm") {
    const checked = value === true
    return (
      <Pressable
        onPress={() => onChange(!checked)}
        accessibilityRole="checkbox"
        accessibilityLabel={input.label}
        accessibilityState={{ checked }}
        className="flex-row items-center rounded-2xl border border-gray-200 bg-white px-4 py-4"
      >
        <View
          className={`mr-3 h-6 w-6 items-center justify-center rounded-md border-2 ${checked ? "border-emerald-500 bg-emerald-500" : "border-gray-300 bg-white"}`}
        >
          {checked ? <Check size={16} color={colors.white} /> : null}
        </View>
        <Text className="flex-1 text-base text-gray-900">{input.label}</Text>
      </Pressable>
    )
  }

  return (
    <View className="gap-2">
      <Text className="text-sm font-medium text-gray-700">
        {input.label}
        {input.required ? "" : " (optional)"}
      </Text>
      <View className="items-center rounded-2xl border border-dashed border-gray-300 bg-gray-50 px-4 py-6">
        <ImagePlus size={24} color={colors.gray[400]} />
        <Text className="mt-2 text-sm text-gray-500">Photo uploads are coming soon</Text>
      </View>
    </View>
  )
}
