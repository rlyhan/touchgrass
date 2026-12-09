import { router, useFocusEffect, type Href } from "expo-router"
import { useCallback, useRef } from "react"
import { ActivityIndicator, FlatList, Pressable, Text, View } from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"

import { GrassLogo } from "@/components/icons/grass-logo"
import { PrimaryButton } from "@/components/ui/primary-button"
import { UnauthenticatedError } from "@/lib/auth/errors"
import { fetchCompletedActivities, type CompletedActivity } from "@/lib/completions/api"
import { colors } from "@/lib/theme/colors"
import { useAsyncData } from "@/lib/use-async-data"

function rowLabel({ title, count }: CompletedActivity) {
  return count > 1 ? `${title} (${count})` : title
}

export default function CompletedPage() {
  const fetcher = useCallback(async (): Promise<CompletedActivity[]> => {
    try {
      return await fetchCompletedActivities()
    } catch (err) {
      if (err instanceof UnauthenticatedError) {
        router.replace("/sign-in" as Href)
        return []
      }
      throw err
    }
  }, [])

  const { data: activities, status, reload } = useAsyncData(fetcher)

  // Tab screens stay mounted, so refetch on each return to pick up activities completed elsewhere.
  const isFirstFocus = useRef(true)
  useFocusEffect(
    useCallback(() => {
      if (isFirstFocus.current) {
        isFirstFocus.current = false
        return
      }
      reload()
    }, [reload]),
  )

  if (!activities) {
    return (
      <SafeAreaView className="flex-1 bg-white" edges={["top"]}>
        <View className="flex-1 items-center justify-center px-8">
          <GrassLogo />
          {status === "error" ? (
            <>
              <Text className="mt-10 text-center text-xl font-semibold text-gray-900">
                Couldn&apos;t load your completed activities.
              </Text>
              <View className="mt-8 w-full">
                <PrimaryButton label="Try again" onPress={reload} />
              </View>
            </>
          ) : (
            <ActivityIndicator size="large" color={colors.warm.spinner} className="mt-10" />
          )}
        </View>
      </SafeAreaView>
    )
  }

  return (
    <SafeAreaView className="flex-1 bg-white" edges={["top"]}>
      <FlatList
        data={activities}
        keyExtractor={(activity) => activity.id}
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 24, paddingBottom: 32 }}
        ListHeaderComponent={
          <>
            <View className="items-center">
              <GrassLogo />
            </View>
            <Text className="mb-6 mt-10 text-3xl font-bold tracking-tight text-gray-900">Completed</Text>
            {status === "error" && (
              <View className="mb-6">
                <Text className="mb-3 text-base text-gray-900">Couldn&apos;t refresh your completed activities.</Text>
                <PrimaryButton label="Try again" onPress={reload} />
              </View>
            )}
          </>
        }
        ListEmptyComponent={
          <Text className="text-center text-base text-gray-500">
            Nothing completed yet. Finish every challenge in an activity to see it here.
          </Text>
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => router.push(`/completions/${encodeURIComponent(item.id)}` as Href)}
            className="border-b border-gray-200 py-4"
            accessibilityRole="button"
          >
            <Text className="text-base font-medium text-gray-900">{rowLabel(item)}</Text>
          </Pressable>
        )}
      />
    </SafeAreaView>
  )
}
