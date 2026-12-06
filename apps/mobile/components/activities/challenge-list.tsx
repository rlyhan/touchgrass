import { Check } from "lucide-react-native"
import { Pressable, Text, View } from "react-native"

import { colors } from "@/lib/theme/colors"
import type { ActivityChallenge } from "@touchgrass/types"

type Props = {
  challenges: ActivityChallenge[]
  started?: boolean
  completedKeys?: string[]
  onChallengePress: (challengeKey: string) => void
}

export function ChallengeList({ challenges, started = false, completedKeys = [], onChallengePress }: Props) {
  const currentIndex = challenges.findIndex((challenge) => !completedKeys.includes(challenge.key))
  return (
    <View className="mt-10">
      <Text className="text-2xl font-semibold text-gray-900">Challenges</Text>
      <Text className="mb-5 mt-1.5 text-sm leading-relaxed text-gray-600">
        To complete this activity, complete the following challenges.
      </Text>
      <View className="gap-3">
        {challenges.map((challenge, idx) => {
          const isCurrent = idx === currentIndex
          const isDone = completedKeys.includes(challenge.key)
          const isLocked = !isCurrent && !isDone
          return (
            <Pressable
              key={challenge.key}
              testID="challenge-item"
              onPress={() => onChallengePress(challenge.key)}
              disabled={isLocked}
              accessibilityRole="button"
              accessibilityLabel={`Challenge ${idx + 1}: ${challenge.title}${isDone ? ", completed" : ""}`}
              accessibilityState={{ disabled: isLocked }}
              className={`flex-row rounded-2xl px-4 py-4 ${isCurrent ? "items-start bg-gray-100" : "items-center border border-gray-200 bg-white"} ${isLocked ? "opacity-40" : ""}`}
            >
              {isDone ? (
                <View className="mr-3 h-8 w-8 items-center justify-center rounded-full bg-emerald-500">
                  <Check size={18} color={colors.white} />
                </View>
              ) : (
                <View className="mr-3 h-8 w-8 items-center justify-center rounded-full border-2 border-emerald-500 bg-white">
                  <Text className="text-base font-semibold text-emerald-600">{idx + 1}</Text>
                </View>
              )}
              <View className="flex-1">
                <Text className={`text-base font-medium text-gray-900 ${isCurrent ? "mt-1" : ""}`}>{challenge.title}</Text>
                {isCurrent && challenge.instructions ? (
                  <Text className="mt-1.5 text-sm leading-relaxed text-gray-700">{challenge.instructions}</Text>
                ) : null}
                {isCurrent ? (
                  <Text className="mt-3 text-sm font-semibold text-emerald-700">
                    {started ? "Tap to continue this challenge" : "Tap to begin the challenge"}
                  </Text>
                ) : null}
              </View>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}
