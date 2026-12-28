import { router, type Href } from "expo-router"
import { useCallback, type Ref } from "react"
import { FlatList, Pressable, View, type FlatListProps } from "react-native"

import { ActivityCard } from "@/components/activities/activity-card"
import { useInProgressList, useTodoList, useToggleTodo } from "@/lib/to-do/to-do-store"
import type { Activity, MatchLabel } from "@touchgrass/types"

export type ListedActivity = Activity & {
  matchLabel?: MatchLabel
}

type Props = Omit<FlatListProps<ListedActivity>, "data" | "renderItem" | "keyExtractor"> & {
  activities: ListedActivity[]
  showTodoButton?: boolean
  ref?: Ref<FlatList<ListedActivity>>
}

function activityHref({ slug }: ListedActivity): Href {
  return `/activities/${slug}` as Href
}

const ItemSeparator = () => <View style={{ height: 16 }} />

export function ActivityList({ activities, showTodoButton = true, ref, ...listProps }: Props) {
  const todoList = useTodoList()
  const inProgressList = useInProgressList()
  const toggleTodo = useToggleTodo()
  const renderItem = useCallback(
    ({ item: activity }: { item: ListedActivity }) => (
      <Pressable
        onPress={() => router.push(activityHref(activity))}
        accessibilityRole="button"
        accessibilityLabel={`View details for ${activity.title}`}
      >
        <ActivityCard
          title={activity.title}
          imageUrl={activity.imageUrl}
          type={activity.type}
          field={activity.field}
          estimatedTime={activity.estimated_time}
          matchLabel={activity.matchLabel}
          inTodoList={todoList.includes(activity.id)}
          inProgress={inProgressList.includes(activity.id)}
          onTodoPress={showTodoButton ? () => toggleTodo(activity.id) : undefined}
        />
      </Pressable>
    ),
    [todoList, inProgressList, showTodoButton, toggleTodo],
  )

  return (
    <FlatList
      ref={ref}
      data={activities}
      keyExtractor={(activity) => activity.slug}
      renderItem={renderItem}
      extraData={todoList}
      ItemSeparatorComponent={ItemSeparator}
      initialNumToRender={5}
      contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 24, paddingBottom: 32 }}
      {...listProps}
    />
  )
}
