// A module-level store of the user's to-do activity IDs, so every card on every screen shows the same
// added state. Toggles update it immediately and roll back if the request fails.
import { useEffect, useSyncExternalStore } from "react"
import Toast from "react-native-toast-message"

import { addToTodoList, fetchTodoList, removeFromTodoList } from "./api"

const ADDED_MESSAGE = "Added to your To-Do list."
const REMOVED_MESSAGE = "Removed from your To-Do list."
const ADD_FAILED_MESSAGE = "There was an error adding this activity to your To-Do list. Please try again later."
const REMOVE_FAILED_MESSAGE = "There was an error removing this activity from your To-Do list. Please try again later."

let todoList: readonly string[] = []
let loadState: "idle" | "loading" | "loaded" = "idle"
// Bumped on logout so a request started for the previous user doesn't write into the store.
let clearCount = 0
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
  fetchTodoList()
    .then((ids) => {
      if (generation !== clearCount) return
      loadState = "loaded"
      setTodoList(ids)
    })
    .catch(() => {
      if (generation === clearCount) loadState = "idle"
    })
}

export async function toggleTodoListItem(activityId: string): Promise<void> {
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

export function clearTodoStore(): void {
  clearCount += 1
  todoList = []
  loadState = "idle"
  notify()
}

export function useTodoList(): readonly string[] {
  useEffect(() => {
    loadTodoListIfMissing()
  }, [])
  return useSyncExternalStore(subscribe, getTodoListSnapshot, getTodoListSnapshot)
}

export function useTodoListLoaded(): boolean {
  return useSyncExternalStore(subscribe, getTodoListLoadedSnapshot, getTodoListLoadedSnapshot)
}
