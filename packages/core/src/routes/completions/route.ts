import type { Request, Response } from "express"

import type { Activity } from "@touchgrass/types"

import { requireUser, type SessionDeps } from "../../auth/require-user.js"
import type { ActivityCompletion } from "../../db/queries.js"

export type GetCompletionsDeps = SessionDeps & {
  getActivityCompletions: (authUserId: string) => Promise<ActivityCompletion[] | null>
  getActivitiesByIds: (ids: string[]) => Promise<Activity[]>
}

export function getCompletionsHandler({ getActivityCompletions, getActivitiesByIds, getSessionUserId }: GetCompletionsDeps) {
  return requireUser(getSessionUserId, async (_req: Request, res: Response, authUserId: string) => {
    const completions = await getActivityCompletions(authUserId)
    if (!completions) {
      res.status(404).json({ error: "Profile not found" })
      return
    }

    // Completions arrive newest first, so each activity's first appearance sets its position.
    const counts = new Map<string, number>()
    for (const { activityId } of completions) {
      counts.set(activityId, (counts.get(activityId) ?? 0) + 1)
    }
    const catalog = await getActivitiesByIds([...counts.keys()])
    const activities = [...counts].flatMap(([id, count]) => {
      const activity = catalog.find((candidate) => candidate.id === id)
      return activity ? [{ id, title: activity.title, count }] : []
    })
    res.status(200).json({ activities })
  })
}
