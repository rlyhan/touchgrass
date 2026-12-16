import { and, desc, eq, getTableColumns, inArray, isNotNull, isNull, sql } from "drizzle-orm"

import type { Activity } from "@touchgrass/types"

import { bfasScoresSchema } from "./validation.js"
import { db } from "./client.js"
import {
  activityCompletions,
  type ChallengeAnswers,
  type CompletionSnapshot,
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

// The activity lists are read from user_activities. Written as plain SQL because Drizzle
// leaves column names unqualified in single-table queries, which would make "id" resolve
// to user_activities.id inside the subquery.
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
  completedList: sql<string[]>`coalesce((
    select array_agg(ua.activity_id order by ua.completed_at desc, ua.id)
    from user_activities ua
    where ua.profile_id = "profiles"."id" and ua.status = 'completed'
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
    .onConflictDoUpdate({
      target: [userActivities.profileId, userActivities.activityId],
      set: { status: "todo", addedAt: sql`now()`, submissions: {} },
      setWhere: eq(userActivities.status, "completed"),
    })
  return getProfileByAuthUserId(authUserId)
}

export async function removeFromTodoList(
  authUserId: string, activityId: string
): Promise<Profile | null> {
  const ownedTodo = and(
    eq(userActivities.activityId, activityId),
    eq(userActivities.status, "todo"),
    inArray(
      userActivities.profileId,
      db.select({ id: profiles.id }).from(profiles).where(eq(profiles.authUserId, authUserId)),
    ),
  )
  // A row that was completed before goes back to completed rather than losing that record.
  await db.batch([
    db.update(userActivities).set({ status: "completed" }).where(and(ownedTodo, isNotNull(userActivities.completedAt))),
    db.delete(userActivities).where(and(ownedTodo, isNull(userActivities.completedAt))),
  ])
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
      set: {
        status: "in_progress",
        startedAt: sql`case when ${userActivities.status} = 'in_progress' then ${userActivities.startedAt} else now() end`,
        attemptId: sql`case when ${userActivities.status} = 'in_progress' then ${userActivities.attemptId} else gen_random_uuid() end`,
        // A completed activity started again begins with no answers.
        submissions: sql`case when ${userActivities.status} = 'completed' then '{}'::jsonb else ${userActivities.submissions} end`,
      },
    })
  return getProfileByAuthUserId(authUserId)
}

export async function resetActivity(
  authUserId: string, activityId: string, attemptId: string
): Promise<{ profile: Profile; reset: boolean } | null> {
  const ownedInProgress = and(
    eq(userActivities.activityId, activityId),
    eq(userActivities.attemptId, attemptId),
    eq(userActivities.status, "in_progress"),
    inArray(
      userActivities.profileId,
      db.select({ id: profiles.id }).from(profiles).where(eq(profiles.authUserId, authUserId)),
    ),
  )
  const resetRows = await db
    .update(userActivities)
    .set({ status: "todo", startedAt: null, submissions: {}, attemptId: sql`gen_random_uuid()` })
    .where(ownedInProgress)
    .returning({ id: userActivities.id })
  const profile = await getProfileByAuthUserId(authUserId)
  return profile && { profile, reset: resetRows.length > 0 }
}

export type ActivityProgress = {
  userActivityId: string | null
  attemptId: string | null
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

  const [row] = await db
    .select({ id: userActivities.id, attemptId: userActivities.attemptId, status: userActivities.status, submissions: userActivities.submissions })
    .from(userActivities)
    .where(and(eq(userActivities.profileId, profile.id), eq(userActivities.activityId, activityId)))
    .limit(1)
  if (!row) return { userActivityId: null, attemptId: null, status: null, submissions: [] }

  const submissions = Object.entries(row.submissions)
    .map(([challengeKey, { answers, completedAt }]) => ({ challengeKey, answers, completedAt: new Date(completedAt) }))
    .sort((a, b) => a.completedAt.getTime() - b.completedAt.getTime())
  return { userActivityId: row.id, attemptId: row.attemptId, status: row.status, submissions }
}

export async function saveChallengeSubmission(
  userActivityId: string, attemptId: string, challengeKey: string, answers: ChallengeAnswers
): Promise<boolean> {
  // Saving a challenge again keeps the time it was first completed.
  const saved = await db
    .update(userActivities)
    .set({
      submissions: sql`${userActivities.submissions} || jsonb_build_object(
        ${challengeKey}::text,
        jsonb_build_object(
          'answers', ${JSON.stringify(answers)}::jsonb,
          'completedAt', coalesce(${userActivities.submissions} -> ${challengeKey}::text -> 'completedAt', to_jsonb(now()))
        )
      )`,
    })
    .where(and(
      eq(userActivities.id, userActivityId),
      eq(userActivities.attemptId, attemptId),
      eq(userActivities.status, "in_progress"),
    ))
    .returning({ id: userActivities.id })
  return saved.length > 0
}

export type CompleteActivityOutcome = "completed" | "replaced"

export async function completeActivity(
  userActivityId: string, attemptId: string, title: string, challenges: NonNullable<Activity["challenges"]>
): Promise<CompleteActivityOutcome> {
  const completed = db.$with("completed").as(
    db
      .update(userActivities)
      .set({ status: "completed", completedAt: sql`now()` })
      .where(and(
        eq(userActivities.id, userActivityId),
        eq(userActivities.attemptId, attemptId),
        eq(userActivities.status, "in_progress"),
      ))
      .returning({ id: userActivities.id, submissions: userActivities.submissions }),
  )
  // The snapshot is built in SQL from the answers on the row being completed, so it can't use stale reads.
  const challengeLabels = JSON.stringify(challenges.map(({ key, inputs }) => ({ key, inputs: inputs.map(({ key, label }) => ({ key, label })) })))
  const snapshot = sql<CompletionSnapshot>`coalesce((
    select jsonb_agg(
      jsonb_build_object('challengeKey', c.ch ->> 'key', 'inputKey', i.inp ->> 'key', 'label', i.inp ->> 'label', 'value', ${completed.submissions} -> (c.ch ->> 'key') -> 'answers' -> (i.inp ->> 'key'))
      order by c.ord, i.ord
    )
    from jsonb_array_elements(${challengeLabels}::jsonb) with ordinality as c(ch, ord)
    cross join lateral jsonb_array_elements(c.ch -> 'inputs') with ordinality as i(inp, ord)
    where jsonb_exists(${completed.submissions} -> (c.ch ->> 'key') -> 'answers', i.inp ->> 'key')
  ), '[]'::jsonb)`
  const inserted = await db.with(completed).insert(activityCompletions).select(
    db
      .select({
        id: sql`gen_random_uuid()`.as("id"),
        userActivityId: completed.id,
        completedAt: sql`now()`.as("completed_at"),
        submissions: snapshot.as("submissions"),
        title: sql`${title}`.as("title"),
      })
      .from(completed),
  ).returning({ id: activityCompletions.id })
  if (inserted.length > 0) return "completed"

  // Nothing was completed here: a concurrent request for the same attempt may have beaten us to it.
  const [row] = await db
    .select({ id: userActivities.id })
    .from(userActivities)
    .where(and(
      eq(userActivities.id, userActivityId),
      eq(userActivities.attemptId, attemptId),
      eq(userActivities.status, "completed"),
    ))
    .limit(1)
  return row ? "completed" : "replaced"
}

export type ActivityCompletion = { activityId: string; completedAt: Date; submissions: CompletionSnapshot; title: string | null }

export async function getActivityCompletions(authUserId: string): Promise<ActivityCompletion[] | null> {
  const [profile] = await db
    .select({ id: profiles.id })
    .from(profiles)
    .where(eq(profiles.authUserId, authUserId))
    .limit(1)
  if (!profile) return null

  return db
    .select({
      activityId: userActivities.activityId,
      completedAt: activityCompletions.completedAt,
      submissions: activityCompletions.submissions,
      title: activityCompletions.title,
    })
    .from(activityCompletions)
    .innerJoin(userActivities, eq(activityCompletions.userActivityId, userActivities.id))
    .where(eq(userActivities.profileId, profile.id))
    .orderBy(desc(activityCompletions.completedAt))
}
