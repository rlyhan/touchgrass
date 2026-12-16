import { z } from "zod"

import type { Activity } from "@touchgrass/types"
import {
  ACTIVITY_FIELDS,
  ACTIVITY_TYPES,
  CHALLENGE_FILE_TYPES,
  CHALLENGE_INPUT_KINDS,
} from "@touchgrass/types/constants"

const activityInstructionSchema = z.object({
  title: z.string(),
  description: z.string().optional(),
})

const activityTipSchema = z.object({
  key: z.string(),
  description: z.string(),
})

// GROQ projects unset nested fields as null, so each optional field coerces null
// to undefined, a missing `required` defaults to true and missing `inputs` to [].
const challengeInputSchema = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  kind: z.enum(CHALLENGE_INPUT_KINDS),
  required: z.boolean().nullish().transform((v) => v ?? true),
  maxLength: z.number().int().positive().nullish().transform((v) => v ?? undefined),
  allowedHosts: z.array(z.string()).nullish().transform((v) => v ?? undefined),
  accept: z.array(z.enum(CHALLENGE_FILE_TYPES)).nullish().transform((v) => v ?? undefined),
})

const activityChallengeSchema = z.object({
  key: z.string().min(1),
  title: z.string().min(1),
  instructions: z.string().nullish().transform((v) => v ?? undefined),
  inputs: z.array(challengeInputSchema).nullish().transform((v) => v ?? []),
})

// Sanity returns null for fields that are not yet set on a document, so the
// partial schema treats null and missing the same way: the field falls through
// to a mock value during merge. Only id, slug and title are required.
export const sanityActivitySchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  title: z.string().min(1),
  imageUrl: z.string().nullish(),
  type: z.enum(ACTIVITY_TYPES).nullish(),
  field: z.enum(ACTIVITY_FIELDS).nullish(),
  estimated_time: z.string().nullish(),
  related_types: z.array(z.enum(ACTIVITY_TYPES)).nullish(),
  description: z.array(z.unknown()).nullish(),
  tips: z.array(activityTipSchema).nullish(),
  instructions: z.array(activityInstructionSchema).nullish(),
  materials: z.array(z.string()).nullish(),
  challenges: z.array(activityChallengeSchema).nullish(),
})

// Full Activity contract — used to validate Sanity-only documents before they
// are surfaced to clients (mocks have already been type-checked at build time).
//
// Sanity returns `null` for unset fields; Zod's `.optional()` only accepts
// `undefined`, so we use `.nullish().transform(v => v ?? undefined)` on every
// optional array field so that null values are coerced to undefined instead of
// failing validation.
export const activitySchema: z.ZodType<Activity> = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  title: z.string().min(1),
  imageUrl: z.string().min(1),
  type: z.enum(ACTIVITY_TYPES),
  field: z.enum(ACTIVITY_FIELDS),
  estimated_time: z.string().min(1),
  related_types: z
    .array(z.enum(ACTIVITY_TYPES))
    .nullish()
    .transform((v) => v ?? undefined),
  description: z
    .array(z.unknown())
    .nullish()
    .transform((v) => v ?? undefined) as z.ZodType<Activity["description"]>,
  tips: z
    .array(activityTipSchema)
    .nullish()
    .transform((v) => v ?? undefined),
  instructions: z
    .array(activityInstructionSchema)
    .nullish()
    .transform((v) => v ?? undefined),
  materials: z
    .array(z.string())
    .nullish()
    .transform((v) => v ?? undefined),
  challenges: z
    .array(activityChallengeSchema)
    .nullish()
    .transform((v) => v ?? undefined),
}) as z.ZodType<Activity>
