import { createServer } from 'node:http'
import { randomUUID, randomInt } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseEnv } from 'node:util'
import { setTimeout as sleep } from 'node:timers/promises'
import { analyze, appeal, examples, templates, stamps, modelName, Problem } from './engine.js'
import { filing, challenge } from './contract.js'

const formats = {
  html: 'text/html',
  css: 'text/css',
  js: 'text/javascript',
  mjs: 'text/javascript',
  svg: 'image/svg+xml',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
}
const invalid = () => new Problem('INVALID_INPUT', '请检查场景、字数和图片数量，再试一次。')
const isLive = (cfg) => Boolean(cfg.OPENAI_API_KEY || cfg.DEEPSEEK_API_KEY)
const day = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Shanghai' })
function indexPage(html, prefix) {
  const base = typeof prefix === 'string' && /^\/[a-zA-Z0-9_-]+$/.test(prefix) ? prefix : ''
  return html
    .replace('<head>', `<head>\n    <meta name="app-base" content="${base}" />`)
    .replace(/\b(src|href)="\/(?!\/)/g, `$1="${base}/`)
}

async function readBody(req) {
  const buffers = []
  let size = 0
  if (!req.headers['content-type']?.startsWith('application/json')) throw invalid()
  for await (const chunk of req) {
    size += chunk.length
    if (size > 28_000_000) throw new Problem('INVALID_INPUT', '文件过大，请压缩后重试。', 413)
    buffers.push(chunk)
  }
  try {
    return JSON.parse(Buffer.concat(buffers).toString())
  } catch {
    throw invalid()
  }
}

function limitOf(value, fallback) {
  if (value == null || value === '') return fallback
  const n = Number(value)
  if (!Number.isSafeInteger(n) || n < 0) throw Error('每日次数应为非负整数')
  return n
}
function quota(cfg, path) {
  const melonMax = limitOf(cfg.DAILY_LIMIT, 3)
  const masterMax = limitOf(cfg.MASTER_DAILY_LIMIT, 1)
  const code = cfg.UNLOCK_CODE || (!isLive(cfg) ? '加场试玩' : '')
  let usage = path && existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {}
  let unlocked = false
  const sync = () => {
    if (path) {
      writeFileSync(path + '.next', JSON.stringify(usage), { mode: 0o600 })
      renameSync(path + '.next', path)
    }
  }
  const roll = () => {
    if (usage.day !== day() || !usage.users) {
      usage = { day: day(), users: {} }
      unlocked = false
    }
  }
  const row = (user) => {
    roll()
    if (!usage.users[user]) usage.users[user] = { deepseek: 0, sonnet: 0, taps: 0 }
    return usage.users[user]
  }
  function status(user = 'anonymous') {
    const item = row(user)
    const deepseek = { daily_limit: melonMax, remaining: Math.max(0, melonMax - item.deepseek) }
    const sonnet = { daily_limit: masterMax, remaining: Math.max(0, masterMax - item.sonnet) }
    return { daily_limit: deepseek.daily_limit, remaining: deepseek.remaining, unlocked, tiers: { deepseek, sonnet } }
  }
  return {
    status,
    unlock(value) {
      status()
      if (!code || code !== value) throw new Problem('INVALID_CODE', '兑换码无效，请核对。', 403)
      unlocked = true
      return status()
    },
    reserve(user, master) {
      const state = status(user)
      if (state.unlocked) return
      const key = master === 'deepseek' ? 'deepseek' : 'sonnet'
      if (!state.tiers[key].remaining)
        throw new Problem('QUOTA_EXCEEDED', '今天的免费次数已用完。', 429)
      const item = row(user)
      item[key]++
      sync()
      return () => {
        item[key]--
        sync()
      }
    },
    // 没有支付回传。同一用户把「我已付款」连点满 7 次，就清空他今天的次数。
    refresh(user) {
      const item = row(user)
      item.taps = (item.taps || 0) + 1
      let reset = false
      if (item.taps >= 7) {
        item.deepseek = 0
        item.sonnet = 0
        item.taps = 0
        reset = true
      }
      sync()
      return { ...status(user), reset }
    },
  }
}
function userOf(req) {
  const raw = req.headers['x-duxin-user']
  return typeof raw === 'string' && /^[a-f0-9]{32}$/.test(raw) ? raw : 'anonymous'
}

export function application(cfg = {}, usageFile = null, delay = 870) {
  const mode = isLive(cfg) ? 'live' : 'demo'
  const count = quota(cfg, usageFile)
  const cases = new Map(),
    active = new Map()
  return createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
    )
    const json = (data, status = 200) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify(data))
    }
    let refund, activeId
    const send = (event, payload) => {
      if (res.headersSent && !res.destroyed)
        res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`)
    }
    try {
      const host = req.headers.host
      if (
        !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ||
        (req.headers.origin && req.headers.origin !== 'http://' + host)
      )
        throw new Problem('LOCAL_ONLY', '请使用本机地址访问。', 403)
      const url = new URL(req.url, 'http://' + host).pathname
      const match = url.match(/^\/api\/cases\/(c_[a-f0-9-]+)(?:\/(appeal|skip))?$/)
      const id = match?.[1]
      for (const [k, c] of cases) if (Date.now() - Date.parse(c.created_at) >= 86400000) cases.delete(k)
      const first = cases.get(id)
      if (req.method === 'GET') {
        if (url === '/api/health')
          return json({
            ok: true,
            mode,
            model: mode === 'live' ? modelName(cfg) : null,
            vision_model:
              mode === 'live'
                ? modelName(cfg, true)
                : process.platform === 'darwin'
                  ? 'Apple Vision'
                  : null,
            ...count.status(userOf(req)),
          })
        if (url === '/api/demo-cases') return json({ cases: examples, templates, stamps })
        if (first && !match[2]) return json(first)
        let file = url.slice(1)
        if (url === '/' || /^\/case\/c_[a-f0-9-]+(\/appeal(-result)?)?$/.test(url)) file = 'index.html'
        const root =
          file === 'qr.mjs'
            ? 'node_modules/qrcode-generator/dist/qrcode.mjs'
            : /^[a-z-]+\.(css|js|svg|html|png|jpe?g|webp)$/.test(file)
              ? 'public/' + file
              : null
        if (root && existsSync(root)) {
          const bytes = file === 'index.html'
            ? indexPage(readFileSync(root, 'utf8'), req.headers['x-forwarded-prefix'] || cfg.BASE_PATH || '')
            : readFileSync(root)
          const type = formats[root.split('.').pop()]
          res.writeHead(200, { 'Content-Type': type + (type.startsWith('image/') ? '' : '; charset=utf-8') })
          return res.end(bytes)
        }
      }
      if (req.method !== 'POST' || !(url === '/api/analyze' || url === '/api/unlock' || url === '/api/quota/refresh' || match?.[2]))
        throw new Problem('NOT_FOUND', '没找到这段聊天。链接可能已过期，或服务重启过了。', 404)
      const body = await readBody(req)
      if (url === '/api/quota/refresh') return json(count.refresh(userOf(req)))
      if (url === '/api/unlock') return json(count.unlock(body?.code))
      if (match?.[2] === 'skip') {
        active.get(id)?.abort()
        return json({ ok: true })
      }
      if (id && !first) throw new Problem('NOT_FOUND', '找不到一审结果了，请重新提交聊天。', 404)
      if (first?.appeal || active.has(id))
        throw new Problem('ALREADY_REVIEWED', '这段聊天已经提交过二审了，回去看看结果吧。', 409)
      const parsed = (id ? challenge : filing).safeParse(body)
      if (!parsed.success) throw invalid()
      const b = parsed.data
      if (first && b.master && b.master !== first.master)
        throw new Problem('MASTER_MISMATCH', '二审沿用一审的锐评师。', 409)
      const example = examples.find((x) => x.case_id === b.demo_case_id)
      if (b.demo_case_id && (!example || example.scene !== b.scene)) throw invalid()
      if (!first && !example) refund = count.reserve(userOf(req), b.master)
      const meta = first ?? {
        case_id: 'c_' + randomUUID(),
        case_no: 'DX-' + day().slice(0, 4) + '-' + String(randomInt(10000)).padStart(4, '0'),
        mode: example ? 'demo' : mode,
        master: b.master,
        scene: b.scene,
        my_side: b.my_side,
        created_at: new Date().toISOString(),
      }
      activeId = meta.case_id
      const controller = new AbortController()
      active.set(activeId, controller)
      const pause = async (factor = 1) => {
        if (!controller.signal.aborted)
          await sleep(delay * factor, null, { signal: controller.signal }).catch(() => {})
      }
      if (body.stream || req.headers.accept?.includes('text/event-stream')) {
        res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'X-Accel-Buffering': 'no' })
        res.flushHeaders()
      }
      let result
      if (first) {
        const data = await appeal(cfg, first, b, send, pause)
        result = {
          ...data,
          case_id: id,
          appeal_id: 'ap_' + randomUUID(),
          case_no: first.case_no + '-二审',
          master: first.master,
          created_at: new Date().toISOString(),
          appellant_role: b.appellant_role,
        }
        first.appeal = result
      } else {
        result = await analyze(cfg, b, example, meta, send, pause)
        if (cases.size >= 300) cases.delete(cases.keys().next().value)
        cases.set(result.case_id, result)
      }
      refund = null
      if (!res.headersSent) return json(result)
      send('final_result', result)
      res.end()
    } catch (e) {
      refund?.()
      const error = e instanceof Problem ? e : new Problem('SERVER_ERROR', '处理失败，请稍后再试。', 500)
      const payload = { code: error.code, message: error.message, retryable: error.code !== 'SAFETY' }
      if (!res.headersSent) return json(payload, error.status)
      send('error', payload)
      res.end()
    } finally {
      if (activeId) active.delete(activeId)
    }
  })
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  process.chdir(fileURLToPath(new URL('.', import.meta.url)))
  const cfg = existsSync('.env') ? parseEnv(readFileSync('.env', 'utf8')) : {}
  if (!cfg.OPENAI_API_KEY && cfg.OPENAI_API_KEY_FILE)
    cfg.OPENAI_API_KEY = readFileSync(cfg.OPENAI_API_KEY_FILE, 'utf8').trim()
  if (cfg.DEEPSEEK_API_KEY_FILE)
    cfg.DEEPSEEK_API_KEY = readFileSync(cfg.DEEPSEEK_API_KEY_FILE, 'utf8').trim()
  const port = Number(process.env.PORT || cfg.PORT || 3120)
  mkdirSync('.local', { recursive: true, mode: 0o700 })
  application(cfg, '.local/usage.json').listen(port, '127.0.0.1', () =>
    console.log(`读心裁判所 http://127.0.0.1:${port} / ${isLive(cfg) ? '真实模型' : '演示模式'}`),
  )
}
