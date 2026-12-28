import { router, useFocusEffect, useLocalSearchParams, type Href } from "expo-router"
import { ArrowLeft, Lightbulb } from "lucide-react-native"
import { useCallback, useEffect, useState } from "react"
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native"
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context"

import { ActivityCard } from "@/components/activities/activity-card"
import { ChallengeList } from "@/components/activities/challenge-list"
import { MatchReasons } from "@/components/activities/match-reasons"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { PortableText } from "@/components/ui/portable-text"
// import { PrimaryButton } from "@/components/ui/primary-button"
import { UnauthenticatedError } from "@/lib/auth/errors"
import { fetchProgress } from "@/lib/challenges/api"
import {
  fetchActivityBySlug,
  getCachedActivity,
} from "@/lib/recommendations/api"
import { useInterests, useMatchLabels } from "@/lib/recommendations/recommendation-store"
import { useLoadRecommendationsIfMissing } from "@/lib/recommendations/use-load-recommendations-if-missing"
import { colors } from "@/lib/theme/colors"
import {
  useCompletedList,
  useInProgressList,
  useResetActivity,
  useStartActivity,
  useTodoList,
  useToggleTodo,
} from "@/lib/to-do/to-do-store"
import type { Activity } from "@touchgrass/types"

type ActivityStatus = "loading" | "ready" | "not-found" | "error"

const PAGE_PADDING = 16

// Activity slugs are CMS-driven, so we don't enumerate them at build time.
// Static export only emits HTML for routes it knows about, so a dynamic route
// with no params produces no file and direct hits / hard refreshes 404 at the
// host. We emit a single placeholder "shell" page instead; Vercel rewrites
// every /activities/* request to it (see vercel.json), and the component below
// reads the real slug from the URL on the client and fetches the activity.
export async function generateStaticParams(): Promise<{ slug: string }[]> {
  return [{ slug: "_shell" }]
}

export default function ActivityDetailPage() {
  const { slug } = useLocalSearchParams<{ slug: string }>()
  const matchLabel = useMatchLabels()[slug ?? ""]
  // The label's reasons: its pattern (strong personality matches only) and, per shared motivation, the types it shares.
  const reasonPatternId = matchLabel?.patternId
  const sharedActivityTypesByMotivation = matchLabel?.sharedActivityTypesByMotivation
  const interests = useInterests()
  const todoList = useTodoList()
  const inProgressList = useInProgressList()
  const toggleTodo = useToggleTodo()
  const { startActivity, isStarting } = useStartActivity()
  const resetActivity = useResetActivity()
  const { bottom: bottomInset } = useSafeAreaInsets()
  const completedList = useCompletedList()
  const [confirming, setConfirming] = useState<"end" | "again" | null>(null)
  const [completedKeys, setCompletedKeys] = useState<string[]>([])
  const [completed, setCompleted] = useState(false)
  const [attemptId, setAttemptId] = useState<string | null>(null)
  const [endingAttemptId, setEndingAttemptId] = useState<string | null>(null)
  const [resetting, setResetting] = useState(false)
  const [progressStatus, setProgressStatus] = useState<"loading" | "ready" | "error">("loading")
  useLoadRecommendationsIfMissing()

  const cached = slug ? getCachedActivity(slug) : undefined
  const [activity, setActivity] = useState<Activity | null>(cached ?? null)
  const [activityStatus, setActivityStatus] = useState<ActivityStatus>(
    slug ? (cached ? "ready" : "loading") : "not-found",
  )

  function handleBack() {
    if (router.canGoBack()) router.back()
    else router.replace("/recommendations" as Href)
  }

  useEffect(() => {
    if (!slug) return
    let cancelled = false
    fetchActivityBySlug(slug)
      .then((a) => {
        if (cancelled) return
        if (a) {
          setActivity(a)
          setActivityStatus("ready")
        } else {
          // Server has no such activity. If we were showing a cached copy,
          // keep it; otherwise mark not-found.
          setActivityStatus((prev) => (prev === "ready" ? prev : "not-found"))
        }
      })
      .catch((err) => {
        if (cancelled) return
        if (err instanceof UnauthenticatedError) {
          router.replace("/sign-in" as Href)
          return
        }
        // Network error: keep showing cached copy if we had one.
        setActivityStatus((prev) => (prev === "ready" ? prev : "error"))
      })
    return () => {
      cancelled = true
    }
  }, [slug])

  const activityId = activity?.id
  const started = !!activityId && inProgressList.includes(activityId)
  const hasProgress = started || (!!activityId && completedList.includes(activityId))

  const loadProgress = useCallback(() => {
    if (!activityId || !hasProgress) {
      setCompletedKeys([])
      setCompleted(false)
      setAttemptId(null)
      setProgressStatus("ready")
      return () => {}
    }
    let cancelled = false
    setProgressStatus((prev) => (prev === "ready" ? prev : "loading"))
    fetchProgress(activityId)
      .then((progress) => {
        if (cancelled) return
        setCompletedKeys(progress.submissions.map((submission) => submission.challengeKey))
        setCompleted(progress.status === "completed")
        setAttemptId(progress.attemptId)
        setProgressStatus("ready")
      })
      .catch(() => {
        if (cancelled) return
        setProgressStatus((prev) => (prev === "ready" ? prev : "error"))
      })
    return () => {
      cancelled = true
    }
  }, [activityId, hasProgress])

  // Refetched on focus so returning from a challenge screen shows the challenge as done.
  useFocusEffect(loadProgress)

  async function handleDoAgain() {
    if (!activityId || resetting || isStarting) return
    setConfirming(null)
    setCompletedKeys([])
    setCompleted(false)
    setAttemptId(null)
    await startActivity(activityId)
    loadProgress()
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

  if (activityStatus !== "ready" || !activity) {
    const message =
      activityStatus === "error"
        ? "Couldn't load activity."
        : "Activity not found."
    return (
      <SafeAreaView className="flex-1 bg-white" edges={["top", "bottom"]}>
        <View className="flex-1 items-center justify-center">
          <Text className="text-base text-gray-500">{message}</Text>
        </View>
      </SafeAreaView>
    )
  }

  return (
    <SafeAreaView className="flex-1 bg-white" edges={["top"]}>
      {/* Header with back button */}
      <View
        className="z-10 bg-white/80 px-4 py-3"
        style={{
          elevation: 4,
          shadowColor: colors.black,
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.15,
          shadowRadius: 4,
        }}
      >
        <Pressable
          onPress={handleBack}
          className="h-11 w-11 items-center justify-center rounded-full border border-gray-200 bg-white"
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <ArrowLeft size={20} color={colors.gray[900]} />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: PAGE_PADDING, paddingBottom: 32 + bottomInset }}
        showsVerticalScrollIndicator={false}
      >
        <ActivityCard
          title={activity.title}
          imageUrl={activity.imageUrl}
          type={activity.type}
          field={activity.field}
          estimatedTime={activity.estimated_time}
          size="large"
          inTodoList={todoList.includes(activity.id)}
          inProgress={inProgressList.includes(activity.id)}
          onTodoPress={
            resetting || completed || (!started && completedList.includes(activity.id))
              ? undefined
              : () => toggleTodo(activity.id)
          }
        />

        <MatchReasons
          patternId={reasonPatternId}
          sharedActivityTypesByMotivation={sharedActivityTypesByMotivation}
          varietyType={matchLabel?.pickedForVariety ? activity.type : undefined}
          interestField={interests.includes(activity.field) ? activity.field : undefined}
        />

        {activity.description && activity.description.length > 0 ? (
          <View
            className="mt-10 bg-emerald-50 pb-4 pt-8"
            style={{ marginHorizontal: -PAGE_PADDING, paddingHorizontal: PAGE_PADDING }}
          >
            <Text className="mb-4 text-2xl font-semibold text-gray-900">
              About this activity
            </Text>
            <PortableText
              blocks={activity.description}
              paragraphClassName="mb-4 leading-relaxed text-gray-700"
            />
          </View>
        ) : null}

        {activity.tips && activity.tips.length > 0 ? (
          <View className="mt-10 gap-3">
            {activity.tips.map((tip) => (
              <View
                key={tip.key}
                className="flex-row items-start rounded-2xl p-4"
                style={{ backgroundColor: colors.warm.bg }}
              >
                <Lightbulb size={18} color={colors.warm.accent} style={{ marginTop: 2, marginRight: 10 }} />
                <Text className="flex-1 leading-relaxed text-gray-800">
                  <Text className="font-semibold text-gray-900">Tip: </Text>
                  {tip.description}
                </Text>
              </View>
            ))}
          </View>
        ) : null}

        {activity.materials && activity.materials.length > 0 ? (
          <View className="mt-10">
            <Text className="mb-3 text-2xl font-semibold text-gray-900">Materials</Text>
            {activity.materials.map((material, idx) => (
              <View key={`${idx}-${material}`} className="mb-1.5 flex-row">
                <Text className="mr-2 text-base leading-relaxed text-gray-700">•</Text>
                <Text className="flex-1 text-base leading-relaxed text-gray-700">{material}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {activity.challenges && activity.challenges.length > 0 ? (
          <ChallengeList
            challenges={activity.challenges}
            started={started}
            completedKeys={completedKeys}
            completed={completed}
            onChallengePress={async (challengeKey) => {
              if (progressStatus !== "ready" || resetting || isStarting) return
              if (!started && completedKeys.length > 0) {
                setConfirming("again")
                return
              }
              if (!(await startActivity(activity.id))) return
              router.push(`/activities/${activity.slug}/challenges/${challengeKey}` as Href)
            }}
          />
        ) : null}

        {progressStatus === "error" ? (
          <Pressable
            onPress={() => loadProgress()}
            accessibilityRole="button"
            accessibilityLabel="Retry loading progress"
            className="mt-4 items-center"
          >
            <Text className="text-sm text-red-600">{"Couldn't load your progress. Tap to retry."}</Text>
          </Pressable>
        ) : null}

        {completed && !started ? (
          <Pressable
            onPress={() => setConfirming("again")}
            disabled={resetting || isStarting}
            accessibilityRole="button"
            accessibilityLabel="Do this challenge again"
            className="mt-6 h-12 items-center justify-center rounded-2xl border border-emerald-200 bg-white active:bg-emerald-50"
          >
            <Text className="text-base font-semibold text-emerald-700">Do this challenge again</Text>
          </Pressable>
        ) : null}

        {started ? (
          <Pressable
            onPress={() => {
              setEndingAttemptId(attemptId)
              setConfirming("end")
            }}
            disabled={resetting || !attemptId}
            accessibilityRole="button"
            accessibilityLabel="End challenges"
            className="mt-6 h-12 items-center justify-center rounded-2xl border border-red-200 bg-white active:bg-red-50"
          >
            <Text className="text-base font-semibold text-red-600">End challenges</Text>
          </Pressable>
        ) : null}

        {activity.instructions && activity.instructions.length > 0 ? (
          <View className="mt-10">
            <Text className="mb-5 text-2xl font-semibold text-gray-900">
              Instructions
            </Text>
            {activity.instructions.map((step, idx, steps) => {
              const isFirst = idx === 0
              const isLast = idx === steps.length - 1
              return (
                <View key={`${idx}-${step.title}`} className="flex-row">
                  <View className="mr-3 items-center">
                    <View className={`h-2 w-0.5 ${isFirst ? "" : "bg-emerald-200"}`} />
                    <View className="h-8 w-8 items-center justify-center rounded-full border-2 border-emerald-500 bg-white">
                      <Text className="text-base font-semibold text-emerald-600">
                        {idx + 1}
                      </Text>
                    </View>
                    {isLast ? null : (
                      <View testID="instruction-trail" className="w-0.5 flex-1 bg-emerald-200" />
                    )}
                  </View>
                  <View className={`flex-1 ${isLast ? "" : "pb-4"}`}>
                    <View className="rounded-2xl bg-gray-100 px-4 pb-4 pt-3">
                      <Text className="text-base font-semibold leading-6 text-gray-900">
                        {step.title}
                      </Text>
                      {step.description ? (
                        <Text className="mt-1.5 text-sm leading-relaxed text-gray-700">
                          {step.description}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                </View>
              )
            })}
          </View>
        ) : null}

        {/* CTA */}
        {/* <View className="mt-8">
          <PrimaryButton label="Start this activity" onPress={() => {}} />
        </View> */}
      </ScrollView>

      <ConfirmDialog
        visible={confirming === "end"}
        title="End challenges?"
        message="This resets all your progress and puts the activity back on your To-Do list."
        confirmLabel="End challenges"
        onConfirm={() => {
          setConfirming(null)
          if (!endingAttemptId) return
          setResetting(true)
          resetActivity(activity.id, endingAttemptId).finally(() => setResetting(false))
        }}
        onCancel={() => setConfirming(null)}
      />
      <ConfirmDialog
        visible={confirming === "again"}
        title="Do this challenge again?"
        message="You'll start again from the first challenge. Your completed answers are kept."
        confirmLabel="Start again"
        onConfirm={handleDoAgain}
        onCancel={() => setConfirming(null)}
      />
    </SafeAreaView>
  )
}
