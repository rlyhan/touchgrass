import { z } from "zod"

export const activityIdSchema = z
  .string()
  .min(1)
  .max(200)
  .regex(/^[A-Za-z0-9_-]+$/, "must be alphanumeric with hyphens or underscores")

export const resetActivityBodySchema = z.object({ attemptId: z.uuid() })
