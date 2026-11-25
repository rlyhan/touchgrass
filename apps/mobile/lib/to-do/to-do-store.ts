// A module-level store of the user's to-do activity IDs, so every card on every screen shows the same
// added state. Toggles update it immediately and roll back if the request fails.
import { useEffect, useSyncExternalStore } from "react"

import { addToTodoList, fetchTodoList, removeFromTodoList } from "./api"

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
    if (generation === clearCount) setTodoList(saved)
  } catch {
    if (generation === clearCount) setTodoList(wasInList ? [...todoList, activityId] : withoutActivity())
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
