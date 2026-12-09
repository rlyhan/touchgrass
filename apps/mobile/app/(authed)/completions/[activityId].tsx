import { router, useLocalSearchParams, type Href } from "expo-router"
import { ArrowLeft } from "lucide-react-native"
import { useCallback } from "react"
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native"
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context"

import { PrimaryButton } from "@/components/ui/primary-button"
import { UnauthenticatedError } from "@/lib/auth/errors"
import { fetchCompletedActivities, type CompletedActivity } from "@/lib/completions/api"
import { colors } from "@/lib/theme/colors"
import { useAsyncData } from "@/lib/use-async-data"

// Activity IDs aren't known at build time, so static export emits one shell page that vercel.json rewrites to.
export async function generateStaticParams(): Promise<{ activityId: string }[]> {
  return [{ activityId: "_shell" }]
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })
}

export default function CompletedActivityPage() {
  const { activityId } = useLocalSearchParams<{ activityId: string }>()
  const { bottom } = useSafeAreaInsets()

  const fetcher = useCallback(async (): Promise<CompletedActivity | null> => {
    try {
      const activities = await fetchCompletedActivities()
      return activities.find((activity) => activity.id === activityId) ?? null
    } catch (err) {
      if (err instanceof UnauthenticatedError) {
        router.replace("/sign-in" as Href)
        return null
      }
      throw err
    }
  }, [activityId])

  const { data: activity, status, reload } = useAsyncData(fetcher)

  function handleBack() {
    if (router.canGoBack()) router.back()
    else router.replace("/completed" as Href)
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

      {activity ? (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 32 + bottom }}>
          <Text className="mt-4 text-3xl font-bold tracking-tight text-gray-900">{activity.title}</Text>
          {activity.completions.map((completion) => (
            <View key={completion.completedAt} className="mt-6 rounded-2xl bg-emerald-50 p-5">
              <Text className="text-sm font-semibold uppercase tracking-wide text-gray-500">
                Completed {formatDate(completion.completedAt)}
              </Text>
              {completion.answers.map((answer, index) => (
                <View key={index} className="mt-4">
                  <Text className="text-base font-semibold text-gray-900">{answer.label}</Text>
                  <Text className="mt-1 text-base text-gray-700">{answer.value}</Text>
                </View>
              ))}
            </View>
          ))}
        </ScrollView>
      ) : status === "loading" ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color={colors.warm.spinner} />
        </View>
      ) : status === "error" ? (
        <View className="flex-1 items-center justify-center px-8">
          <Text className="text-center text-xl font-semibold text-gray-900">
            Couldn&apos;t load this activity.
          </Text>
          <View className="mt-8 w-full">
            <PrimaryButton label="Try again" onPress={reload} />
          </View>
        </View>
      ) : (
        <View className="flex-1 items-center justify-center">
          <Text className="text-base text-gray-500">Completed activity not found.</Text>
        </View>
      )}
    </SafeAreaView>
  )
}
