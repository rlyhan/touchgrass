import type { Request, Response } from "express"

import type { Activity } from "@touchgrass/types"

import { requireUser, type SessionDeps } from "../../auth/require-user.js"
import type { ActivityProgress, CompleteActivityOutcome } from "../../db/queries.js"
import type { ChallengeAnswers } from "../../db/schema/index.js"
import { activityIdSchema } from "../to-do/schema.js"
import { challengeKeySchema, challengeSubmissionSchema } from "./schema.js"

const ATTEMPT_REPLACED = { error: "The activity was restarted since this challenge was opened", code: "attempt_replaced" }

type GetActivityProgress = (authUserId: string, activityId: string) => Promise<ActivityProgress | null>

function progressBody({ attemptId, status, submissions }: ActivityProgress) {
  return { attemptId, status, submissions }
}

export type GetProgressDeps = SessionDeps & {
  getActivityProgress: GetActivityProgress
}

export function getProgressHandler({ getActivityProgress, getSessionUserId }: GetProgressDeps) {
  return requireUser<Request<{ activityId: string }>>(getSessionUserId, async (req, res: Response, authUserId) => {
    const parsedId = activityIdSchema.safeParse(req.params.activityId)
    if (!parsedId.success) {
      res.status(400).json({
        errors: parsedId.error.issues.map(({ path, message }) => ({ path, message })),
      })
      return
    }

    const progress = await getActivityProgress(authUserId, parsedId.data)
    if (!progress) {
      res.status(404).json({ error: "Profile not found" })
      return
    }
    res.status(200).json(progressBody(progress))
  })
}

export type SubmitChallengeDeps = SessionDeps & {
  getActivitiesByIds: (ids: string[]) => Promise<Activity[]>
  getActivityProgress: GetActivityProgress
  saveChallengeSubmission: (userActivityId: string, attemptId: string, challengeKey: string, answers: ChallengeAnswers) => Promise<boolean>
  completeActivity: (userActivityId: string, attemptId: string, challenges: NonNullable<Activity["challenges"]>) => Promise<CompleteActivityOutcome>
}

export function submitChallengeHandler({
  getActivitiesByIds,
  getActivityProgress,
  saveChallengeSubmission,
  completeActivity,
  getSessionUserId,
}: SubmitChallengeDeps) {
  return requireUser<Request<{ activityId: string; challengeKey: string }>>(
    getSessionUserId,
    async (req, res: Response, authUserId) => {
      const parsedId = activityIdSchema.safeParse(req.params.activityId)
      const parsedKey = challengeKeySchema.safeParse(req.params.challengeKey)
      if (!parsedId.success || !parsedKey.success) {
        const issues = [...(parsedId.error?.issues ?? []), ...(parsedKey.error?.issues ?? [])]
        res.status(400).json({ errors: issues.map(({ path, message }) => ({ path, message })) })
        return
      }

      const [activity] = await getActivitiesByIds([parsedId.data])
      const challenges = activity?.challenges ?? []
      const index = challenges.findIndex((challenge) => challenge.key === parsedKey.data)
      const challenge = challenges[index]
      if (!challenge) {
        res.status(404).json({ error: "Challenge not found" })
        return
      }

      const parsedBody = challengeSubmissionSchema(challenge).safeParse(req.body)
      if (!parsedBody.success) {
        res.status(400).json({
          errors: parsedBody.error.issues.map(({ path, message }) => ({ path, message })),
        })
        return
      }

      const progress = await getActivityProgress(authUserId, parsedId.data)
      if (!progress) {
        res.status(404).json({ error: "Profile not found" })
        return
      }
      if (progress.attemptId !== parsedBody.data.attemptId) {
        res.status(409).json(ATTEMPT_REPLACED)
        return
      }
      if (progress.status !== "in_progress" || !progress.userActivityId || !progress.attemptId) {
        res.status(409).json({ error: "Start the activity before completing its challenges" })
        return
      }
      const completedKeys = new Set(progress.submissions.map((submission) => submission.challengeKey))
      if (challenges.slice(0, index).some(({ key }) => !completedKeys.has(key))) {
        res.status(409).json({ error: "Complete the earlier challenges first" })
        return
      }

      const { userActivityId, attemptId } = progress
      const answers = parsedBody.data.answers as ChallengeAnswers
      const saved = await saveChallengeSubmission(userActivityId, attemptId, parsedKey.data, answers)
      if (!saved) {
        res.status(409).json(ATTEMPT_REPLACED)
        return
      }
      completedKeys.add(parsedKey.data)
      if (challenges.every(({ key }) => completedKeys.has(key))) {
        const outcome = await completeActivity(userActivityId, attemptId, challenges)
        if (outcome === "replaced") {
          res.status(409).json(ATTEMPT_REPLACED)
          return
        }
      }
      const latest = await getActivityProgress(authUserId, parsedId.data)
      res.status(200).json(progressBody(latest ?? progress))
    },
  )
}
