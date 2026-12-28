import { $, esc, icon, modal, toast, scenes, masters, tabs, onTabs, wideTag, num, displayText,
  appPath, casePath, routePath } from './ui.js'
import { mountUpload } from './upload.js'
import { dialogue } from './dialogue.js'
import { showResult, summary, bindCopies } from './results.js'
import { studio, invitation } from './share.js'

let health,
  library,
  active,
  revision = 0
const aliases = new Map()
const save = (key, value) => {
  try {
    localStorage.setItem('dx.' + key, JSON.stringify(value))
  } catch {}
}
const read = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem('dx.' + key)) ?? fallback
  } catch {
    return fallback
  }
}
const clientId = () => {
  let id = read('user', '')
  if (typeof id !== 'string' || !/^[a-f0-9]{32}$/.test(id)) {
    id = crypto.randomUUID().replace(/-/g, '')
    save('user', id)
  }
  return id
}
let pickedMaster = 'sonnet'
let payTimer = 0
const isDark = () => document.documentElement.classList.contains('dark')
function skin(dark) {
  document.documentElement.classList.toggle('dark', dark)
  $('theme').innerHTML = icon(dark ? 'sun' : 'moon')
  document.querySelector('meta[name=theme-color]').content = dark ? '#141413' : '#F6F3EC'
}
skin(read('night', false))
$('archive').innerHTML = icon('history')
$('width').innerHTML = icon('width')
$('theme').onclick = () => {
  skin(!isDark())
  save('night', isDark())
}
$('width').onclick = () => document.body.classList.toggle('full')
$('home').onclick = () => go('/')
$('mode').onclick = () =>
  modal(
    '运行模式',
    `<div class="stack">
  <p>${health?.mode === 'live' ? '你提交的聊天会发给已配置的模型。' : '三段试玩都有现成的结果。你自己的聊天只按关键词演示，截图由运行服务的 Mac 识别。'}</p>
  <p>要用真实模型，在应用目录把 .env.example 复制为 .env，填好地址、模型名和密钥，再重启服务。试玩不调用模型。</p>
  <small>服务不会把截图存到硬盘。结果最多留 24 小时，重启就失效。拿到二审链接的人能看到脱敏后的聊天。</small></div>`,
  )
$('archive').onclick = () => {
  const items = read('history', []).filter((x) => Date.now() - Date.parse(x.created_at) < 86400000)
  modal(
    '最近看过',
    `<small>近 24 小时 · 服务重启后链接失效</small>${items.map((c) => `<button class="hist" data-path="${esc(casePath(c.case_id, c.final ? 'appeal-result' : ''))}"><small>${esc(c.case_no)} · ${esc(c.scene_label)} · ${c.final ? '二审' : '一审'}</small>${esc(displayText(c.title))}</button>`).join('') || '<p>还没看过？先挑一段聊天试玩吧。</p>'}`,
  )
  document.querySelectorAll('.hist').forEach((b) => (b.onclick = () => go(b.dataset.path)))
}
async function request(url, body) {
  const headers = { 'X-Duxin-User': clientId() }
  if (body) headers['Content-Type'] = 'application/json'
  const res = await fetch(appPath(url), {
    method: body ? 'POST' : 'GET',
    headers,
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json()
  if (!res.ok) throw Object.assign(new Error(data.message), data)
  return data
}
function mode(label) {
  $('mode').textContent = label === 'live' ? '真实模型' : '演示模式'
}
function tier(master) {
  return health?.tiers?.[master] || { daily_limit: health?.daily_limit, remaining: health?.remaining }
}
function quota() {
  if (!$('quota')) return
  const row = tier(pickedMaster)
  $('quota').innerHTML = health.unlocked
    ? '今日已解锁'
    : `<span>${esc(masters[pickedMaster] || '')}今日免费 <b>${row.remaining} / ${row.daily_limit}</b></span>`
}
function paywall() {
  clearTimeout(payTimer)
  modal(
    '今日次数已用完',
    `<div class="stack" id="pay"><p>今天的免费次数用完了。微信扫码支付 9.9 元后可以继续。</p>
    <img src="${appPath('/pay.jpg')}" alt="微信支付 9.9 元"></div>`,
  )
  payTimer = setTimeout(() => {
    const box = $('pay')
    if (!box || !$('sheet').open) return
    box.insertAdjacentHTML('beforeend', '<button class="primary" id="paid">我已付款，刷新状态</button>')
    $('paid').onclick = async () => {
      const btn = $('paid')
      if (!btn || btn.disabled) return
      btn.disabled = true
      try {
        const next = await request('/api/quota/refresh', {})
        Object.assign(health, next)
        if (next.reset) {
          $('sheet').close()
          quota()
          toast('次数已恢复')
        } else toast('正在核对付款')
      } catch (err) {
        toast(err.message)
      } finally {
        if ($('paid')) $('paid').disabled = false
      }
    }
  }, 3000)
}
const sideButtons = `<div class="grid2 side" id="side"><button aria-pressed="true"><i class="bubbles"></i>我方在右</button><button aria-pressed="false"><i class="bubbles"></i>我方在左</button></div>`
function home() {
  let master = 'sonnet'
  pickedMaster = master
  const labels = ['有戏吗', '谁理亏', '靠谱吗', '谁背锅'],
    colors = ['#ff806b', '#ffd969', '#ceef7d', '#a8c9ff']
  $('page').innerHTML =
    `<div class="intro"><div><div class="eyebrow">RELATION FILES　/　01</div><h1>这句话，<br>到底<em>什么意思</em>？</h1></div><img src="${appPath('/art.svg')}" alt=""></div>
  ${wideTag('01', '选一个场景', '四选一')}
  <div class="sceneGrid" id="scenes">${Object.entries(scenes)
    .map(
      ([key, name], i) =>
        `<button aria-pressed="${i === 0}"><span class="tile" style="--swatch:${colors[i]}">${icon(key, 21)}</span><b>${name}<small>${labels[i]}</small></b></button>`,
    )
    .join('')}</div>
  ${wideTag('02', '锐评师')}
  <div class="grid2 side" id="master" role="group" aria-label="锐评师">${Object.entries(masters)
    .map(([key, label]) => `<button aria-pressed="${key === master}">${label}</button>`)
    .join('')}</div>
  ${wideTag('03', '放上聊天记录', health.mode === 'live' ? '会发给模型' : '演示不调用模型')}
  <div class="box" id="evidence">${tabs('method', [icon('picture', 16) + '上传截图', icon('text', 16) + '粘贴文字'], 0)}
    <div id="upload"></div><div id="textBox" hidden>
     <textarea id="raw" rows="5" maxlength="3000" aria-label="聊天内容" placeholder="我：周末一起吃饭吗？&#10;TA：到时候再说吧"></textarea>
     <div class="between"><small id="length">0 / 3000</small><div class="row"><button class="tiny" id="format">标出我和 TA</button><button class="tiny" id="clear">清空</button></div></div>
     <small>一条消息一行，开头写我 / TA 或左 / 右。没写就按你先说、两人轮流说来猜。</small>
    </div></div>
  <details id="context"><summary>补充前情（选填，80 字内）</summary><input type="text" id="note" maxlength="80" placeholder="比如，暧昧三周，见过一次面"></details>
  <div class="demoRow"><span>免费试玩</span>${['刚洗完澡', '纪念日翻盘', '首付各半'].map((t, i) => `<button title="${esc(library.cases[i].demo_badge)}" aria-pressed="false">${t}</button>`).join('')}</div>
  ${wideTag('04', '我方在哪边？', '微信 / QQ 默认在右')}${sideButtons}
  <div class="dock"><button class="primary red" id="submit"></button><div class="quota" id="quota"></div></div>
  <p class="disclaimer">仅供娱乐互动 · 非正式法律或专业咨询意见</p>`
  let scene = 'crush',
    side = 'right',
    text = false,
    example
  const raw = $('raw'),
    note = $('note')
  function refresh() {
    example = library.cases.find(
      (c) => text && c.scene === scene && c.raw_dialogue === raw.value && c.context_note === note.value,
    )
    $('length').textContent = raw.value.length + ' / 3000'
    $('submit').innerHTML =
      (example ? '看看这回站谁' : '帮我评评理') + icon('arrow', 22)
    document
      .querySelectorAll('.demoRow button')
      .forEach((el, i) => el.setAttribute('aria-pressed', library.cases[i] === example))
  }
  const images = mountUpload(6, refresh)
  onTabs('scenes', (i) => {
    scene = Object.keys(scenes)[i]
    refresh()
  })
  onTabs('side', (i) => {
    side = i ? 'left' : 'right'
  })
  onTabs('master', (i) => {
    master = Object.keys(masters)[i]
    pickedMaster = master
    quota()
  })
  onTabs('method', (i) => {
    text = !!i
    $('upload').hidden = text
    $('textBox').hidden = !text
    refresh()
  })
  raw.oninput = note.oninput = refresh
  $('clear').onclick = () => {
    raw.value = ''
    note.value = ''
    refresh()
  }
  $('format').onclick = () => {
    const formatted = dialogue(raw.value, side)
      .lines.map((l) => (l.speaker === 'plaintiff' ? '我' : 'TA') + '：' + l.text)
      .join('\n')
    if (formatted.length > 3000) return toast('格式化后超过 3000 字，请先精简')
    raw.value = formatted
    refresh()
  }
  document.querySelectorAll('.demoRow button').forEach(
    (btn, i) =>
      (btn.onclick = () => {
        const c = library.cases[i]
        $('method').children[1].click()
        $('scenes').children[Object.keys(scenes).indexOf(c.scene)].click()
        $('side').children[c.my_side === 'right' ? 0 : 1].click()
        raw.value = c.raw_dialogue
        note.value = c.context_note
        refresh()
        $('submit').scrollIntoView({ block: 'nearest' })
      }),
  )
  $('submit').onclick = () => {
    if (text && !raw.value.trim()) return toast('先粘贴聊天内容，或选一组试玩')
    if (!text && !images()?.length) return toast('先选截图，等小图出来再点')
    if (!example && !health.unlocked && !tier(master).remaining) return paywall()
    trial(
      '/api/analyze',
      {
        scene,
        master,
        my_side: side,
        input_mode: text ? 'text' : 'images',
        raw_text: text ? raw.value : '',
        context_note: note.value,
        images: text ? [] : images(),
        privacy_mask: text || $('cover').checked,
        demo_case_id: example?.case_id,
      },
      null,
    )
  }
  refresh()
  quota()
}

function challenge(c) {
  pickedMaster = c.master
  const input = library.cases.find((x) => x.case_id === c.demo_case_id)?.demo_appeal_input
  const sample = input && {
    rebuttal_text: input.rebuttal_text.replace(/^法官/, ''),
    extra_text: displayText(input.extra_text),
  }
  $('page').innerHTML =
    `<div class="topline"><button id="back">← 一审</button><span class="micro">${c.case_no}</span></div>
    <section class="stack"><div><div class="eyebrow">APPEAL / 02</div><h2 style="margin-top:6px">二审 · 换你来说</h2></div>
    ${summary(c)}
    ${tabs('roles', ['我是对方', '我来补充', '我在旁边看'], 0)}
    <label><b>还漏了哪段？</b> <small>20–800 字</small>
      <textarea id="reason" rows="5" minlength="20" maxlength="800" placeholder="当时怎么说的？哪里让你觉得冤？"></textarea></label>
    ${sample ? '<button class="secondary" id="sample">试试对方的说法</button>' : ''}
    <label>补充文字（选填）<textarea rows="3" maxlength="3000" id="extra" placeholder="可粘贴之前的约定或对话"></textarea></label>
    <div><b>补充截图（选填）</b><div id="upload"></div></div>
    <div id="appealSide" hidden>新图里，一审的「我方」在哪边？${sideButtons}</div>
    <small>${c.is_demo ? '演示不调用模型' : masters[c.master] + ' · 补充内容会发给模型'} · 每段聊天只能二审一次</small>
    <button class="secondary" id="tryToo">我也来测测</button>
    <button class="primary red" id="review">提交二审，看看能不能翻盘</button></section><div id="quota" class="quota"></div>`
  let role = 'defendant',
    side = 'left'
  $('back').onclick = () => go(casePath(c.case_id))
  $('tryToo').onclick = () => go('/')
  onTabs('roles', (i) => {
    role = ['defendant', 'plaintiff', 'jury'][i]
    $('side').children[i === 0 ? 1 : 0].click()
  })
  onTabs('side', (i) => {
    side = i ? 'left' : 'right'
  })
  $('side').children[1].click()
  bindCopies($('page'))
  const images = mountUpload(3, () => {
    $('appealSide').hidden = !images().length
  })
  if (sample)
    $('sample').onclick = () => {
      $('roles').children[0].click()
      $('reason').value = sample.rebuttal_text
      $('extra').value = sample.extra_text
    }
  $('review').onclick = () => {
    const text = $('reason').value.trim()
    if (text.length < 20) return toast('请写下至少 20 字的理由')
    if (!images()) return toast('请等截图处理完成')
    trial(
      '/api/cases/' + c.case_id + '/appeal',
      {
        master: c.master,
        appellant_role: role,
        rebuttal_text: text,
        extra_text: $('extra').value,
        extra_images: images(),
        my_side: side,
        use_demo_appeal:
          role === 'defendant' &&
          sample?.rebuttal_text === text &&
          sample.extra_text === $('extra').value &&
          !images().length,
      },
      c,
    )
  }
  quota()
}
async function stream(url, data, receive, signal) {
  const res = await fetch(appPath(url), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream', 'X-Duxin-User': clientId() },
    body: JSON.stringify({ ...data, stream: true }),
    signal,
  })
  if (!res.ok) {
    const err = await res.json()
    throw Object.assign(new Error(err.message), err)
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = '',
    result
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += value
    const frames = buffer.split('\n\n')
    buffer = frames.pop()
    for (const frame of frames) {
      const [event, row] = frame.split('\n')
      if (!row?.startsWith('data: ')) continue
      const key = event.slice(7),
        payload = JSON.parse(row.slice(6))
      if (key === 'error') throw Object.assign(new Error(payload.message), payload)
      if (key === 'final_result') result = payload
      else receive(key, payload)
    }
  }
  if (!result) throw Error('连接中断，请重试。')
  return result
}
async function trial(url, body, first) {
  if (active) return
  const controller = (active = new AbortController())
  const form = document.createElement('div')
  form.hidden = true
  form.append(...$('page').childNodes)
  const steps = first ? ['再听听另一边'] : ['话里有话吗？', '这回站谁？', '接下来怎么回？']
  $('page').innerHTML =
    `<div class="trial"><div class="between"><span id="number" class="micro">让我看看…</span><button id="skip" hidden>跳过动画</button></div>
    <h2>${first ? '二审' : '帮你评评理'}<br>${scenes[first?.scene || body.scene]}</h2>
    ${steps.map((name, i) => `<div class="stage"><b>${num(i)}　${name}</b><p></p></div>`).join('')}</div>`
  $('page').append(form)
  scrollTo(0, 0)
  let stage,
    i = -1
  try {
    const result = await stream(
      url,
      body,
      (type, d) => {
        if (type === 'case_created') {
          mode(d.mode)
          $('number').textContent = 'CASE NO. ' + d.case_no
          $('skip').hidden = d.mode !== 'demo'
          $('skip').onclick = () => {
            request('/api/cases/' + d.case_id + '/skip', {}).catch(() => {})
            $('skip').hidden = true
          }
        } else if (type === 'step_start') {
          stage = document.querySelectorAll('.stage')[++i]
          stage.classList.add('now')
          stage.lastElementChild.textContent =
            !i && (body.images?.length || body.extra_images?.length)
              ? '正在按顺序识别截图，首次识别可能稍慢…'
              : d.label
        } else if (type === 'step_progress')
          stage.lastElementChild.textContent = '还在写，已经 ' + d.characters + ' 字了…'
        else if (type === 'step_complete') {
          stage.className = 'stage done'
          stage.firstElementChild.append('　✓')
          stage.lastElementChild.textContent = d.teaser
        }
      },
      controller.signal,
    )
    if (controller.signal.aborted) return
    if (!first && body.raw_text) aliases.set(result.case_id, dialogue(body.raw_text, body.my_side).aliases)
    go(casePath(result.case_id, first ? 'appeal-result' : ''))
  } catch (e) {
    if (controller.signal.aborted) return
    $('page').replaceChildren(...form.childNodes)
    if (e.code === 'QUOTA_EXCEEDED') {
      const key = first?.master || body.master
      if (health.tiers?.[key]) health.tiers[key].remaining = 0
      quota()
      return paywall()
    }
    modal(
      e.code === 'SAFETY' ? '已暂停评议' : '这次没有完成',
      `<div class="stack"><p>${esc(e.message)}</p>
      ${e.code === 'SAFETY' ? '' : `<button class="primary" id="retry">重试</button><button class="secondary" id="change">改贴文字</button>`}</div>`,
    )
    if ($('retry'))
      $('retry').onclick = () => {
        $('sheet').close()
        $(first ? 'review' : 'submit').click()
      }
    if ($('change'))
      $('change').onclick = () => {
        $('sheet').close()
        if (first) $('extra').focus()
        else {
          $('method').children[1].click()
          $('raw').focus()
        }
      }
  } finally {
    if (active === controller) active = null
  }
}
function go(path) {
  history.pushState(null, '', appPath(path))
  route()
}
async function route() {
  const v = ++revision
  active?.abort()
  active = null
  $('sheet').close()
  $('page').replaceChildren()
  scrollTo(0, 0)
  try {
    const [, section, id, view] = routePath().split('/')
    const [status, data, c] = await Promise.all([
      request('/api/health'),
      library || request('/api/demo-cases'),
      section === 'case' ? request('/api/cases/' + id) : null,
    ])
    if (v !== revision) return
    health = status
    library = data
    mode(c?.mode || health.mode)
    if (!c) return home()
    const final = !!c.appeal && (view === 'appeal-result' || view === 'appeal')
    if (view === 'appeal' && !c.appeal && !c.step2_verdict.safety_notice) return challenge(c)
    const item = {
      case_id: id,
      case_no: c.case_no,
      scene_label: c.scene_label,
      created_at: c.created_at,
      final: !!c.appeal,
      title: c.appeal?.ruling_label || c.step2_verdict.stamp?.text || '安全提醒',
    }
    save('history', [item, ...read('history', []).filter((x) => x.case_id !== id)].slice(0, 30))
    const options = { library, aliases: aliases.get(id) ?? {}, get dark() { return isDark() } }
    showResult(
      c,
      final,
      go,
      (record, last, only) => studio(record, last, options, only),
      (record) => invitation(record, options, go),
    )
  } catch (err) {
    const gone = err.code === 'NOT_FOUND'
    $('page').innerHTML =
      `<div class="stack" style="margin-top:24px"><p>${esc(err.message)}</p><button id="return" class="primary">${gone ? '我也来测测' : '回首页'}</button></div>`
    $('return').onclick = () => go('/')
  }
}
window.onpopstate = route
route()
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)')
let downEl = null
let downAt = 0
let upTimer = 0
const releasePress = () => {
  const el = downEl
  if (!el) return
  const wait = Math.max(0, 90 - (performance.now() - downAt))
  clearTimeout(upTimer)
  const clear = () => {
    el.classList.remove('pressed')
    if (downEl === el) downEl = null
  }
  if (wait <= 0) clear()
  else upTimer = setTimeout(clear, wait)
}
document.addEventListener(
  'pointerdown',
  (event) => {
    if (reduceMotion.matches) return
    const el = event.target.closest?.('button, .file')
    if (!el || el.disabled) return
    clearTimeout(upTimer)
    if (downEl && downEl !== el) downEl.classList.remove('pressed')
    downEl = el
    downAt = performance.now()
    el.classList.add('pressed')
  },
  { passive: true },
)
for (const type of ['pointerup', 'pointercancel', 'pointerleave'])
  document.addEventListener(type, releasePress, { passive: true })
