import { router, useFocusEffect, type Href } from "expo-router"
import { useCallback, useMemo, useRef, useState } from "react"
import { ActivityIndicator, Text, View } from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"

import { ActivityListScreen } from "@/components/activities/activity-list-screen"
import { GrassLogo } from "@/components/icons/grass-logo"
import { Pill } from "@/components/ui/pill"
import { PrimaryButton } from "@/components/ui/primary-button"
import { UnauthenticatedError } from "@/lib/auth/errors"
import { colors } from "@/lib/theme/colors"
import { fetchTodoActivities, type ListedActivities } from "@/lib/to-do/api"
import { useInProgressList, useTodoList, useTodoListLoaded } from "@/lib/to-do/to-do-store"
import { useAsyncData } from "@/lib/use-async-data"

type ListView = "todo" | "in_progress"

const EMPTY_LISTS: ListedActivities = { todo: [], inProgress: [] }

export default function TodoPage() {
  const [view, setView] = useState<ListView>("todo")
  const fetcher = useCallback(async (): Promise<ListedActivities> => {
    try {
      return await fetchTodoActivities()
    } catch (err) {
      if (err instanceof UnauthenticatedError) {
        router.replace("/sign-in" as Href)
        return EMPTY_LISTS
      }
      throw err
    }
  }, [])

  const { data: fetchedActivities, status, reload } = useAsyncData(fetcher)
  const todoList = useTodoList()
  const inProgressList = useInProgressList()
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

  // Once the store has loaded, follow it so removing or starting an activity moves its card straight away.
  const activities = useMemo(() => {
    if (!fetchedActivities) return []
    if (!todoListLoaded) return view === "todo" ? fetchedActivities.todo : fetchedActivities.inProgress
    const activitiesById = new Map(
      [...fetchedActivities.todo, ...fetchedActivities.inProgress].map((activity) => [activity.id, activity]),
    )
    const ids = view === "todo" ? todoList : inProgressList
    return ids.flatMap((id) => activitiesById.get(id) ?? [])
  }, [fetchedActivities, todoList, inProgressList, todoListLoaded, view])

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
        <View className="mb-8 mt-10">
          <Text className="text-3xl font-bold tracking-tight text-gray-900">Your To-Do list</Text>
          <View className="mt-5 flex-row gap-2">
            <Pill
              label="To-do"
              active={view === "todo"}
              onPress={() => setView("todo")}
              accessibilityRole="button"
              accessibilityState={{ selected: view === "todo" }}
            />
            <Pill
              label="In progress"
              active={view === "in_progress"}
              onPress={() => setView("in_progress")}
              accessibilityRole="button"
              accessibilityState={{ selected: view === "in_progress" }}
            />
          </View>
        </View>
      }
      empty={
        view === "in_progress" ? (
          <Text className="text-center text-base text-gray-500">
            Nothing in progress yet. Open an activity and tap its first challenge to start it.
          </Text>
        ) : (
          <View className="items-center">
            <Text className="text-center text-base text-gray-500">
              Nothing here yet. Tap the list button on any activity to add it to your To-Do list.
            </Text>
            <View className="mt-8 w-full">
              <PrimaryButton label="Browse activities" onPress={() => router.push("/browse" as Href)} />
            </View>
          </View>
        )
      }
    />
  )
}
