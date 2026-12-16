import { UnauthenticatedError } from "@/lib/auth/errors"
import { authedFetch } from "@/lib/auth/fetch"
import { apiUrl } from "@/lib/config"

export type ChallengeAnswers = Record<string, string | boolean>

export class ChallengeAnswerError extends Error {
  constructor(
    readonly inputKey: string,
    message: string,
  ) {
    super(message)
  }
}

export class AttemptReplacedError extends Error {}

export type ActivityProgress = {
  attemptId: string | null
  status: "todo" | "in_progress" | "completed" | null
  submissions: { challengeKey: string; answers: ChallengeAnswers; completedAt: string }[]
}

export async function fetchProgress(activityId: string): Promise<ActivityProgress> {
  const response = await authedFetch(apiUrl(`/profile/activities/${encodeURIComponent(activityId)}/progress`))

  if (response.status === 401) throw new UnauthenticatedError()
  if (!response.ok) {
    throw new Error(`Failed to load progress (${response.status})`)
  }
  return (await response.json()) as ActivityProgress
}

type ErrorBody = { error?: string; code?: string; errors?: { path: (string | number)[]; message: string }[] }

export async function submitChallenge(
  activityId: string,
  challengeKey: string,
  attemptId: string,
  answers: ChallengeAnswers,
): Promise<ActivityProgress> {
  const response = await authedFetch(
    apiUrl(`/profile/activities/${encodeURIComponent(activityId)}/challenges/${encodeURIComponent(challengeKey)}`),
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ attemptId, answers }),
    },
  )

  if (response.status === 401) throw new UnauthenticatedError()
  if (response.ok) return (await response.json()) as ActivityProgress

  const body = (await response.json().catch(() => ({}))) as ErrorBody
  if (response.status === 409 && body.code === "attempt_replaced") throw new AttemptReplacedError(body.error)
  const [answerIssue] = body.errors ?? []
  if (response.status === 400 && answerIssue?.path[0] === "answers" && typeof answerIssue.path[1] === "string") {
    throw new ChallengeAnswerError(answerIssue.path[1], answerIssue.message)
  }
  throw new Error(body.error ?? `Failed to save challenge (${response.status})`)
}
