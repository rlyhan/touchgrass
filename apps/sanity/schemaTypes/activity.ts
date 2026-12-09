import type { ChallengeInputKind } from '@touchgrass/types'
import {
  ACTIVITY_FIELDS,
  ACTIVITY_TYPES,
  CHALLENGE_FILE_TYPES,
  CHALLENGE_INPUT_KINDS,
} from '@touchgrass/types/constants'
import { defineField, defineType } from 'sanity'
import { RelatedTypesInput } from './components/RelatedTypesInput'

const CHALLENGE_INPUT_KIND_TITLES: Record<ChallengeInputKind, string> = {
  confirm: 'Tick box (confirm it was done)',
  short_text: 'Short text',
  long_text: 'Long text',
  url: 'Link (URL)',
  file: 'File upload',
}

const TEXT_KINDS: string[] = ['short_text', 'long_text']
const PROOF_KINDS: string[] = ['long_text', 'url', 'file']
const STEP_KINDS: string[] = ['confirm', 'short_text', 'long_text']

type ChallengeDraft = {
  inputs?: { kind?: string; required?: boolean }[]
}

function validateChallenges(challenges: ChallengeDraft[] | undefined): true | string {
  const last = challenges?.at(-1)
  if (!challenges || !last) return true
  if (!last.inputs?.some((input) => input.required && PROOF_KINDS.includes(input.kind ?? ''))) {
    return 'The last challenge needs a required long text, link or file input as proof of completion.'
  }
  const earlierChallenges = challenges.slice(0, -1)
  if (earlierChallenges.some((challenge) => (challenge.inputs?.length ?? 0) > 1)) {
    return 'Only the last challenge can have more than one input.'
  }
  if (earlierChallenges.some((challenge) => challenge.inputs?.some((input) => !STEP_KINDS.includes(input.kind ?? '')))) {
    return 'Challenges before the last can only use a tick box, short text or long text.'
  }
  return true
}

const ACTIVITY_TYPE_OPTIONS_ALPHA = [...ACTIVITY_TYPES]
  .sort((a, b) => a.localeCompare(b))
  .map((value) => ({ title: value, value }))

const ACTIVITY_FIELD_OPTIONS_ALPHA = [...ACTIVITY_FIELDS]
  .sort((a, b) => a.localeCompare(b))
  .map((value) => ({ title: value, value }))

export const activitySchema = defineType({
  name: 'activity',
  title: 'Activity',
  type: 'document',
  fields: [
    defineField({
      name: 'title',
      title: 'Title',
      type: 'string',
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'slug',
      title: 'Slug',
      type: 'slug',
      description: 'URL-friendly identifier. Auto-derived from the title; must match the legacy mock slug when migrating an existing activity.',
      options: { source: 'title', maxLength: 128 },
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'description',
      title: 'Description',
      type: 'array',
      of: [
        {
          type: 'block',
          styles: [{ title: 'Paragraph', value: 'normal' }],
          lists: [],
          marks: {
            decorators: [
              { title: 'Bold', value: 'strong' },
              { title: 'Italic', value: 'em' },
            ],
            annotations: [],
          },
        },
      ],
    }),
    defineField({
      name: 'imageUrl',
      title: 'Image',
      type: 'image',
      options: { hotspot: true },
    }),
    defineField({
      name: 'type',
      title: 'Type',
      type: 'string',
      description: "What best describes this activity's purpose?",
      options: { list: ACTIVITY_TYPE_OPTIONS_ALPHA },
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'related_types',
      title: 'Related Types',
      type: 'array',
      description: 'What other purposes can this activity be described as?',
      of: [{ type: 'string' }],
      options: { list: ACTIVITY_TYPE_OPTIONS_ALPHA },
      components: { input: RelatedTypesInput },
      validation: (Rule) => Rule.required().min(1),
    }),
    defineField({
      name: 'field',
      title: 'Field',
      type: 'string',
      options: { list: ACTIVITY_FIELD_OPTIONS_ALPHA },
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'estimated_time',
      title: 'Estimated Time',
      type: 'string',
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'tips',
      title: 'Tips',
      type: 'array',
      description: 'Optional tips for this activity. Maximum 3.',
      of: [
        {
          type: 'object',
          name: 'tip',
          title: 'Tip',
          initialValue: () => ({
            key: Math.random().toString(36).slice(2, 10),
          }),
          fields: [
            defineField({
              name: 'key',
              title: 'Key',
              type: 'string',
              hidden: true,
              readOnly: true,
              validation: (Rule) => Rule.required(),
            }),
            defineField({
              name: 'description',
              title: 'Description',
              type: 'text',
              rows: 3,
              validation: (Rule) => Rule.required(),
            }),
          ],
          preview: {
            select: { title: 'description' },
          },
        },
      ],
      validation: (Rule) => Rule.max(3),
    }),
    defineField({
      name: 'instructions',
      title: 'Instructions',
      type: 'array',
      description: 'Ordered steps for completing this activity. Drag to reorder.',
      of: [
        {
          type: 'object',
          name: 'instruction',
          title: 'Instruction',
          fields: [
            defineField({
              name: 'title',
              title: 'Title',
              type: 'string',
              validation: (Rule) => Rule.required(),
            }),
            defineField({
              name: 'description',
              title: 'Description',
              type: 'text',
              rows: 3,
            }),
          ],
          preview: {
            select: { title: 'title' },
          },
        },
      ],
    }),
    defineField({
      name: 'materials',
      title: 'Materials',
      type: 'array',
      description: 'Optional. What the user needs for this activity, e.g. "A blank notebook". Shown as a bullet list.',
      of: [{ type: 'string' }],
    }),
    defineField({
      name: 'challenges',
      title: 'Challenges',
      type: 'array',
      description:
        'Ordered steps users complete to finish this activity. The last challenge must ask for proof of completion. Drag to reorder.',
      of: [
        {
          type: 'object',
          name: 'challenge',
          title: 'Challenge',
          fields: [
            defineField({
              name: 'title',
              title: 'Title',
              type: 'string',
              validation: (Rule) => Rule.required(),
            }),
            defineField({
              name: 'instructions',
              title: 'Instructions',
              type: 'text',
              rows: 3,
            }),
            defineField({
              name: 'inputs',
              title: 'Inputs',
              type: 'array',
              description:
                'What the user fills in to complete this challenge. Leave empty to just tick it off. Only the last challenge can have more than one input, or a link or file.',
              of: [
                {
                  type: 'object',
                  name: 'challengeInput',
                  title: 'Input',
                  fields: [
                    defineField({
                      name: 'label',
                      title: 'Label',
                      type: 'string',
                      validation: (Rule) => Rule.required(),
                    }),
                    defineField({
                      name: 'kind',
                      title: 'Kind',
                      type: 'string',
                      options: {
                        list: CHALLENGE_INPUT_KINDS.map((value) => ({
                          title: CHALLENGE_INPUT_KIND_TITLES[value],
                          value,
                        })),
                      },
                      validation: (Rule) => Rule.required(),
                    }),
                    defineField({
                      name: 'required',
                      title: 'Required',
                      type: 'boolean',
                      initialValue: true,
                    }),
                    defineField({
                      name: 'maxLength',
                      title: 'Max length',
                      type: 'number',
                      description: 'Optional character limit.',
                      hidden: ({ parent }) => !TEXT_KINDS.includes(parent?.kind),
                      validation: (Rule) => Rule.integer().min(1).max(10000),
                    }),
                    defineField({
                      name: 'allowedHosts',
                      title: 'Allowed sites',
                      type: 'array',
                      description: 'Optional, e.g. soundcloud.com. Subdomains are allowed too.',
                      of: [{ type: 'string' }],
                      hidden: ({ parent }) => parent?.kind !== 'url',
                    }),
                    defineField({
                      name: 'accept',
                      title: 'Accepted files',
                      type: 'array',
                      of: [{ type: 'string' }],
                      options: { list: CHALLENGE_FILE_TYPES.map((value) => ({ title: value, value })) },
                      hidden: ({ parent }) => parent?.kind !== 'file',
                    }),
                  ],
                  preview: {
                    select: { title: 'label', subtitle: 'kind' },
                  },
                },
              ],
              validation: (Rule) => Rule.max(4),
            }),
          ],
          preview: {
            select: { title: 'title' },
          },
        },
      ],
      validation: (Rule) => Rule.max(8).custom<ChallengeDraft[]>(validateChallenges),
    }),
  ],
  preview: {
    select: {
      title: 'title',
      media: 'imageUrl',
    },
  },
})
