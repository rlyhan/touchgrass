import type { Request, Response } from "express"

import type { Activity } from "@touchgrass/types"

import { requireUser, type SessionDeps } from "../../auth/require-user.js"
import type { ActivityCompletion } from "../../db/queries.js"

export type GetCompletionsDeps = SessionDeps & {
  getActivityCompletions: (authUserId: string) => Promise<ActivityCompletion[] | null>
  getActivitiesByIds: (ids: string[]) => Promise<Activity[]>
}

// Only text answers are shown: confirm checkboxes and blank optional answers are left out.
function completionBody(activity: Activity, { completedAt, submissions }: ActivityCompletion) {
  const answers = (activity.challenges ?? []).flatMap((challenge) => {
    const submission = submissions[challenge.key]
    if (!submission) return []
    return challenge.inputs.flatMap(({ key, label }) => {
      const answer = submission.answers[key]
      return typeof answer === "string" && answer !== "" ? [{ label, value: answer }] : []
    })
  })
  return { completedAt, answers }
}

export function getCompletionsHandler({ getActivityCompletions, getActivitiesByIds, getSessionUserId }: GetCompletionsDeps) {
  return requireUser(getSessionUserId, async (_req: Request, res: Response, authUserId: string) => {
    const completions = await getActivityCompletions(authUserId)
    if (!completions) {
      res.status(404).json({ error: "Profile not found" })
      return
    }

    // Completions arrive newest first, so each activity's first appearance sets its position.
    const byActivity = new Map<string, ActivityCompletion[]>()
    for (const completion of completions) {
      byActivity.set(completion.activityId, [...(byActivity.get(completion.activityId) ?? []), completion])
    }
    const catalog = await getActivitiesByIds([...byActivity.keys()])
    const activities = [...byActivity].flatMap(([id, activityCompletions]) => {
      const activity = catalog.find((candidate) => candidate.id === id)
      if (!activity) return []
      return [{
        id,
        title: activity.title,
        count: activityCompletions.length,
        completions: activityCompletions.map((completion) => completionBody(activity, completion)),
      }]
    })
    res.status(200).json({ activities })
  })
}
