import type { Request, Response } from "express"

import type { Activity } from "@touchgrass/types"

import { requireUser, type SessionDeps } from "../../auth/require-user.js"
import type { ActivityCompletion } from "../../db/queries.js"

export type GetCompletionsDeps = SessionDeps & {
  getActivityCompletions: (authUserId: string) => Promise<ActivityCompletion[] | null>
  getActivitiesByIds: (ids: string[]) => Promise<Activity[]>
}

// Only text answers are shown: confirm checkboxes and blank optional answers are left out.
function completionBody({ completedAt, submissions }: ActivityCompletion) {
  const answers = submissions.flatMap(({ label, value }) =>
    typeof value === "string" && value !== "" ? [{ label, value }] : [],
  )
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
    // The catalog can lose an activity (unpublished, re-keyed, or Sanity down), so fall back to the newest saved title.
    const activities = [...byActivity].map(([id, activityCompletions]) => ({
      id,
      title: catalog.find((candidate) => candidate.id === id)?.title
        ?? activityCompletions.find((completion) => completion.title)?.title
        ?? null,
      count: activityCompletions.length,
      completions: activityCompletions.map((completion) => completionBody(completion)),
    }))
    res.status(200).json({ activities })
  })
}
