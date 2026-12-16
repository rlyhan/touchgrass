import type { Request, Response } from "express"

import type { Activity } from "@touchgrass/types"

import { requireUser, type SessionDeps } from "../../auth/require-user.js"
import type { ProfileLookupDeps } from "../../db/queries.js"
import type { Profile } from "../../db/schema/index.js"
import { activityIdSchema, resetActivityBodySchema } from "./schema.js"

type GetActivitiesByIds = (ids: string[]) => Promise<Activity[]>
type UpdateTodo = (authUserId: string, activityId: string) => Promise<Profile | null>

export type GetTodoDeps = SessionDeps &
  ProfileLookupDeps & {
    getActivitiesByIds: GetActivitiesByIds
  }

export function getTodoHandler({ getProfileByAuthUserId, getSessionUserId, getActivitiesByIds }: GetTodoDeps) {
  return requireUser(getSessionUserId, async (_req: Request, res: Response, authUserId: string) => {
    const profile = await getProfileByAuthUserId(authUserId)
    if (!profile) {
      res.status(404).json({ error: "Profile not found" })
      return
    }

    const activities = await getActivitiesByIds([
      ...profile.todoList,
      ...profile.inProgressList,
      ...profile.completedList,
    ])
    const inList = (ids: string[]) => ids.flatMap((id) => activities.find((activity) => activity.id === id) ?? [])
    res.status(200).json({
      activities: inList(profile.todoList),
      inProgressActivities: inList(profile.inProgressList),
      completedActivities: inList(profile.completedList),
    })
  })
}

export type AddTodoDeps = SessionDeps & {
  getActivitiesByIds: GetActivitiesByIds
  addToTodoList: UpdateTodo
}

export function addTodoHandler({ addToTodoList, getSessionUserId, getActivitiesByIds }: AddTodoDeps) {
  return requireUser<Request<{ activityId: string }>>(getSessionUserId, async (req, res, authUserId) => {
    const parsedId = activityIdSchema.safeParse(req.params.activityId)
    if (!parsedId.success) {
      res.status(400).json({
        errors: parsedId.error.issues.map(({ path, message }) => ({ path, message })),
      })
      return
    }

    const [activity] = await getActivitiesByIds([parsedId.data])
    if (!activity) {
      res.status(404).json({ error: "Activity not found" })
      return
    }

    const profile = await addToTodoList(authUserId, parsedId.data)
    if (!profile) {
      res.status(404).json({ error: "Profile not found" })
      return
    }
    res.status(200).json({ todoList: profile.todoList })
  })
}

export type RemoveTodoDeps = SessionDeps & {
  removeFromTodoList: UpdateTodo
}

export function removeTodoHandler({ removeFromTodoList, getSessionUserId }: RemoveTodoDeps) {
  return requireUser<Request<{ activityId: string }>>(getSessionUserId, async (req, res, authUserId) => {
    const parsedId = activityIdSchema.safeParse(req.params.activityId)
    if (!parsedId.success) {
      res.status(400).json({
        errors: parsedId.error.issues.map(({ path, message }) => ({ path, message })),
      })
      return
    }

    const profile = await removeFromTodoList(authUserId, parsedId.data)
    if (!profile) {
      res.status(404).json({ error: "Profile not found" })
      return
    }
    if (profile.inProgressList.includes(parsedId.data)) {
      res.status(409).json({ error: "End the challenges before removing this activity" })
      return
    }
    res.status(200).json({ todoList: profile.todoList })
  })
}

export type StartActivityDeps = SessionDeps & {
  getActivitiesByIds: GetActivitiesByIds
  startActivity: UpdateTodo
}

export function startActivityHandler({ startActivity, getSessionUserId, getActivitiesByIds }: StartActivityDeps) {
  return requireUser<Request<{ activityId: string }>>(getSessionUserId, async (req, res, authUserId) => {
    const parsedId = activityIdSchema.safeParse(req.params.activityId)
    if (!parsedId.success) {
      res.status(400).json({
        errors: parsedId.error.issues.map(({ path, message }) => ({ path, message })),
      })
      return
    }

    const [activity] = await getActivitiesByIds([parsedId.data])
    if (!activity) {
      res.status(404).json({ error: "Activity not found" })
      return
    }

    const profile = await startActivity(authUserId, parsedId.data)
    if (!profile) {
      res.status(404).json({ error: "Profile not found" })
      return
    }
    res.status(200).json({ todoList: profile.todoList, inProgressList: profile.inProgressList })
  })
}

export type ResetActivityDeps = SessionDeps & {
  resetActivity: (authUserId: string, activityId: string, attemptId: string) => Promise<{ profile: Profile; reset: boolean } | null>
}

export function resetActivityHandler({ resetActivity, getSessionUserId }: ResetActivityDeps) {
  return requireUser<Request<{ activityId: string }>>(getSessionUserId, async (req, res, authUserId) => {
    const parsedId = activityIdSchema.safeParse(req.params.activityId)
    if (!parsedId.success) {
      res.status(400).json({
        errors: parsedId.error.issues.map(({ path, message }) => ({ path, message })),
      })
      return
    }

    const parsedBody = resetActivityBodySchema.safeParse(req.body)
    if (!parsedBody.success) {
      res.status(400).json({
        errors: parsedBody.error.issues.map(({ path, message }) => ({ path, message })),
      })
      return
    }

    const result = await resetActivity(authUserId, parsedId.data, parsedBody.data.attemptId)
    if (!result) {
      res.status(404).json({ error: "Profile not found" })
      return
    }
    res.status(200).json({
      todoList: result.profile.todoList,
      inProgressList: result.profile.inProgressList,
      reset: result.reset,
    })
  })
}
