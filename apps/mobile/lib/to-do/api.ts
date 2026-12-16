import { UnauthenticatedError } from "@/lib/auth/errors"
import { authedFetch } from "@/lib/auth/fetch"
import { apiUrl } from "@/lib/config"
import type { Activity } from "@touchgrass/types"

export type ActivityLists = {
  todoList: string[]
  inProgressList: string[]
}

export type SavedActivityLists = ActivityLists & {
  completedList: string[]
}

export async function fetchActivityLists(): Promise<SavedActivityLists> {
  const response = await authedFetch(apiUrl("/profile"))

  if (response.status === 401) throw new UnauthenticatedError()
  if (!response.ok) {
    throw new Error(`Failed to load to-do list (${response.status})`)
  }
  const { profile } = (await response.json()) as {
    profile: { todoList: string[]; inProgressList?: string[]; completedList?: string[] }
  }
  return {
    todoList: profile.todoList,
    inProgressList: profile.inProgressList ?? [],
    completedList: profile.completedList ?? [],
  }
}

export async function startActivity(activityId: string): Promise<ActivityLists> {
  const response = await authedFetch(
    apiUrl(`/profile/activities/${encodeURIComponent(activityId)}/start`),
    { method: "POST" },
  )

  if (response.status === 401) throw new UnauthenticatedError()
  if (!response.ok) {
    throw new Error(`Failed to start activity (${response.status})`)
  }
  return (await response.json()) as ActivityLists
}

export type ListedActivities = {
  todo: Activity[]
  inProgress: Activity[]
  completed: Activity[]
}

export async function fetchTodoActivities(): Promise<ListedActivities> {
  const response = await authedFetch(apiUrl("/profile/to-do"))

  if (response.status === 401) throw new UnauthenticatedError()
  if (!response.ok) {
    throw new Error(`Failed to load to-do activities (${response.status})`)
  }
  const { activities, inProgressActivities, completedActivities } = (await response.json()) as {
    activities: Activity[]
    inProgressActivities?: Activity[]
    completedActivities?: Activity[]
  }
  return { todo: activities, inProgress: inProgressActivities ?? [], completed: completedActivities ?? [] }
}

export async function addToTodoList(activityId: string): Promise<string[]> {
  return sendTodoListUpdate("PUT", activityId)
}

export async function removeFromTodoList(activityId: string): Promise<string[]> {
  return sendTodoListUpdate("DELETE", activityId)
}

async function sendTodoListUpdate(method: "PUT" | "DELETE", activityId: string): Promise<string[]> {
  const response = await authedFetch(
    apiUrl(`/profile/to-do/${encodeURIComponent(activityId)}`),
    { method },
  )

  if (response.status === 401) throw new UnauthenticatedError()
  if (!response.ok) {
    throw new Error(`Failed to update to-do list (${response.status})`)
  }
  const { todoList } = (await response.json()) as { todoList: string[] }
  return todoList
}

export async function resetActivity(activityId: string, attemptId: string): Promise<ActivityLists & { reset: boolean }> {
  const response = await authedFetch(
    apiUrl(`/profile/activities/${encodeURIComponent(activityId)}/reset`),
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ attemptId }),
    },
  )

  if (response.status === 401) throw new UnauthenticatedError()
  if (!response.ok) {
    throw new Error(`Failed to end challenges (${response.status})`)
  }
  return (await response.json()) as ActivityLists & { reset: boolean }
}
