import { Check } from "lucide-react-native"
import { Pressable, Text, View } from "react-native"

import { colors } from "@/lib/theme/colors"
import type { ActivityChallenge } from "@touchgrass/types"

type Props = {
  challenges: ActivityChallenge[]
  started?: boolean
  completedKeys?: string[]
  completed?: boolean
  onChallengePress: (challengeKey: string) => void
}

export function ChallengeList({
  challenges,
  started = false,
  completedKeys = [],
  completed = false,
  onChallengePress,
}: Props) {
  const currentIndex = challenges.findIndex((challenge) => !completedKeys.includes(challenge.key))
  return (
    <View className="mt-10">
      <Text className="text-2xl font-semibold text-gray-900">Challenges</Text>
      <View className="mb-5 mt-1.5 gap-2">
        <Text className="text-sm leading-relaxed text-gray-600">
          To complete this activity, complete the following challenges.
        </Text>
        {completed ? (
          <Text className="text-sm font-semibold text-emerald-700">
            {"You've completed all the challenges for this activity."}
          </Text>
        ) : null}
      </View>
      <View className="gap-3">
        {challenges.map((challenge, idx) => {
          const isCurrent = idx === currentIndex
          const isDone = completedKeys.includes(challenge.key)
          const isLocked = !isCurrent && !isDone
          const isDisabled = completed || isLocked
          return (
            <Pressable
              key={challenge.key}
              testID="challenge-item"
              onPress={() => onChallengePress(challenge.key)}
              disabled={isDisabled}
              accessibilityRole="button"
              accessibilityLabel={`Challenge ${idx + 1}: ${challenge.title}${isDone ? ", completed" : ""}`}
              accessibilityState={{ disabled: isDisabled }}
              className={`flex-row rounded-2xl px-4 py-4 ${isCurrent ? "items-start bg-gray-100" : "items-center border border-gray-200 bg-white"} ${isDisabled ? "opacity-40" : ""}`}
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
