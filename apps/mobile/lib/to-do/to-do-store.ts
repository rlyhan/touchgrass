// The user's to-do, in-progress and completed activity IDs, held in the TanStack Query cache so every card
// on every screen shows the same state. Toggles, starts and resets update it immediately and roll back if the request fails.
import { useMutation, useQuery } from "@tanstack/react-query"
import { useCallback } from "react"
import Toast from "react-native-toast-message"

import { queryClient } from "@/lib/query-client"

import {
  addToTodoList,
  fetchActivityLists,
  removeFromTodoList,
  resetActivity as requestResetActivity,
  startActivity as requestStartActivity,
} from "./api"

const ADDED_MESSAGE = "Added to your To-Do list."
const REMOVED_MESSAGE = "Removed from your To-Do list."
const ADD_FAILED_MESSAGE = "There was an error adding this activity to your To-Do list. Please try again later."
const REMOVE_FAILED_MESSAGE = "There was an error removing this activity from your To-Do list. Please try again later."
const START_FAILED_MESSAGE = "There was an error starting this activity. Please try again later."
const RESET_MESSAGE = "Challenges ended. The activity is back on your To-Do list."
const RESET_SKIPPED_MESSAGE = "This activity has already been updated."
const RESET_FAILED_MESSAGE = "There was an error ending the challenges. Please try again later."

type ActivityLists = {
  todoList: readonly string[]
  inProgressList: readonly string[]
  completedList: readonly string[]
  // False when local edits were made before any server snapshot, so the lists hold only those edits.
  complete: boolean
}

const LISTS_KEY = ["activityLists"] as const
const EMPTY_IDS: readonly string[] = []
const EMPTY_LISTS: ActivityLists = { todoList: EMPTY_IDS, inProgressList: EMPTY_IDS, completedList: EMPTY_IDS, complete: false }

// Bumped on logout so a request started for the previous user doesn't write into the cache.
let clearCount = 0
// Shared so a second screen starting the same activity waits for the first request's result.
const pendingStarts = new Map<string, Promise<boolean>>()

function getLists(): ActivityLists {
  return queryClient.getQueryData<ActivityLists>(LISTS_KEY) ?? EMPTY_LISTS
}

async function loadLists(): Promise<ActivityLists> {
  return { ...(await fetchActivityLists()), complete: true }
}

function setLists(changes: Partial<Omit<ActivityLists, "complete">>) {
  queryClient.setQueryData<ActivityLists>(LISTS_KEY, { ...getLists(), ...changes })
}

// A load in flight would overwrite a local change with lists from before it, so it is cancelled and,
// once the change settles, refetched. Returns whether a load was cancelled.
async function cancelListsLoad(): Promise<boolean> {
  const loading = queryClient.isFetching({ queryKey: LISTS_KEY }) > 0
  await queryClient.cancelQueries({ queryKey: LISTS_KEY })
  return loading
}

function refetchIfLoadCancelled(context: { cancelledLoad: boolean } | undefined) {
  if (context?.cancelledLoad || !getLists().complete) void queryClient.invalidateQueries({ queryKey: LISTS_KEY })
}

export async function refreshTodoLists(): Promise<boolean> {
  const generation = clearCount
  try {
    await queryClient.fetchQuery({ queryKey: LISTS_KEY, queryFn: loadLists, staleTime: 0 })
    return generation === clearCount
  } catch {
    return false
  }
}

type ToggleVariables = { activityId: string; wasInList: boolean }

export function useToggleTodo(): (activityId: string) => void {
  const { mutate } = useMutation(
    {
      mutationFn: ({ activityId, wasInList }: ToggleVariables) =>
        wasInList ? removeFromTodoList(activityId) : addToTodoList(activityId),
      onMutate: async ({ activityId, wasInList }) => {
        const generation = clearCount
        const cancelledLoad = await cancelListsLoad()
        if (generation !== clearCount) return { generation, cancelledLoad: false }
        const { todoList } = getLists()
        setLists({ todoList: wasInList ? todoList.filter((id) => id !== activityId) : [...todoList, activityId] })
        return { generation, cancelledLoad }
      },
      onSuccess: (saved, { wasInList }, context) => {
        if (context.generation !== clearCount) return
        setLists({ todoList: saved })
        Toast.show({ type: wasInList ? "info" : "success", text1: wasInList ? REMOVED_MESSAGE : ADDED_MESSAGE, visibilityTime: 3000 })
      },
      onError: (_error, { activityId, wasInList }, context) => {
        if (context?.generation !== clearCount) return
        const { todoList } = getLists()
        setLists({ todoList: wasInList ? [...todoList, activityId] : todoList.filter((id) => id !== activityId) })
        Toast.show({ type: "error", text1: wasInList ? REMOVE_FAILED_MESSAGE : ADD_FAILED_MESSAGE, visibilityTime: 5000 })
      },
      onSettled: (_data, _error, _variables, context) => refetchIfLoadCancelled(context),
    },
    queryClient,
  )

  return useCallback(
    (activityId: string) => {
      const { todoList, inProgressList } = getLists()
      if (inProgressList.includes(activityId)) return
      mutate({ activityId, wasInList: todoList.includes(activityId) })
    },
    [mutate],
  )
}

export function useStartActivity(): { startActivity: (activityId: string) => Promise<boolean>; isStarting: boolean } {
  const { mutateAsync, isPending } = useMutation(
    {
      mutationFn: (activityId: string) => requestStartActivity(activityId),
      onMutate: async (activityId) => {
        const generation = clearCount
        const cancelledLoad = await cancelListsLoad()
        if (generation !== clearCount) return { generation, cancelledLoad: false }
        const { todoList, inProgressList, completedList } = getLists()
        setLists({
          todoList: todoList.filter((id) => id !== activityId),
          inProgressList: [...inProgressList, activityId],
          completedList: completedList.filter((id) => id !== activityId),
        })
        return {
          generation,
          cancelledLoad,
          wasInTodoList: todoList.includes(activityId),
          wasCompleted: completedList.includes(activityId),
        }
      },
      onSuccess: (saved, activityId, context) => {
        if (context.generation !== clearCount) return
        // The activity was completed while the start was in flight; the stale response must not undo that.
        if (getLists().completedList.includes(activityId)) return
        setLists({ todoList: saved.todoList, inProgressList: saved.inProgressList })
      },
      onError: (_error, activityId, context) => {
        if (!context || context.generation !== clearCount) return
        const { todoList, inProgressList, completedList } = getLists()
        setLists({
          inProgressList: inProgressList.filter((id) => id !== activityId),
          completedList:
            context.wasCompleted && !completedList.includes(activityId) ? [activityId, ...completedList] : completedList,
          todoList: context.wasInTodoList && !todoList.includes(activityId) ? [...todoList, activityId] : todoList,
        })
        Toast.show({ type: "error", text1: START_FAILED_MESSAGE, visibilityTime: 5000 })
      },
      onSettled: (_data, _error, _variables, context) => refetchIfLoadCancelled(context),
    },
    queryClient,
  )

  const startActivity = useCallback(
    async (activityId: string) => {
      const pending = pendingStarts.get(activityId)
      if (pending) return pending
      if (getLists().inProgressList.includes(activityId)) return true
      const generation = clearCount
      const request = mutateAsync(activityId)
        .then(() => generation === clearCount)
        .catch(() => false)
        .finally(() => {
          if (pendingStarts.get(activityId) === request) pendingStarts.delete(activityId)
        })
      pendingStarts.set(activityId, request)
      return request
    },
    [mutateAsync],
  )

  return { startActivity, isStarting: isPending }
}

function restoreInProgress(activityId: string) {
  const { todoList, inProgressList } = getLists()
  setLists({
    inProgressList: inProgressList.includes(activityId) ? inProgressList : [...inProgressList, activityId],
    todoList: todoList.filter((id) => id !== activityId),
  })
}

type ResetVariables = { activityId: string; attemptId: string }

export function useResetActivity(): (activityId: string, attemptId: string) => Promise<void> {
  const { mutateAsync } = useMutation(
    {
      mutationFn: ({ activityId, attemptId }: ResetVariables) => requestResetActivity(activityId, attemptId),
      onMutate: async ({ activityId }) => {
        const generation = clearCount
        const cancelledLoad = await cancelListsLoad()
        if (generation !== clearCount) return { generation, cancelledLoad: false }
        const { todoList, inProgressList } = getLists()
        setLists({
          inProgressList: inProgressList.filter((id) => id !== activityId),
          todoList: todoList.includes(activityId) ? todoList : [...todoList, activityId],
        })
        return { generation, cancelledLoad }
      },
      onSuccess: async (saved, { activityId }, context) => {
        if (context.generation !== clearCount) return
        if (!saved.reset) {
          const refreshed = await refreshTodoLists()
          if (context.generation !== clearCount) return
          if (refreshed) {
            Toast.show({ type: "info", text1: RESET_SKIPPED_MESSAGE, visibilityTime: 3000 })
            return
          }
          restoreInProgress(activityId)
          Toast.show({ type: "error", text1: RESET_FAILED_MESSAGE, visibilityTime: 5000 })
          return
        }
        setLists({ todoList: saved.todoList, inProgressList: saved.inProgressList })
        Toast.show({ type: "info", text1: RESET_MESSAGE, visibilityTime: 3000 })
      },
      onError: (_error, { activityId }, context) => {
        if (context?.generation !== clearCount) return
        restoreInProgress(activityId)
        Toast.show({ type: "error", text1: RESET_FAILED_MESSAGE, visibilityTime: 5000 })
      },
      onSettled: (_data, _error, _variables, context) => refetchIfLoadCancelled(context),
    },
    queryClient,
  )

  return useCallback(
    async (activityId: string, attemptId: string) => {
      if (!getLists().inProgressList.includes(activityId)) return
      await mutateAsync({ activityId, attemptId }).catch(() => {})
    },
    [mutateAsync],
  )
}

// The server completes an activity when its last challenge is saved; this mirrors that locally.
export function markActivityCompleted(activityId: string): void {
  const generation = clearCount
  void cancelListsLoad().then((cancelledLoad) => {
    if (generation !== clearCount) return
    const { inProgressList, completedList } = getLists()
    setLists({
      inProgressList: inProgressList.filter((id) => id !== activityId),
      completedList: [activityId, ...completedList.filter((id) => id !== activityId)],
    })
    refetchIfLoadCancelled({ cancelledLoad })
  })
}

export function clearTodoStore(): void {
  clearCount += 1
  pendingStarts.clear()
  // reset() cancels an in-flight load and empties the cache without refetching for screens still mounted.
  queryClient.getQueryCache().find({ queryKey: LISTS_KEY })?.reset()
}

const selectTodoList = (lists: ActivityLists) => lists.todoList
const selectInProgressList = (lists: ActivityLists) => lists.inProgressList
const selectCompletedList = (lists: ActivityLists) => lists.completedList
const selectComplete = (lists: ActivityLists) => lists.complete

function useActivityLists<T>(select: (lists: ActivityLists) => T) {
  return useQuery({ queryKey: LISTS_KEY, queryFn: loadLists, select }, queryClient)
}

export function useTodoList(): readonly string[] {
  return useActivityLists(selectTodoList).data ?? EMPTY_IDS
}

export function useInProgressList(): readonly string[] {
  return useActivityLists(selectInProgressList).data ?? EMPTY_IDS
}

export function useCompletedList(): readonly string[] {
  return useActivityLists(selectCompletedList).data ?? EMPTY_IDS
}

export function useTodoListLoaded(): boolean {
  return useActivityLists(selectComplete).data ?? false
}
