import { UnauthenticatedError } from "@/lib/auth/errors"
import { authedFetch } from "@/lib/auth/fetch"
import { apiUrl } from "@/lib/config"

export type Completion = { completedAt: string; answers: { label: string; value: string }[] }

export type CompletedActivity = { id: string; title: string; count: number; completions: Completion[] }

export async function fetchCompletedActivities(): Promise<CompletedActivity[]> {
  const response = await authedFetch(apiUrl("/profile/completions"))

  if (response.status === 401) throw new UnauthenticatedError()
  if (!response.ok) {
    throw new Error(`Failed to load completed activities (${response.status})`)
  }
  const { activities } = (await response.json()) as { activities: (Omit<CompletedActivity, "title"> & { title: string | null })[] }
  return activities.map((activity) => ({ ...activity, title: activity.title ?? "Completed activity" }))
}
