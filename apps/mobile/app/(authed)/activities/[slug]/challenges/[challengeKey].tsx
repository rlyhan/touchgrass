import { router, useLocalSearchParams, type Href } from "expo-router"
import { ArrowLeft } from "lucide-react-native"
import { useEffect, useState } from "react"
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native"
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context"

import { ChallengeInputField } from "@/components/activities/challenge-input-field"
import { UnauthenticatedError } from "@/lib/auth/errors"
import { fetchActivityBySlug, getCachedActivity } from "@/lib/recommendations/api"
import { colors } from "@/lib/theme/colors"
import type { Activity } from "@touchgrass/types"

type ActivityStatus = "loading" | "ready" | "not-found" | "error"

// Same static-export shell as the activity page: Vercel rewrites every
// /activities/*/challenges/* request to this one file (see vercel.json).
export async function generateStaticParams(): Promise<{ slug: string; challengeKey: string }[]> {
  return [{ slug: "_shell", challengeKey: "_shell" }]
}

export default function ChallengePage() {
  const { slug, challengeKey } = useLocalSearchParams<{ slug: string; challengeKey: string }>()
  const { bottom: bottomInset } = useSafeAreaInsets()

  const cached = slug ? getCachedActivity(slug) : undefined
  const [activity, setActivity] = useState<Activity | null>(cached ?? null)
  const [activityStatus, setActivityStatus] = useState<ActivityStatus>(
    slug ? (cached ? "ready" : "loading") : "not-found",
  )

  function handleBack() {
    if (router.canGoBack()) router.back()
    else router.replace((slug ? `/activities/${slug}` : "/recommendations") as Href)
  }

  useEffect(() => {
    if (!slug || cached) return
    let cancelled = false
    fetchActivityBySlug(slug)
      .then((fetched) => {
        if (cancelled) return
        setActivity(fetched)
        setActivityStatus(fetched ? "ready" : "not-found")
      })
      .catch((err) => {
        if (cancelled) return
        if (err instanceof UnauthenticatedError) {
          router.replace("/sign-in" as Href)
          return
        }
        setActivityStatus("error")
      })
    return () => {
      cancelled = true
    }
  }, [slug, cached])

  const challenges = activity?.challenges ?? []
  const challengeIndex = challenges.findIndex((challenge) => challenge.key === challengeKey)
  const challenge = challenges[challengeIndex]

  if (activityStatus === "loading") {
    return (
      <SafeAreaView className="flex-1 bg-white" edges={["top", "bottom"]}>
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color={colors.emerald[500]} />
        </View>
      </SafeAreaView>
    )
  }

  if (!challenge) {
    return (
      <SafeAreaView className="flex-1 bg-white" edges={["top", "bottom"]}>
        <View className="flex-1 items-center justify-center">
          <Text className="text-base text-gray-500">
            {activityStatus === "error" ? "Couldn't load challenge." : "Challenge not found."}
          </Text>
        </View>
      </SafeAreaView>
    )
  }

  return (
    <SafeAreaView className="flex-1 bg-white" edges={["top"]}>
      <View className="px-4 py-3">
        <Pressable
          onPress={handleBack}
          className="h-11 w-11 items-center justify-center rounded-full border border-gray-200 bg-white"
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <ArrowLeft size={20} color={colors.gray[900]} />
        </Pressable>
      </View>

      <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32 + bottomInset }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Text className="text-sm font-semibold text-emerald-700">
            Challenge {challengeIndex + 1} of {challenges.length}
          </Text>
          <Text className="mt-1 text-2xl font-bold tracking-tight text-gray-900">{challenge.title}</Text>
          {challenge.instructions ? (
            <Text className="mt-3 text-base leading-relaxed text-gray-700">{challenge.instructions}</Text>
          ) : null}

          {challenge.inputs.length > 0 ? (
            <View className="mt-8 gap-6">
              {challenge.inputs.map((input) => (
                <ChallengeInputField key={input.key} input={input} />
              ))}
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}
