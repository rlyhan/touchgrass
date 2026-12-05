import { router, useFocusEffect, type Href } from "expo-router"
import { useCallback, useMemo, useRef } from "react"
import { ActivityIndicator, Text, View } from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"

import { ActivityListScreen } from "@/components/activities/activity-list-screen"
import { GrassLogo } from "@/components/icons/grass-logo"
import { PrimaryButton } from "@/components/ui/primary-button"
import { UnauthenticatedError } from "@/lib/auth/errors"
import { colors } from "@/lib/theme/colors"
import { fetchTodoActivities } from "@/lib/to-do/api"
import { useTodoList, useTodoListLoaded } from "@/lib/to-do/to-do-store"
import { useAsyncData } from "@/lib/use-async-data"
import type { Activity } from "@touchgrass/types"

export default function TodoPage() {
  const fetcher = useCallback(async (): Promise<Activity[]> => {
    try {
      return await fetchTodoActivities()
    } catch (err) {
      if (err instanceof UnauthenticatedError) {
        router.replace("/sign-in" as Href)
        return []
      }
      throw err
    }
  }, [])

  const { data: fetchedActivities, status, reload } = useAsyncData(fetcher)
  const todoList = useTodoList()
  const todoListLoaded = useTodoListLoaded()

  // Tab screens stay mounted, so refetch on each return to pick up activities added on other screens.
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

  // Once the store has loaded, follow it so a removal here takes the card away straight away.
  const activities = useMemo(() => {
    if (!fetchedActivities || !todoListLoaded) return fetchedActivities ?? []
    const activitiesById = new Map(fetchedActivities.map((activity) => [activity.id, activity]))
    return todoList.flatMap((id) => activitiesById.get(id) ?? [])
  }, [fetchedActivities, todoList, todoListLoaded])

  if (!fetchedActivities) {
    return (
      <SafeAreaView className="flex-1 bg-white" edges={["top"]}>
        <View className="flex-1 items-center justify-center px-8">
          <GrassLogo />
          {status === "error" ? (
            <>
              <Text className="mt-10 text-center text-xl font-semibold text-gray-900">
                Couldn&apos;t load your To-Do list.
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
    <ActivityListScreen
      activities={activities}
      header={
        <Text className="mb-8 mt-10 text-3xl font-bold tracking-tight text-gray-900">
          Your To-Do list
        </Text>
      }
      empty={
        <View className="items-center">
          <Text className="text-center text-base text-gray-500">
            Nothing here yet. Tap the list button on any activity to add it to your To-Do list.
          </Text>
          <View className="mt-8 w-full">
            <PrimaryButton label="Browse activities" onPress={() => router.push("/browse" as Href)} />
          </View>
        </View>
      }
    />
  )
}
