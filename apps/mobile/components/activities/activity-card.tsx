import { Image } from "expo-image"
import * as Haptics from "expo-haptics"
import { LinearGradient } from "expo-linear-gradient"
import { Check, Clipboard, Plus } from "lucide-react-native"
import { useState } from "react"
import { Platform, Pressable, Text, View } from "react-native"

import {
  TimeIcon,
  getActivityTypeIcon,
  getFieldIcon,
} from "@/lib/icons"
import { colors } from "@/lib/theme/colors"
import type { MatchLabel } from "@touchgrass/types"

// iOS clips shadows on a View with `overflow: hidden`, so the shadow needs to
// live on an outer wrapper while the clipped/rounded content sits inside.
const cardShadow = Platform.select({
  ios: {
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
  },
  android: { elevation: 3 },
  default: { boxShadow: "0px 4px 8px rgba(0, 0, 0, 0.12)" } as object,
})

function matchLabelText(matchLabel: MatchLabel): string {
  return matchLabel.kind === "recommended" ? "In your recommendations" : "Personality match"
}

interface ActivityCardProps {
  title: string
  imageUrl: string
  type: string
  field: string
  estimatedTime?: string
  size?: "default" | "large"
  matchLabel?: MatchLabel
  inTodoList?: boolean
  inProgress?: boolean
  onTodoPress?: () => void
}

export function ActivityCard({
  title,
  imageUrl,
  type,
  field,
  estimatedTime,
  size = "default",
  matchLabel,
  inTodoList = false,
  inProgress = false,
  onTodoPress,
}: ActivityCardProps) {
  const TypeIcon = getActivityTypeIcon(type)
  const FieldIcon = getFieldIcon(field)
  const [imageError, setImageError] = useState(false)
  const isLarge = size === "large"

  function handleTodoPress() {
    Haptics.selectionAsync()
    onTodoPress?.()
  }

  return (
    <View className="rounded-2xl bg-white" style={cardShadow}>
      <View className="overflow-hidden rounded-2xl bg-white">
        <View
          className="relative w-full bg-gray-100"
          style={isLarge ? { aspectRatio: 4 / 3 } : { height: 160 }}
        >
          {imageError ? (
            <View style={{ width: "100%", height: "100%", backgroundColor: colors.emerald[100] }} />
          ) : (
            <Image
              source={{ uri: imageUrl }}
              cachePolicy="memory-disk"
              contentFit="cover"
              style={{ width: "100%", height: "100%" }}
              onError={() => setImageError(true)}
            />
          )}
          <LinearGradient
            colors={["transparent", "rgba(0,0,0,0.2)", "rgba(0,0,0,0.7)"]}
            locations={[0, 0.5, 1]}
            style={{ position: "absolute", inset: 0 }}
          />
          {matchLabel ? (
            <View className="absolute left-3 top-3">
              <View className="rounded-2xl bg-emerald-800 px-3 py-1">
                <Text className="text-xs font-semibold text-white">{matchLabelText(matchLabel)}</Text>
              </View>
            </View>
          ) : null}
          {inProgress ? (
            <View testID="in-progress-pill" className="absolute right-3 top-3 rounded-2xl bg-white px-3 py-1">
              <Text className="text-xs font-semibold text-emerald-800">In progress</Text>
            </View>
          ) : onTodoPress ? (
            <Pressable
              onPress={handleTodoPress}
              hitSlop={8}
              className={`absolute right-3 top-3 h-10 w-10 items-center justify-center rounded-full ${inTodoList ? "bg-emerald-800" : "bg-white"}`}
              accessibilityRole="button"
              accessibilityLabel={inTodoList ? `Remove ${title} from to-do list` : `Add ${title} to to-do list`}
              accessibilityState={{ selected: inTodoList }}
            >
              <View>
                <Clipboard size={20} strokeWidth={2.5} color={inTodoList ? colors.white : colors.gray[900]} />
                <View
                  className={`absolute -right-2 -top-2 h-[18px] w-[18px] items-center justify-center rounded-full border-2 ${inTodoList ? "border-emerald-800 bg-white" : "border-white bg-gray-900"}`}
                >
                  {inTodoList ? (
                    <Check size={10} strokeWidth={3.5} color={colors.emerald[800]} />
                  ) : (
                    <Plus size={10} strokeWidth={3.5} color={colors.white} />
                  )}
                </View>
              </View>
            </Pressable>
          ) : null}
          {isLarge ? (
            <View className="absolute bottom-0 left-0 right-0 p-5">
              <Text className="text-2xl font-bold leading-tight text-white">
                {title}
              </Text>
            </View>
          ) : (
            <Text className="absolute bottom-4 left-4 right-4 text-xl font-semibold text-white">
              {title}
            </Text>
          )}
        </View>

        <View className="flex-row flex-wrap gap-x-5 gap-y-2 px-4 py-3">
          <View className="flex-row items-center gap-2">
            <TypeIcon size={16} color={colors.gray[600]} />
            <Text className="text-sm text-gray-600">{type}</Text>
          </View>
          <View className="flex-row items-center gap-2">
            <FieldIcon size={16} color={colors.gray[600]} />
            <Text className="text-sm text-gray-600">{field}</Text>
          </View>
          {estimatedTime ? (
            <View className="flex-row items-center gap-2">
              <TimeIcon size={16} color={colors.gray[600]} />
              <Text className="text-sm text-gray-600">{estimatedTime}</Text>
            </View>
          ) : null}
        </View>
      </View>
    </View>
  )
}
