import { router, useLocalSearchParams, type Href } from "expo-router"
import { ArrowLeft } from "lucide-react-native"
import { useEffect, useState } from "react"
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native"
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context"
import Toast from "react-native-toast-message"

import { ChallengeInputField } from "@/components/activities/challenge-input-field"
import { PrimaryButton } from "@/components/ui/primary-button"
import { UnauthenticatedError } from "@/lib/auth/errors"
import { AttemptReplacedError, ChallengeAnswerError, fetchProgress, submitChallenge, type ChallengeAnswers } from "@/lib/challenges/api"
import { fetchActivityBySlug, getCachedActivity } from "@/lib/recommendations/api"
import { colors } from "@/lib/theme/colors"
import { markActivityCompleted, refreshTodoLists } from "@/lib/to-do/to-do-store"
import type { Activity, ChallengeInput } from "@touchgrass/types"

type ActivityStatus = "loading" | "ready" | "not-found" | "error"

const SAVE_FAILED_MESSAGE = "There was an error saving this challenge. Please try again later."
const ATTEMPT_REPLACED_MESSAGE = "This activity was updated on another device."

function isAnswered(input: ChallengeInput, value: string | boolean | undefined) {
  if (!input.required) return true
  if (input.kind === "confirm") return value === true
  return input.kind !== "file" && typeof value === "string" && value.trim() !== ""
}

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
  const [answers, setAnswers] = useState<ChallengeAnswers>({})
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [alreadyCompleted, setAlreadyCompleted] = useState(false)
  const [attemptId, setAttemptId] = useState<string | null>(null)
  const [progressStatus, setProgressStatus] = useState<"loading" | "ready" | "error">("loading")
  const [progressAttempt, setProgressAttempt] = useState(0)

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

  const activityId = activity?.id
  useEffect(() => {
    if (!activityId || !challengeKey) return
    let cancelled = false
    setProgressStatus("loading")
    fetchProgress(activityId)
      .then((progress) => {
        if (cancelled) return
        setAttemptId(progress.attemptId)
        const saved = progress.submissions.find((submission) => submission.challengeKey === challengeKey)
        if (saved) {
          setAlreadyCompleted(true)
          setAnswers((current) => ({ ...saved.answers, ...current }))
        }
        setProgressStatus("ready")
      })
      .catch((err) => {
        if (cancelled) return
        if (err instanceof UnauthenticatedError) {
          router.replace("/sign-in" as Href)
          return
        }
        setProgressStatus("error")
      })
    return () => {
      cancelled = true
    }
  }, [activityId, challengeKey, progressAttempt])

  const challenges = activity?.challenges ?? []
  const challengeIndex = challenges.findIndex((challenge) => challenge.key === challengeKey)
  const challenge = challenges[challengeIndex]

  async function handleMarkComplete() {
    if (!activity || !challenge || !attemptId) return
    const submitted = Object.fromEntries(
      challenge.inputs
        .filter((input) => input.kind !== "file" && answers[input.key] !== undefined)
        .map((input) => [input.key, answers[input.key]]),
    ) as ChallengeAnswers
    setSaving(true)
    setSaveError(null)
    try {
      const progress = await submitChallenge(activity.id, challenge.key, attemptId, submitted)
      if (progress.status === "completed") markActivityCompleted(activity.id)
      Toast.show({ type: "success", text1: "Challenge complete.", visibilityTime: 3000 })
      handleBack()
    } catch (err) {
      if (err instanceof UnauthenticatedError) {
        router.replace("/sign-in" as Href)
        return
      }
      if (err instanceof AttemptReplacedError) {
        Toast.show({ type: "info", text1: ATTEMPT_REPLACED_MESSAGE, visibilityTime: 4000 })
        void refreshTodoLists()
        handleBack()
        return
      }
      if (err instanceof ChallengeAnswerError) {
        const label = challenge.inputs.find((input) => input.key === err.inputKey)?.label
        setSaveError(label ? `${label}: ${err.message}` : err.message)
      } else {
        setSaveError(SAVE_FAILED_MESSAGE)
      }
    } finally {
      setSaving(false)
    }
  }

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
                <ChallengeInputField
                  key={input.key}
                  input={input}
                  value={answers[input.key]}
                  onChange={(value) => setAnswers((current) => ({ ...current, [input.key]: value }))}
                />
              ))}
            </View>
          ) : null}

          <View className="mt-8">
            {progressStatus === "error" ? (
              <View className="mb-3 flex-row items-center justify-between">
                <Text className="text-sm text-red-600">Couldn&apos;t load your saved progress.</Text>
                <Pressable
                  onPress={() => setProgressAttempt((attempt) => attempt + 1)}
                  accessibilityRole="button"
                  accessibilityLabel="Retry loading progress"
                >
                  <Text className="text-sm font-semibold text-emerald-700">Retry</Text>
                </Pressable>
              </View>
            ) : null}
            {saveError ? <Text className="mb-3 text-sm text-red-600">{saveError}</Text> : null}
            <PrimaryButton
              label={saving ? "Saving…" : alreadyCompleted ? "Save changes" : "Mark complete"}
              onPress={handleMarkComplete}
              disabled={
                saving ||
                progressStatus !== "ready" ||
                !attemptId ||
                !challenge.inputs.every((input) => isAnswered(input, answers[input.key]))
              }
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}
