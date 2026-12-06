import { and, desc, eq, getTableColumns, inArray, sql } from "drizzle-orm"

import { bfasScoresSchema } from "./validation.js"
import { db } from "./client.js"
import {
  type ChallengeAnswers,
  challengeSubmissions,
  type NewProfile,
  type Profile,
  type UpdateProfile,
  profiles,
  userActivities,
} from "./schema/index.js"

export type ProfileLookupDeps = {
  getProfileByAuthUserId: (authUserId: string) => Promise<Profile | null>
}

// jsonb columns are typed via Drizzle's .$type<T>() at compile time only, so
// every read and write goes through Zod here to guarantee the row matches the
// shape downstream code expects.
function parsePersonality(profile: Profile): Profile {
  return { ...profile, personality: bfasScoresSchema.parse(profile.personality) }
}

// The to-do list lives in user_activities; profiles.todo_list is no longer read or written.
// Written as plain SQL because Drizzle leaves column names unqualified in single-table
// queries, which would make "id" resolve to user_activities.id inside the subquery.
const profileColumns = {
  ...getTableColumns(profiles),
  todoList: sql<string[]>`coalesce((
    select array_agg(ua.activity_id order by ua.added_at, ua.id)
    from user_activities ua
    where ua.profile_id = "profiles"."id" and ua.status = 'todo'
  ), array[]::text[])`,
  inProgressList: sql<string[]>`coalesce((
    select array_agg(ua.activity_id order by ua.started_at, ua.id)
    from user_activities ua
    where ua.profile_id = "profiles"."id" and ua.status = 'in_progress'
  ), array[]::text[])`,
  // An activity can be completed more than once, so each appears once, most recently completed first.
  // Activities that have been started again (or are back on the to-do list) are left out.
  completedList: sql<string[]>`coalesce((
    select array_agg(c.activity_id order by c.last_completed_at desc)
    from (
      select ua.activity_id, max(ua.completed_at) as last_completed_at
      from user_activities ua
      where ua.profile_id = "profiles"."id" and ua.status = 'completed'
        and not exists (
          select 1 from user_activities open_ua
          where open_ua.profile_id = ua.profile_id
            and open_ua.activity_id = ua.activity_id
            and open_ua.status <> 'completed'
        )
      group by ua.activity_id
    ) c
  ), array[]::text[])`,
}

export async function insertProfile(newProfile: NewProfile): Promise<Profile> {
  const personality = bfasScoresSchema.parse(newProfile.personality)
  const [created] = await db
    .insert(profiles)
    .values({ ...newProfile, personality })
    .returning(profileColumns)
  if (!created) {
    throw new Error("Insert returned no rows")
  }
  return parsePersonality(created)
}

export async function getProfileByAuthUserId(
  authUserId: string,
): Promise<Profile | null> {
  const [profile] = await db
    .select(profileColumns)
    .from(profiles)
    .where(eq(profiles.authUserId, authUserId))
    .limit(1)
  return profile ? parsePersonality(profile) : null
}

export async function updateProfileByAuthUserId(
  authUserId: string, updates: UpdateProfile
): Promise<Profile | null> {
  const [updatedProfile] = await db
    .update(profiles)
    .set({
      ...updates,
      personality: updates.personality ? bfasScoresSchema.parse(updates.personality) : undefined
    })
    .where(eq(profiles.authUserId, authUserId))
    .returning(profileColumns)
  return updatedProfile ? parsePersonality(updatedProfile) : null
}

export async function addToTodoList(
  authUserId: string, activityId: string
): Promise<Profile | null> {
  const [profile] = await db
    .select({ id: profiles.id })
    .from(profiles)
    .where(eq(profiles.authUserId, authUserId))
    .limit(1)
  if (!profile) return null

  await db
    .insert(userActivities)
    .values({ profileId: profile.id, activityId })
    .onConflictDoNothing({
      target: [userActivities.profileId, userActivities.activityId],
      where: sql`${userActivities.status} <> 'completed'`,
    })
  return getProfileByAuthUserId(authUserId)
}

export async function removeFromTodoList(
  authUserId: string, activityId: string
): Promise<Profile | null> {
  await db.delete(userActivities).where(
    and(
      eq(userActivities.activityId, activityId),
      eq(userActivities.status, "todo"),
      inArray(
        userActivities.profileId,
        db.select({ id: profiles.id }).from(profiles).where(eq(profiles.authUserId, authUserId)),
      ),
    ),
  )
  return getProfileByAuthUserId(authUserId)
}

export async function startActivity(
  authUserId: string, activityId: string
): Promise<Profile | null> {
  const [profile] = await db
    .select({ id: profiles.id })
    .from(profiles)
    .where(eq(profiles.authUserId, authUserId))
    .limit(1)
  if (!profile) return null

  await db
    .insert(userActivities)
    .values({ profileId: profile.id, activityId, status: "in_progress", startedAt: new Date() })
    .onConflictDoUpdate({
      target: [userActivities.profileId, userActivities.activityId],
      targetWhere: sql`${userActivities.status} <> 'completed'`,
      set: { status: "in_progress", startedAt: sql`coalesce(${userActivities.startedAt}, now())` },
    })
  return getProfileByAuthUserId(authUserId)
}

export async function resetActivity(
  authUserId: string, activityId: string
): Promise<Profile | null> {
  const ownedInProgress = and(
    eq(userActivities.activityId, activityId),
    eq(userActivities.status, "in_progress"),
    inArray(
      userActivities.profileId,
      db.select({ id: profiles.id }).from(profiles).where(eq(profiles.authUserId, authUserId)),
    ),
  )
  // Submissions go first because the update below takes the row out of in_progress.
  await db.batch([
    db
      .delete(challengeSubmissions)
      .where(
        inArray(
          challengeSubmissions.userActivityId,
          db.select({ id: userActivities.id }).from(userActivities).where(ownedInProgress),
        ),
      ),
    db.update(userActivities).set({ status: "todo", startedAt: null }).where(ownedInProgress),
  ])
  return getProfileByAuthUserId(authUserId)
}

export type ActivityProgress = {
  userActivityId: string | null
  status: "todo" | "in_progress" | "completed" | null
  submissions: { challengeKey: string; answers: ChallengeAnswers; completedAt: Date }[]
}

export async function getActivityProgress(
  authUserId: string, activityId: string
): Promise<ActivityProgress | null> {
  const [profile] = await db
    .select({ id: profiles.id })
    .from(profiles)
    .where(eq(profiles.authUserId, authUserId))
    .limit(1)
  if (!profile) return null

  // The open row if there is one, otherwise the most recently completed run.
  const [row] = await db
    .select({ id: userActivities.id, status: userActivities.status })
    .from(userActivities)
    .where(and(eq(userActivities.profileId, profile.id), eq(userActivities.activityId, activityId)))
    .orderBy(sql`${userActivities.status} = 'completed'`, desc(userActivities.completedAt))
    .limit(1)
  if (!row) return { userActivityId: null, status: null, submissions: [] }

  const submissions = await db
    .select({
      challengeKey: challengeSubmissions.challengeKey,
      answers: challengeSubmissions.answers,
      completedAt: challengeSubmissions.completedAt,
    })
    .from(challengeSubmissions)
    .where(eq(challengeSubmissions.userActivityId, row.id))
    .orderBy(challengeSubmissions.completedAt)
  return { userActivityId: row.id, status: row.status, submissions }
}

export async function saveChallengeSubmission(
  userActivityId: string, challengeKey: string, answers: ChallengeAnswers
): Promise<void> {
  await db
    .insert(challengeSubmissions)
    .values({ userActivityId, challengeKey, answers })
    .onConflictDoUpdate({
      target: [challengeSubmissions.userActivityId, challengeSubmissions.challengeKey],
      set: { answers, updatedAt: sql`now()` },
    })
}

export async function completeActivity(userActivityId: string): Promise<void> {
  await db
    .update(userActivities)
    .set({ status: "completed", completedAt: new Date() })
    .where(and(eq(userActivities.id, userActivityId), eq(userActivities.status, "in_progress")))
}
