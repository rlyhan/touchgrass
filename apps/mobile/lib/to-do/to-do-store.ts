// A module-level store of the user's to-do and in-progress activity IDs, so every card on every screen
// shows the same state. Toggles, starts and resets update it immediately and roll back if the request fails.
import { useEffect, useSyncExternalStore } from "react"
import Toast from "react-native-toast-message"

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

let todoList: readonly string[] = []
let inProgressList: readonly string[] = []
let completedList: readonly string[] = []
let loadState: "idle" | "loading" | "loaded" = "idle"
// Bumped on logout so a request started for the previous user doesn't write into the store.
let clearCount = 0
// Bumped by every local mutation so an initial load that raced one is refetched instead of applied.
let mutationCount = 0
const pendingStarts = new Map<string, Promise<boolean>>()
const listeners = new Set<() => void>()

function notify() {
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function getTodoListSnapshot() {
  return todoList
}

function getInProgressListSnapshot() {
  return inProgressList
}

function getCompletedListSnapshot() {
  return completedList
}

function getTodoListLoadedSnapshot() {
  return loadState === "loaded"
}

function setTodoList(ids: readonly string[]) {
  todoList = ids
  notify()
}

function loadTodoListIfMissing() {
  if (loadState !== "idle") return
  loadState = "loading"
  const generation = clearCount
  const mutationsAtStart = mutationCount
  fetchActivityLists()
    .then((lists) => {
      if (generation !== clearCount) return
      if (mutationsAtStart !== mutationCount) {
        loadState = "idle"
        loadTodoListIfMissing()
        return
      }
      loadState = "loaded"
      inProgressList = lists.inProgressList
      completedList = lists.completedList
      setTodoList(lists.todoList)
    })
    .catch(() => {
      if (generation === clearCount) loadState = "idle"
    })
}

export function refreshTodoLists(): Promise<boolean> {
  const generation = clearCount
  const mutationsAtStart = mutationCount
  return fetchActivityLists()
    .then((lists) => {
      if (generation !== clearCount) return false
      if (mutationsAtStart !== mutationCount) return refreshTodoLists()
      inProgressList = lists.inProgressList
      completedList = lists.completedList
      setTodoList(lists.todoList)
      return true
    })
    .catch(() => false)
}

export async function toggleTodoListItem(activityId: string): Promise<void> {
  if (inProgressList.includes(activityId)) return
  mutationCount += 1
  const generation = clearCount
  const wasInList = todoList.includes(activityId)
  const withoutActivity = () => todoList.filter((id) => id !== activityId)

  setTodoList(wasInList ? withoutActivity() : [...todoList, activityId])
  try {
    const saved = wasInList ? await removeFromTodoList(activityId) : await addToTodoList(activityId)
    if (generation !== clearCount) return
    setTodoList(saved)
    Toast.show({ type: wasInList ? "info" : "success", text1: wasInList ? REMOVED_MESSAGE : ADDED_MESSAGE, visibilityTime: 3000 })
  } catch {
    if (generation !== clearCount) return
    setTodoList(wasInList ? [...todoList, activityId] : withoutActivity())
    Toast.show({ type: "error", text1: wasInList ? REMOVE_FAILED_MESSAGE : ADD_FAILED_MESSAGE, visibilityTime: 5000 })
  }
}

export async function startActivity(activityId: string): Promise<boolean> {
  if (inProgressList.includes(activityId)) return pendingStarts.get(activityId) ?? true
  const request: Promise<boolean> = performStart(activityId).finally(() => {
    if (pendingStarts.get(activityId) === request) pendingStarts.delete(activityId)
  })
  pendingStarts.set(activityId, request)
  return request
}

async function performStart(activityId: string): Promise<boolean> {
  mutationCount += 1
  const generation = clearCount
  const wasInTodoList = todoList.includes(activityId)
  const wasCompleted = completedList.includes(activityId)

  todoList = todoList.filter((id) => id !== activityId)
  inProgressList = [...inProgressList, activityId]
  completedList = completedList.filter((id) => id !== activityId)
  notify()
  try {
    const saved = await requestStartActivity(activityId)
    if (generation !== clearCount) return false
    // The activity was completed while the start was in flight; the stale response must not undo that.
    if (completedList.includes(activityId)) return true
    inProgressList = saved.inProgressList
    setTodoList(saved.todoList)
    return true
  } catch {
    if (generation !== clearCount) return false
    inProgressList = inProgressList.filter((id) => id !== activityId)
    if (wasCompleted && !completedList.includes(activityId)) completedList = [activityId, ...completedList]
    setTodoList(wasInTodoList && !todoList.includes(activityId) ? [...todoList, activityId] : todoList)
    Toast.show({ type: "error", text1: START_FAILED_MESSAGE, visibilityTime: 5000 })
    return false
  }
}

export async function resetActivity(activityId: string, attemptId: string): Promise<void> {
  if (!inProgressList.includes(activityId)) return
  mutationCount += 1
  const generation = clearCount

  inProgressList = inProgressList.filter((id) => id !== activityId)
  setTodoList(todoList.includes(activityId) ? todoList : [...todoList, activityId])
  try {
    const saved = await requestResetActivity(activityId, attemptId)
    if (generation !== clearCount) return
    if (!saved.reset) {
      const refreshed = await refreshTodoLists()
      if (generation !== clearCount) return
      if (refreshed) {
        Toast.show({ type: "info", text1: RESET_SKIPPED_MESSAGE, visibilityTime: 3000 })
        return
      }
      if (!inProgressList.includes(activityId)) inProgressList = [...inProgressList, activityId]
      setTodoList(todoList.filter((id) => id !== activityId))
      Toast.show({ type: "error", text1: RESET_FAILED_MESSAGE, visibilityTime: 5000 })
      return
    }
    inProgressList = saved.inProgressList
    setTodoList(saved.todoList)
    Toast.show({ type: "info", text1: RESET_MESSAGE, visibilityTime: 3000 })
  } catch {
    if (generation !== clearCount) return
    if (!inProgressList.includes(activityId)) inProgressList = [...inProgressList, activityId]
    setTodoList(todoList.filter((id) => id !== activityId))
    Toast.show({ type: "error", text1: RESET_FAILED_MESSAGE, visibilityTime: 5000 })
  }
}

// The server completes an activity when its last challenge is saved; this mirrors that locally.
export function markActivityCompleted(activityId: string): void {
  mutationCount += 1
  inProgressList = inProgressList.filter((id) => id !== activityId)
  completedList = [activityId, ...completedList.filter((id) => id !== activityId)]
  notify()
}

export function clearTodoStore(): void {
  clearCount += 1
  pendingStarts.clear()
  todoList = []
  inProgressList = []
  completedList = []
  loadState = "idle"
  notify()
}

export function useTodoList(): readonly string[] {
  useEffect(() => {
    loadTodoListIfMissing()
  }, [])
  return useSyncExternalStore(subscribe, getTodoListSnapshot, getTodoListSnapshot)
}

export function useInProgressList(): readonly string[] {
  useEffect(() => {
    loadTodoListIfMissing()
  }, [])
  return useSyncExternalStore(subscribe, getInProgressListSnapshot, getInProgressListSnapshot)
}

export function useCompletedList(): readonly string[] {
  useEffect(() => {
    loadTodoListIfMissing()
  }, [])
  return useSyncExternalStore(subscribe, getCompletedListSnapshot, getCompletedListSnapshot)
}

export function useTodoListLoaded(): boolean {
  return useSyncExternalStore(subscribe, getTodoListLoadedSnapshot, getTodoListLoadedSnapshot)
}
