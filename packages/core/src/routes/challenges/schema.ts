import { z } from "zod"

import type { ActivityChallenge, ChallengeInput } from "@touchgrass/types"

export const challengeKeySchema = z
  .string()
  .min(1)
  .max(100)
  .regex(/^[A-Za-z0-9_-]+$/, "must be alphanumeric with hyphens or underscores")

const DEFAULT_MAX_LENGTH = { short_text: 200, long_text: 10_000, url: 2_048 }

// Keeps newlines and tabs; answers are stored raw and only ever rendered as plain text.
const CONTROL_CHARACTERS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g

function cleanText(value: string) {
  return value.normalize("NFC").replace(CONTROL_CHARACTERS, "").trim()
}

function textSchema(maxLength: number, required: boolean) {
  return z
    .string()
    .transform(cleanText)
    .pipe(z.string().min(required ? 1 : 0, "is required").max(maxLength))
}

function urlSchema(input: ChallengeInput) {
  const url = z
    .string()
    .transform(cleanText)
    .pipe(z.url({ protocol: /^https?$/, error: "must be an http or https link" }).max(input.maxLength ?? DEFAULT_MAX_LENGTH.url))
    .refine(
      (value) => {
        if (!input.allowedHosts?.length) return true
        if (!URL.canParse(value)) return false
        const host = new URL(value).hostname
        return input.allowedHosts.some((allowed) => host === allowed || host.endsWith(`.${allowed}`))
      },
      { error: `must be a link to ${input.allowedHosts?.join(" or ")}` },
    )
  return input.required ? url : z.union([z.literal(""), url])
}

function inputSchema(input: ChallengeInput) {
  switch (input.kind) {
    case "confirm":
      return input.required ? z.literal(true, { error: "must be ticked" }) : z.boolean()
    case "short_text":
    case "long_text":
      return textSchema(input.maxLength ?? DEFAULT_MAX_LENGTH[input.kind], input.required)
    case "url":
      return urlSchema(input)
    case "file":
      return z.never({ error: "file uploads aren't supported yet" })
  }
}

export function challengeSubmissionSchema(challenge: ActivityChallenge) {
  const shape = Object.fromEntries(
    challenge.inputs.map((input) => {
      const schema = inputSchema(input)
      return [input.key, input.required ? schema : schema.optional()]
    }),
  )
  return z.object({ attemptId: z.uuid(), answers: z.strictObject(shape) })
}
