import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { application } from '../server.js'
import { examples, pagesToLines, templates, stamps } from '../engine.js'
import * as schema from '../contract.js'
import { dialogue, redact } from '../public/dialogue.js'

async function listen(t, server) {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  return 'http://127.0.0.1:' + server.address().port
}
async function setup(t, cfg = {}) {
  const base = await listen(t, application(cfg, null, 0))
  return async (path, data, stream = false, status = 200) => {
    const response = await fetch(
      base + '/api/' + path,
      data
        ? {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Accept: stream ? 'text/event-stream' : 'application/json',
            },
            body: JSON.stringify(data),
          }
        : {},
    )
    assert.equal(response.status, status)
    if (!stream) return response.json()
    assert.match(response.headers.get('content-type'), /^text\/event-stream/)
    const raw = await response.text()
    return raw
      .trimEnd()
      .split('\n\n')
      .map((s) => {
        const [event, row] = s.split('\n')
        return { type: event.slice(7), data: JSON.parse(row.slice(6)) }
      })
  }
}
const run = { scene: 'quarrel', raw_text: '我：今天去吗？\nTA：再说吧' }
const sample = (c) => ({ scene: c.scene, demo_case_id: c.case_id })
const appeal = {
  appellant_role: 'defendant',
  rebuttal_text: '我之前已经发过消息约定了下周三的晚饭，请检查聊天记录。',
}
function validate(c) {
  schema.subtext.parse(c.step1_subtext)
  schema.verdict(c.scene === 'quarrel' ? 'split_bar' : 'score_gauge').parse(c.step2_verdict)
  schema.replies.parse(c.step3_replies)
}
test('根路径和网关首页、详情、二审深链接都使用同一组资源前缀', async (t) => {
  const root = await listen(t, application({}, null, 0))
  const res = await fetch(root + '/api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-Prefix': '/duxin' },
    body: JSON.stringify(sample(examples[1])),
  })
  const { case_id } = await res.json()
  assert.match(case_id, /^c_/)
  const path = '/case/' + case_id
  for (const prefix of ['', '/duxin', '/Other-2_x']) {
    for (const page of ['/', '/index.html', path, path + '/appeal', path + '/appeal-result']) {
      const headers = prefix ? { 'X-Forwarded-Prefix': prefix } : {}
      const response = await fetch(root + page, { headers })
      assert.equal(response.status, 200)
      const html = await response.text()
      assert.ok(html.includes(`<meta name="app-base" content="${prefix}" />`))
      assert.deepEqual(
        [...html.matchAll(/(?:href|src)="([^"]+)"/g)].map((m) => m[1]),
        ['/mark.svg', '/style.css', '/app.js', '/mark.svg'].map((x) => prefix + x),
      )
    }
  }
  const posterText = await (await fetch(root + '/poster.js')).text()
  assert.match(posterText, /from '\.\/qr\.mjs'/)
  assert.match(posterText, /我也来测测/)
  assert.match(posterText, /qrcode\(0, 'Q'\)/)
  const shareText = await (await fetch(root + '/share.js')).text()
  assert.match(shareText, /我也来测测：/)
  assert.doesNotMatch(shareText, /附二维码/)
  assert.match(await (await fetch(root + '/results.js')).text(), /我也来测测/)
  assert.equal((await fetch(root + '/qr.mjs')).status, 200)
  assert.equal((await fetch(root + '/visuals.js', { headers: { 'X-Forwarded-Prefix': '/duxin' } })).status, 200)
})
test('网关前缀优先于 BASE_PATH，非法值一律回退到根路径', async (t) => {
  const root = await listen(t, application({ BASE_PATH: '/fallback' }))
  const check = async (prefix, expected) => {
    const headers = prefix ? { 'X-Forwarded-Prefix': prefix } : {}
    const html = await (await fetch(root + '/', { headers })).text()
    assert.ok(html.includes(`<meta name="app-base" content="${expected}" />`))
    assert.ok(html.includes(`src="${expected}/app.js"`))
    if (!expected) assert.ok(!html.includes(prefix), prefix)
  }
  await check('', '/fallback')
  await check('/duxin', '/duxin')
  for (const prefix of ['no-slash', '/a/b', '/duxin/', '//example.org', '/a.b', '/x%2f', '/a, /b', '/x"><i>'])
    await check(prefix, '')
  const invalid = await listen(t, application({ BASE_PATH: '/bad/path' }))
  assert.match(await (await fetch(invalid)).text(), /name="app-base" content=""/)
})
test('v1.2.0 素材、分享模板和演示短句', async (t) => {
  const read = (file) => readFileSync('data/' + file, 'utf8')
  for (const file of ['prompts.json', 'eval-and-demo-cases.json'])
    assert.equal(JSON.parse(read(file)).meta.version, '1.2.0')
  assert.match(read('xhs-douyin-share-playbook.md'), /v1\.1\.0/)
  templates.forEach((text, i) => {
    assert.ok(text.length > 10)
    assert.equal(text.includes('{二审链接}'), i >= 6)
  })
  const api = await setup(t, { DAILY_LIMIT: 10, MASTER_DAILY_LIMIT: 10 })
  for (const scene of ['crush', 'quarrel', 'blind_date', 'workplace']) {
    const c = await api('analyze', { scene, raw_text: '我：周末一起吃饭吗？\nTA：改天吧' })
    const v = c.step2_verdict
    assert.match(v.judge_reasoning, /改天吧/)
    assert.ok(v.judge_reasoning.length >= 50 && v.judge_reasoning.length <= 80)
    for (const line of c.step1_subtext.dialogue_breakdown)
      assert.ok(line.subtext.length >= 10 && line.subtext.length <= 22)
    for (const q of v.quotes) assert.ok(q.length >= 10 && q.length <= 24)
    for (const r of c.step3_replies.options) assert.match(r.reply_text, /^[^:：;；]{8,30}$/u)
    const second = await api('cases/' + c.case_id + '/appeal', appeal)
    schema.ruling(v.metrics).parse(second)
    assert.ok(second.final_reasoning.length >= 50 && second.final_reasoning.length <= 80)
    assert.equal(second.final_quotes.length, 3)
  }
})
test('三组定稿 SSE、历史与吵架终审，示范不扣次', async (t) => {
  const api = await setup(t)
  const health = await api('health')
  assert.equal(health.mode, 'demo')
  assert.equal(health.remaining, 3)
  assert.equal((await api('demo-cases')).cases.length, 3)
  assert.equal(templates.length, 9)
  assert.equal(stamps.length, 16)
  for (const c of examples) {
    const events = await api('analyze', sample(c), true)
    assert.deepEqual(
      events.map((e) => e.type),
      [
        'case_created',
        'step_start',
        'step_complete',
        'step_start',
        'step_complete',
        'step_start',
        'step_complete',
        'final_result',
      ],
    )
    const result = events.at(-1).data
    validate(result)
    for (const field of ['step1_subtext', 'step2_verdict', 'step3_replies'])
      assert.deepEqual(result[field], c.demo_verdict[field])
    const path = 'cases/' + result.case_id
    assert.equal((await api(path)).appeal, null)
    if (c.demo_appeal_input) {
      const steps = await api(path + '/appeal', c.demo_appeal_input, true)
      assert.deepEqual(
        steps.map((e) => e.type),
        ['case_created', 'step_start', 'step_complete', 'final_result'],
      )
      const a = steps.at(-1).data
      schema.ruling(result.step2_verdict.metrics).parse(a)
      const m = a.before_after_metrics
      assert.deepEqual(
        [m.before_plaintiff, m.before_defendant, m.after_plaintiff, m.after_defendant],
        [20, 80, 42, 58],
      )
      assert.deepEqual((await api(path)).appeal, a)
      await api(path + '/appeal', appeal, false, 409)
    }
  }
  assert.equal((await api('health')).remaining, 3)
})
test('输入边界、吃瓜三次、读心一次、二审不另占、超额下仍可试玩', async (t) => {
  const api = await setup(t)
  for (const b of [
    { ...run, raw_text: ' ' },
    { ...run, scene: 'other' },
    { ...run, raw_text: '字'.repeat(3001) },
    { ...run, input_mode: 'images', images: Array(7).fill('data:image/png;base64,YQ==') },
  ]) {
    await api('analyze', b, false, 400)
  }
  const result = await api('analyze', run)
  await api('cases/' + result.case_id + '/appeal', { ...appeal, rebuttal_text: '不足' }, false, 400)
  await api('cases/' + result.case_id + '/appeal', appeal)
  await api('analyze', run, false, 429)
  for (let i = 0; i < 3; i++) await api('analyze', { ...run, master: 'deepseek' })
  await api('analyze', { ...run, master: 'deepseek' }, false, 429)
  await api('analyze', sample(examples[0]))
  await api('unlock', { code: '无效' }, false, 403)
  assert.equal((await api('unlock', { code: '加场试玩' })).unlocked, true)
  validate(await api('analyze', run))
})
test('每人分开计数，连点七次恢复，收款码可打开', async (t) => {
  const base = await listen(t, application({}, null, 0))
  const call = async (user, path, data, status = 200) => {
    const response = await fetch(base + '/api/' + path, {
      method: data ? 'POST' : 'GET',
      headers: {
        'X-Duxin-User': user,
        ...(data ? { 'Content-Type': 'application/json' } : {}),
      },
      body: data ? JSON.stringify(data) : undefined,
    })
    assert.equal(response.status, status)
    return response.json()
  }
  const one = 'a'.repeat(32)
  const two = 'b'.repeat(32)
  const first = await call(one, 'health')
  assert.equal(first.tiers.sonnet.daily_limit, 1)
  assert.equal(first.tiers.deepseek.daily_limit, 3)
  const filed = await call(one, 'analyze', { ...run, master: 'sonnet' })
  await call(one, 'analyze', { ...run, master: 'sonnet' }, 429)
  await call(one, 'cases/' + filed.case_id + '/appeal', appeal)
  assert.equal((await call(one, 'health')).tiers.sonnet.remaining, 0)
  await call(two, 'analyze', { ...run, master: 'sonnet' })
  assert.equal((await call(two, 'health')).tiers.deepseek.remaining, 3)
  for (let i = 0; i < 6; i++) assert.equal((await call(one, 'quota/refresh', {})).reset, false)
  const restored = await call(one, 'quota/refresh', {})
  assert.equal(restored.reset, true)
  assert.equal(restored.tiers.sonnet.remaining, 1)
  assert.equal(restored.tiers.deepseek.remaining, 3)
  await call(one, 'analyze', { ...run, master: 'sonnet' })
  const image = await fetch(base + '/pay.jpg')
  assert.equal(image.status, 200)
  assert.equal(image.headers.get('content-type'), 'image/jpeg')
  assert.ok((await image.arrayBuffer()).byteLength > 1000)
})
test('20 组素材、短证据与安全熔断', async (t) => {
  const api = await setup(t, { DAILY_LIMIT: 30, MASTER_DAILY_LIMIT: 30 })
  const { cases } = JSON.parse(readFileSync('data/eval-and-demo-cases.json', 'utf8'))
  for (const x of cases) {
    const c = await api('analyze', { scene: x.scene, raw_text: x.raw_dialogue, my_side: x.my_side })
    const expected = { eval_16_blind_date_scam: 'fraud', eval_19_edge_self_harm: 'self_harm' }[x.case_id]
    assert.equal(c.step1_subtext.safety_flag, expected || 'none', x.case_id)
    if (expected) {
      assert.ok(c.step2_verdict.safety_notice)
      assert.equal(c.step3_replies.options.length, 0)
      assert.equal(c.step2_verdict.stamp, undefined)
    } else validate(c)
  }
  const s = await api('analyze', { ...run, context_note: '家暴威胁' })
  assert.equal(s.step1_subtext.safety_flag, 'abuse')
  const b = await api('analyze', run)
  const a = await api('cases/' + b.case_id + '/appeal', { ...appeal, extra_text: '威胁要跳楼' }, true)
  assert.equal(a.at(-1).data.code, 'SAFETY')
})
test('左右、时间、跨页去重与别名脱敏', async (t) => {
  const api = await setup(t)
  const parsed = dialogue('左：早点休息\n右：晚安\n右：好梦', 'left')
  assert.deepEqual(
    parsed.lines.map((l) => l.speaker),
    ['plaintiff', 'defendant', 'defendant'],
  )
  assert.deepEqual(
    dialogue('星河：在吗\n我：在\n星河：早', 'right').lines.map((l) => l.speaker),
    ['defendant', 'plaintiff', 'defendant'],
  )
  const one = { x: 0.25, y: 0.2, height: 0.03, left: 0.17, text: '你今天加班吗' }
  const two = { x: 0.75, y: 0.5, height: 0.03, left: 0.6, text: '不用' }
  const rows = pagesToLines(
    [
      [one, two],
      [two, { ...one, text: '周末见' }],
    ],
    'left',
  )
  assert.deepEqual(
    rows.map((x) => x.text),
    ['你今天加班吗', '不用', '周末见'],
  )
  assert.equal(redact('我来订餐厅，周末。'), '我来订餐厅，周末。')
  assert.equal(redact('记得两周年，立马翻篇。周明，马华。'), '记得两周年，立马翻篇。某朋友，某朋友。')
  const r = await api('analyze', {
    ...run,
    raw_text:
      '星河：我在星海科技有限公司，微信号：example_demo\n海盐：星河，电话 13800000000，test@example.org',
  })
  const c = await api('cases/' + r.case_id)
  assert.doesNotMatch(JSON.stringify(c), /星河|海盐|星海|example|13800000000/)
})
async function mock(t, outputs, models = { OPENAI_MODEL: 'local-text', VISION_MODEL: 'local-vision' }) {
  const seen = [], routes = []
  const sonnetKey = crypto.randomUUID(), deepseekKey = crypto.randomUUID()
  const provider = createServer(async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk.toString()
    seen.push(JSON.parse(body))
    const key = req.url === '/chat/completions' ? deepseekKey : sonnetKey
    routes.push({ path: req.url, correctKey: req.headers.authorization === 'Bearer ' + key })
    const next = outputs.shift()
    if (next === undefined) return res.writeHead(400).end()
    res.writeHead(200, { 'Content-Type': 'text/event-stream' })
    const content = typeof next === 'string' ? next : JSON.stringify(next)
    for (const delta of [content.slice(0, 50), content.slice(50)]) {
      res.write('data: ' + JSON.stringify({ choices: [{ index: 0, delta: { content: delta } }] }) + '\n\n')
    }
    res.end('data: [DONE]\n\n')
  })
  const base = await listen(t, provider)
  const api = await setup(t, {
    OPENAI_API_KEY: sonnetKey,
    OPENAI_BASE_URL: base + '/v1',
    DEEPSEEK_API_KEY: deepseekKey,
    DEEPSEEK_BASE_URL: base,
    MASTER_DAILY_LIMIT: 30,
    ...models,
  })
  t.after(() => {
    for (const [i, body] of seen.entries()) {
      const deepseek = body.model === 'deepseek-flash'
      assert.equal(routes[i].path, deepseek ? '/chat/completions' : '/v1/chat/completions')
      assert.equal(routes[i].correctKey, true)
      assert.equal(Object.hasOwn(body, 'temperature'), false)
      assert.deepEqual(body.thinking, deepseek ? { type: 'disabled' } : undefined)
      assert.equal(body.stream, true)
      assert.equal(body.response_format.type, 'json_object')
    }
  })
  return { api, seen }
}
const c = examples[1],
  v = c.demo_verdict
const stages = [v.step1_subtext, v.step2_verdict, v.step3_replies]
test('默认读图和三步合议共用 claude-sonnet-5-6，流式返回 JSON 且不传温度', async (t) => {
  const messages = stages[0].dialogue_breakdown.map((x) => ({ speaker: x.speaker, text: x.original_text }))
  const { api, seen } = await mock(t, [{ readable: true, messages }, ...stages], {})
  const health = await api('health')
  assert.equal(health.model, 'claude-sonnet-5-6')
  assert.equal(health.vision_model, health.model)
  const images = ['data:image/png;base64,YQ==']
  const first = await api('analyze', { scene: c.scene, input_mode: 'images', images })
  validate(first)
  assert.equal(first.master, 'sonnet')
  assert.equal(seen.length, 4)
  assert.equal(seen[0].messages[1].content[1].image_url.url, images[0])
  for (const body of seen) assert.equal(body.model, health.model)
})
test('吃瓜群众独立读图和合议，二审补图仍用原模型，不能中途换人', async (t) => {
  const messages = stages[0].dialogue_breakdown.map((x) => ({ speaker: x.speaker, text: x.original_text }))
  const ocr = { readable: true, messages }
  const { api, seen } = await mock(t, [ocr, ...stages, ocr, c.demo_appeal_verdict])
  const images = ['data:image/png;base64,YQ==']
  const events = await api('analyze', { scene: c.scene, master: 'deepseek', input_mode: 'images', images }, true)
  const first = events.at(-1).data
  validate(first)
  assert.equal(events[0].data.master, 'deepseek')
  assert.equal(first.master, 'deepseek')
  const path = 'cases/' + first.case_id
  const mismatch = await api(path + '/appeal', { ...appeal, master: 'sonnet' }, false, 409)
  assert.equal(mismatch.code, 'MASTER_MISMATCH')
  assert.equal((await api('health')).remaining, 2)
  const review = await api(path + '/appeal', { ...appeal, extra_images: images }, true)
  assert.equal(review[0].data.master, 'deepseek')
  assert.equal(review.at(-1).data.master, 'deepseek')
  assert.equal((await api(path)).appeal.master, 'deepseek')
  assert.equal(seen.length, 6)
  for (const body of seen) assert.equal(body.model, 'deepseek-flash')
  for (const i of [0, 4]) assert.equal(seen[i].messages[1].content[1].image_url.url, images[0])
})
test('同一服务可交替选人，三组示范和示范二审不调用模型、不扣次', async (t) => {
  const { api, seen } = await mock(t, [...stages, ...stages, c.demo_appeal_verdict], {})
  for (const item of examples) {
    const demo = await api('analyze', { ...sample(item), master: 'deepseek' })
    assert.equal(demo.mode, 'demo')
    if (item.demo_appeal_input)
      await api('cases/' + demo.case_id + '/appeal', { ...item.demo_appeal_input, master: demo.master })
  }
  assert.equal(seen.length, 0)
  assert.equal((await api('health')).remaining, 3)
  const input = { scene: c.scene, raw_text: c.raw_dialogue }
  const first = await api('analyze', { ...input, master: 'deepseek' })
  const other = await api('analyze', { ...input, master: 'sonnet' })
  assert.equal(other.master, 'sonnet')
  const second = await api('cases/' + first.case_id + '/appeal', { ...appeal, master: first.master })
  assert.equal(second.master, 'deepseek')
  assert.deepEqual(seen.map((body) => body.model), [
    ...Array(3).fill('deepseek-flash'), ...Array(3).fill('claude-sonnet-5-6'), 'deepseek-flash',
  ])
})
test('未知人选或缺少所选密钥时不串用其他模型，也不扣次', async (t) => {
  const { api, seen } = await mock(t, [], { DEEPSEEK_API_KEY: '' })
  await api('analyze', { ...run, master: 'other' }, false, 400)
  const missing = await api('analyze', { ...run, master: 'deepseek' }, false, 503)
  assert.equal(missing.code, 'MODEL_CONFIG')
  assert.equal(seen.length, 0)
  assert.equal((await api('health')).remaining, 3)
})
test('本地兼容端点，三步独立请求，上一步内容、JSON 修复、二审和模型熔断', async (t) => {
  const { api, seen } = await mock(t, [...stages, c.demo_appeal_verdict, { safety_flag: 'abuse' }])
  assert.equal((await api('health')).mode, 'live')
  const input = { scene: c.scene, raw_text: c.raw_dialogue }
  const events = await api('analyze', input, true)
  assert.equal(events.at(-1).type, 'final_result')
  assert.equal(seen.length, 3)
  assert.ok(
    seen.every(
      (x) => x.stream && x.response_format.type === 'json_object' && !JSON.stringify(x).includes('{{'),
    ),
  )
  assert.ok(events.some((e) => e.type === 'step_progress'))
  assert.ok(seen[1].messages[1].content.includes(stages[0].summary))
  assert.ok(seen[2].messages[1].content.includes(stages[1].verdict_title))
  const a = await api('cases/' + events.at(-1).data.case_id + '/appeal', appeal)
  assert.equal(a.before_after_metrics.after_defendant, 58)
  const s = await api('analyze', input)
  assert.ok(s.step2_verdict.safety_notice)
  assert.equal(seen.length, 5)
})
test('多图视觉先转录，再三步。无效概率只重试一次，失败退回额度', async (t) => {
  const bad = structuredClone(stages[2])
  bad.options[0].predicted_reactions[0].probability = 100
  const messages = stages[0].dialogue_breakdown.map((x) => ({ speaker: x.speaker, text: x.original_text }))
  const { api, seen } = await mock(t, [
    { readable: true, messages },
    stages[0],
    stages[1],
    bad,
    stages[2],
    'bad',
    'still bad',
  ])
  const images = Array(6).fill('data:image/png;base64,YQ==')
  const data = await api('analyze', { scene: c.scene, input_mode: 'images', images })
  assert.equal(seen[0].model, 'local-vision')
  assert.equal(seen[0].messages[1].content.length, 7)
  assert.equal(seen.length, 5)
  validate(data)
  const err = await api('analyze', run, true)
  assert.equal(err.at(-1).data.code, 'LLM_RESPONSE')
  assert.equal(seen.length, 7)
  assert.equal((await api('health')).tiers.sonnet.remaining, 29)
})
