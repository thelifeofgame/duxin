import { z } from 'zod'

const str = z.string().trim().min(1)
const list = z.array(str)
const role = z.enum(['defendant', 'plaintiff'])
const side = z.enum(['left', 'right'])
const master = z.enum(['deepseek', 'sonnet'])
const image = z
  .string()
  .max(4_500_000)
  .regex(/^data:image\/(jpeg|png|webp);base64,[\w+/]+=*$/)
const scene = z.enum(['crush', 'quarrel', 'blind_date', 'workplace'])
const score = z.number().int().min(0).max(100)
const base = { stream: z.boolean().optional(), privacy_mask: z.boolean().default(true) }
export const filing = z
  .object({
    ...base,
    scene,
    master: master.default('sonnet'),
    my_side: side.default('right'),
    input_mode: z.enum(['text', 'images']).default('text'),
    raw_text: z.string().max(3000).default(''),
    images: z.array(image).max(6).default([]),
    context_note: z.string().max(80).default(''),
    demo_case_id: str.nullish(),
  })
  .refine((b) => b.demo_case_id || (b.input_mode === 'text' ? b.raw_text.trim() : b.images.length))
export const challenge = z.object({
  ...base,
  master: master.optional(),
  appellant_role: z.enum(['defendant', 'plaintiff', 'jury']),
  rebuttal_text: str.min(20).max(800),
  extra_text: z.string().max(3000).default(''),
  extra_images: z.array(image).max(3).default([]),
  my_side: side.optional(),
  use_demo_appeal: z.boolean().default(false),
})
export const transcription = z.object({
  readable: z.boolean(),
  unreadable_reason: str.nullish(),
  messages: z.array(z.object({ speaker: role, text: str, timestamp_hint: z.string().nullish() })).default([]),
})
const index = z.number().int().positive()
const flags = z.array(z.object({ label: str, evidence_index: index, detail: str }))
export const subtext = z.object({
  summary: str,
  evidence_sufficiency: z.enum(['sufficient', 'limited']),
  safety_flag: z.enum(['none', 'self_harm', 'abuse', 'fraud']),
  dialogue_breakdown: z
    .array(
      z.object({
        index,
        speaker: role,
        speaker_label: str,
        original_text: str,
        tag: z.enum(['neutral', 'red_flag', 'green_flag', 'turning_point']),
        tag_label: str,
        subtext: str,
        motive: str,
      }),
    )
    .min(1),
  red_flags: flags,
  green_flags: flags,
  turning_points: z.array(z.object({ evidence_index: index, description: str })),
})
const stamp = z.object({ text: str.max(10), subtext: str, tone: str })
const tags = list.min(1)
export const verdict = (type) =>
  z.object({
    verdict_title: str,
    verdict_subtitle: str,
    stamp,
    stance: z.object({ winner: str, summary: str }),
    metrics: z
      .object({
        primary_type: z.literal(type),
        primary_label: str,
        plaintiff_ratio: score.nullable(),
        defendant_ratio: score.nullable(),
        primary_score: score.nullable(),
        sub_metrics: z
          .array(z.object({ key: str, label: str, score, max: z.literal(100), level: str }))
          .max(4),
      })
      .refine((m) =>
        type === 'split_bar'
          ? m.primary_score === null &&
            m.plaintiff_ratio !== null &&
            m.defendant_ratio !== null &&
            m.plaintiff_ratio + m.defendant_ratio === 100
          : m.primary_score !== null && m.plaintiff_ratio === null && m.defendant_ratio === null,
      ),
    quotes: list.length(3),
    judge_reasoning: str,
    safety_notice: str.nullable(),
    share_copy: z.object({
      xiaohongshu: z.object({ title: str, body: str, hashtags: tags }),
      douyin: z.object({ caption: str, hashtags: tags }),
    }),
  })
const option = (style) =>
  z.object({
    style: z.literal(style),
    style_label: str,
    goal: str,
    reply_text: str,
    predicted_reactions: z
      .array(
        z.object({
          probability: score.positive(),
          reaction_label: str,
          likely_reply: str,
          subtext: str,
          counter_move: str,
        }),
      )
      .length(2)
      .refine((a) => a[0]?.probability + a[1]?.probability === 100),
  })
export const replies = z.object({
  strategy_note: str,
  options: z.tuple(['decent', 'sarcastic', 'showdown'].map(option)),
})
export const ruling = (first) =>
  z.object({
    appellant_label: str,
    appellant_statement: str,
    ruling_type: z.enum(['upheld', 'partial_reversal', 'full_reversal']),
    ruling_label: str,
    stamp,
    before_after_metrics: z
      .object({
        metric_label: str,
        before_plaintiff: score.nullish(),
        before_defendant: score.nullish(),
        before_score: score.nullish(),
        after_plaintiff: score.nullish(),
        after_defendant: score.nullish(),
        after_score: score.nullish(),
        delta_summary: str,
      })
      .refine((m) =>
        first.primary_type === 'split_bar'
          ? m.before_plaintiff === first.plaintiff_ratio &&
            m.before_defendant === first.defendant_ratio &&
            m.after_plaintiff != null &&
            m.after_defendant != null &&
            m.after_plaintiff + m.after_defendant === 100
          : m.before_score === first.primary_score && m.after_score != null,
      ),
    accepted_evidence: list,
    rejected_excuses: list,
    final_verdict_title: str,
    final_reasoning: str,
    final_quotes: list.length(3),
    dual_advice: z.object({ for_plaintiff: str, for_defendant: str }),
    share_copy: z.object({ challenge_result_caption: str, hashtags: tags }),
  })
