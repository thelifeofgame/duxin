import { readFileSync, existsSync, statSync, mkdirSync } from 'node:fs'
import { execFile, execFileSync } from 'node:child_process'
import OpenAI from 'openai'
import { dialogue, redact } from './public/dialogue.js'
import * as schema from './contract.js'
import * as demo from './demo.js'

const read = (name) => readFileSync(new URL('./data/' + name, import.meta.url), 'utf8')
const prompts = JSON.parse(read('prompts.json'))
export const examples = JSON.parse(read('eval-and-demo-cases.json'))
  .cases.slice(0, 3)
  .map(
    ({
      case_id,
      scene,
      scene_label,
      my_side,
      raw_dialogue,
      context_note,
      demo_badge,
      demo_verdict,
      demo_appeal_input,
      demo_appeal_verdict,
    }) => ({
      case_id,
      scene,
      scene_label,
      my_side,
      raw_dialogue,
      context_note,
      demo_badge,
      demo_verdict,
      demo_appeal_input,
      demo_appeal_verdict,
    }),
  )
const playbook = read('xhs-douyin-share-playbook.md')
export const templates = playbook
  .split(/^#### (?:模板 \d|话术 [ABC])｜/m)
  .slice(1)
  .map((block) =>
    block
      .split('\n')
      .filter((l) => l.startsWith('> ') && !l.startsWith('> **'))
      .map((l) => l.slice(2))
      .join('\n'),
  )
export const stamps = [...playbook.matchAll(/^\|[^|\n]*\| \d+ \| \*\*([^*]+)\*\*/gm)].map((m) => m[1])
if (templates.length !== 9 || stamps.length !== 16) throw Error('分享模板数量异常')

export class Problem extends Error {
  constructor(code, message, status = 400) {
    super(message)
    this.code = code
    this.status = status
  }
}
const empty = () => new Problem('OCR_EMPTY', '没有认出清晰的聊天气泡，请检查打码范围或改贴文字。', 422)
const toJSON = JSON.stringify
function clean(obj) {
  return JSON.parse(toJSON(obj), (key, value) => (typeof value === 'string' ? redact(value) : value))
}
function fill(template, values) {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    if (values[key] == null) throw Error('缺少提示词参数 ' + key)
    return values[key]
  })
}
export function modelName(config, vision = false) {
  return (vision && config.VISION_MODEL) || config.OPENAI_MODEL || 'claude-sonnet-5-6'
}
function modelClient(config, master, vision = false) {
  const deepseek = master === 'deepseek'
  const separate = vision && config.VISION_BASE_URL
  const { baseURL, apiKey, model } = deepseek
    ? {
        baseURL: config.DEEPSEEK_BASE_URL || 'https://api.deepseek.com',
        apiKey: config.DEEPSEEK_API_KEY,
        model: 'deepseek-flash',
      }
    : {
        baseURL: separate || config.OPENAI_BASE_URL || 'https://api.openai.com/v1',
        apiKey: (vision && config.VISION_API_KEY) || (!separate && config.OPENAI_API_KEY),
        model: modelName(config, vision),
      }
  if (!apiKey) throw new Problem('MODEL_CONFIG', '所选的锐评师还没配置好。', 503)
  const client = new OpenAI({
    apiKey,
    baseURL: baseURL.replace(/\/+$/, ''),
    timeout: 60000,
    maxRetries: 0,
    organization: null,
    project: null,
  })
  return async (prompt, vars, shape, images = [], progress = () => {}) => {
    const user = fill(prompt.user_prompt_template, vars)
    const messages = [
      { role: 'system', content: fill(prompt.system_prompt, vars) },
      {
        role: 'user',
        content: images.length
          ? [
              { type: 'text', text: user },
              ...images.map((url) => ({ type: 'image_url', image_url: { url } })),
            ]
          : user,
      },
    ]
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const stream = await client.chat.completions.create(
          {
            model,
            messages,
            ...(deepseek ? { thinking: { type: 'disabled' } } : {}),
            response_format: { type: 'json_object' },
            stream: true,
          },
          { signal: AbortSignal.timeout(90000) },
        )
        let content = '',
          sent = 0
        for await (const chunk of stream) {
          content += chunk.choices[0]?.delta?.content ?? ''
          if (content.length - sent >= 120) {
            sent = content.length
            progress(sent)
          }
        }
        const json = JSON.parse(content.slice(content.indexOf('{'), content.lastIndexOf('}') + 1))
        if (
          prompt === prompts.pipeline.step1_subtext_analyst &&
          ['abuse', 'fraud', 'self_harm'].includes(json.safety_flag)
        )
          return { safety_flag: json.safety_flag, evidence_sufficiency: 'limited' }
        return shape.parse(clean(json))
      } catch (err) {
        if (err.status >= 400 && err.status < 500 && err.status !== 429)
          throw new Problem('MODEL_CONFIG', '模型拒绝请求，请检查地址、密钥和模型能力。', 502)
        if (attempt) {
          const timeout = /timeout|aborted/i.test(err.name + ' ' + err.message)
          throw new Problem(
            timeout ? 'LLM_TIMEOUT' : 'LLM_RESPONSE',
            timeout ? '模型超时，请重试。' : '模型响应不完整或格式不符，已重试一次。请稍后再试。',
            502,
          )
        }
      }
    }
  }
}

export function pagesToLines(pages, side) {
  const lines = []
  for (const page of pages) {
    const rows = []
    let time = ''
    for (const box of page) {
      const { text, x, y, left, height } = box
      if (y < 0.055 || y > 0.955 || !text.trim()) continue
      if (
        Math.abs(x - 0.5) < 0.085 &&
        /^(昨天|今天|星期.|凌晨|下午|上午|晚上|\d|\s|:|：|月|日|-)+$/.test(text)
      ) {
        time = text
        continue
      }
      const prev = rows.at(-1)
      const wrap = prev && !time && Math.abs(left - prev.left) < 0.03 && y - prev.y < 1.55 * height
      if (wrap) {
        prev.text += text
        prev.y = y
        continue
      }
      const speaker = x > 0.5 === (side === 'right') ? 'plaintiff' : 'defendant'
      rows.push({ speaker, text: (time ? '（' + time + '）' : '') + text, left, y })
      time = ''
    }
    if (!rows.length) throw empty()
    let overlap = Math.min(rows.length, lines.length)
    while (
      overlap &&
      !rows.slice(0, overlap).every((r, i) => {
        const old = lines[lines.length - overlap + i]
        return r.speaker === old.speaker && r.text === old.text
      })
    )
      overlap--
    lines.push(...rows.slice(overlap).map(({ text, speaker }) => ({ text, speaker })))
  }
  return lines
}

async function localOCR(images, side) {
  if (process.platform !== 'darwin')
    throw new Problem('OCR_UNAVAILABLE', '本机读图需要 macOS，其他系统请配置视觉模型或改贴文字。')
  try {
    mkdirSync('.local', { recursive: true, mode: 0o700 })
    if (!existsSync('.local/ocr') || statSync('ocr.swift').mtimeMs > statSync('.local/ocr').mtimeMs)
      execFileSync('/usr/bin/swiftc', ['ocr.swift', '-o', '.local/ocr'], { timeout: 45000, stdio: 'ignore' })
    const pages = await new Promise((resolve, reject) => {
      const child = execFile('.local/ocr', [], { timeout: 45000 }, (err, out) =>
        err ? reject(err) : resolve(out),
      )
      child.stdin.on('error', reject)
      child.stdin.end(toJSON(images.map((s) => s.split(',')[1])))
    })
    return pagesToLines(JSON.parse(pages), side)
  } catch (e) {
    if (e instanceof Problem) throw e
    throw new Problem('OCR_EMPTY', '本机读图未成功，请核对截图和 Mac 命令行工具，或改贴文字。', 422)
  }
}

function variables(scene, side, note = '') {
  const cfg = prompts.scene_configs[scene],
    labels = prompts.privacy_desensitization.role_mapping[scene]
  return {
    scene,
    ...cfg,
    my_side: side,
    my_side_desc: side === 'right' ? '右侧' : '左侧',
    scene_focus: cfg.focus,
    plaintiff_label: labels.plaintiff,
    defendant_label: labels.defendant,
    context_note: redact(note) || '无',
    sub_metric_templates_json: toJSON(cfg.sub_metric_templates),
    stamp_pool_json: toJSON(cfg.stamp_pool),
  }
}
async function extract(config, vars, images, { mode, master }) {
  if (mode !== 'live') return localOCR(images, vars.my_side)
  const ocr = await modelClient(config, master, true)(
    prompts.optional_ocr_extract,
    vars,
    schema.transcription,
    images,
  )
  if (!ocr.readable || !ocr.messages.length) throw empty()
  return ocr.messages.map(({ speaker, text, timestamp_hint }) => ({
    speaker,
    text: (timestamp_hint ? '（' + timestamp_hint + '）' : '') + text,
  }))
}
const pipeline = prompts.meta.pipeline_order.slice(1).map((key) => prompts.pipeline[key])
const steps = ['step1_subtext', 'step2_verdict', 'step3_replies']
const waiting = ['先看看你俩都说了啥…', '这回该站谁？再翻两句…', '换成你，这句怎么回？']
export async function analyze(cfg, body, example, meta, send, pause) {
  const { scene, my_side } = meta,
    live = meta.mode === 'live',
    preset = example?.demo_verdict
  const vars = variables(scene, my_side, body.context_note),
    labels = prompts.privacy_desensitization.role_mapping[scene]
  const call = live && modelClient(cfg, meta.master)
  const result = {
    ...meta,
    scene_label: vars.scene_label,
    is_demo: !live,
    privacy_masked: true,
    appeal: null,
    role_labels: { plaintiff: labels.plaintiff_full, defendant: labels.defendant_full },
    demo_case_id: example?.case_id ?? null,
  }
  send('case_created', meta)
  let lines,
    flag = 'none'
  const forms = [
    schema.subtext.refine(
      (s) =>
        s.dialogue_breakdown.length === lines.length &&
        s.dialogue_breakdown.every((r, j) => r.index === j + 1 && r.speaker === lines[j].speaker),
    ),
    schema.verdict(vars.primary_type),
    schema.replies,
  ]
  const localSteps = [
    () => demo.breakdown(lines, labels, flag),
    () => demo.judgement(scene, vars, result.step1_subtext),
    () => demo.strategies(scene, result.step2_verdict.stance.winner === 'mutual_good', result.step1_subtext.dialogue_breakdown),
  ]
  for (let i = 0; i < 3; i++) {
    const step = steps[i],
      prompt = pipeline[i]
    send('step_start', { step, label: waiting[i] })
    if (!preset && !i) {
      const parsed = dialogue(body.raw_text, my_side)
      lines = body.input_mode === 'images' ? await extract(cfg, vars, body.images, meta) : parsed.lines
      if (!lines.length) throw empty()
      flag = demo.risk(body.context_note + '\n' + lines.map((l) => l.text).join('\n'))
      const mask = (text) => redact(parsed.names.reduce((s, name) => s.replaceAll(name, '某朋友'), text))
      lines = lines.map((l) => ({ ...l, text: mask(l.text) }))
      vars.context_note = mask(vars.context_note)
      vars.formatted_dialogue = lines.map((l, j) => `${j + 1}. ${labels[l.speaker]}：${l.text}`).join('\n')
    }
    let data
    if (preset) data = structuredClone(preset[step])
    else if (live && flag === 'none') {
      data = await call(prompt, vars, forms[i], [], (characters) =>
        send('step_progress', { step, characters }),
      )
    } else {
      data = localSteps[i]()
    }
    if (i === 0 && data.safety_flag !== 'none') {
      flag = data.safety_flag
      data = {
        ...data,
        summary: '存在安全风险，已暂停娱乐评议。',
        dialogue_breakdown: [],
        red_flags: [],
        green_flags: [],
        turning_points: [],
      }
    }
    if (i === 1 && data.safety_notice)
      data = { safety_notice: data.safety_notice, verdict_title: '先确认安全，暂停评议' }
    if (!live) await pause()
    result[step] = data
    if (!i) vars.step1_output_json = toJSON(data)
    if (i === 1) vars.step2_verdict_summary_json = toJSON(data)
    const safety = flag !== 'none' || result.step2_verdict?.safety_notice
    const teaser = safety
      ? '已暂停评议，请先关注安全。'
      : i === 0
        ? `翻了 ${data.dialogue_breakdown.length} 句，${data.red_flags.length ? data.red_flags.length + ' 处得留心' : '没看出明显的红旗'}`
        : i === 1
          ? '分打好了，看看你服不服。'
          : '想了三种回法，你挑一句。'
    send('step_complete', { step, teaser, data })
    if (safety) {
      result.step2_verdict ??= demo.protection(flag)
      result.step3_replies = { strategy_note: '安全优先', options: [] }
      break
    }
  }
  return result
}

export async function appeal(cfg, first, b, send, pause) {
  const live = first.mode === 'live',
    v = first.step2_verdict
  if (v.safety_notice) throw new Problem('SAFETY', v.safety_notice)
  const example = examples.find((x) => x.case_id === first.demo_case_id)
  const preset =
    example?.demo_appeal_verdict &&
    b.appellant_role === 'defendant' &&
    !b.extra_images.length &&
    (b.use_demo_appeal ||
      (b.rebuttal_text === example.demo_appeal_input.rebuttal_text &&
        b.extra_text === example.demo_appeal_input.extra_text))
  const step = 'appeal_rejudge'
  send('case_created', {
    case_id: first.case_id, case_no: first.case_no + '-二审', mode: first.mode, master: first.master,
  })
  send('step_start', { step, label: '把你俩说的放一起，再看一遍…' })
  const vars = variables(first.scene, b.my_side ?? first.my_side)
  let extra = b.extra_text
  if (b.extra_images.length) {
    const lines = await extract(cfg, vars, b.extra_images, first)
    extra +=
      '\n' +
      lines
        .map((l) => (l.speaker === 'plaintiff' ? vars.plaintiff_label : vars.defendant_label) + '：' + l.text)
        .join('\n')
  }
  const flag = demo.risk(b.rebuttal_text + '\n' + extra)
  if (flag !== 'none') throw new Problem('SAFETY', demo.protection(flag).safety_notice)
  const input = {
    appellant_role: b.appellant_role,
    rebuttal_text: redact(b.rebuttal_text),
    extra_text: redact(extra),
  }
  let data
  if (live) {
    data = await modelClient(cfg, first.master)(
      prompts.appeal_rejudge,
      {
        ...vars,
        ...input,
        first_verdict_title: v.verdict_title,
        first_stamp: v.stamp.text,
        first_metrics_json: toJSON(v.metrics),
        first_reasoning: v.judge_reasoning,
        first_dialogue_summary: toJSON(first.step1_subtext),
      },
      schema.ruling(v.metrics),
      [],
      (characters) => send('step_progress', { step, characters }),
    )
  } else {
    await pause(2)
    data = preset ? example.demo_appeal_verdict : demo.review(first, input)
  }
  send('step_complete', { step, teaser: data.ruling_label, data })
  return data
}
