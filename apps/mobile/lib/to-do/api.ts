import { UnauthenticatedError } from "@/lib/auth/errors"
import { authedFetch } from "@/lib/auth/fetch"
import { apiUrl } from "@/lib/config"
import type { Activity } from "@touchgrass/types"

export async function fetchTodoList(): Promise<string[]> {
  const response = await authedFetch(apiUrl("/profile"))

  if (response.status === 401) throw new UnauthenticatedError()
  if (!response.ok) {
    throw new Error(`Failed to load to-do list (${response.status})`)
  }
  const { profile } = (await response.json()) as { profile: { todoList: string[] } }
  return profile.todoList
}

export async function fetchTodoActivities(): Promise<Activity[]> {
  const response = await authedFetch(apiUrl("/profile/to-do"))

  if (response.status === 401) throw new UnauthenticatedError()
  if (!response.ok) {
    throw new Error(`Failed to load to-do activities (${response.status})`)
  }
  const { activities } = (await response.json()) as { activities: Activity[] }
  return activities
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
