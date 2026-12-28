import qrcode from './qr.mjs'
import { num } from './ui.js'
import { badge, bubbleExcerpt, paint, radar, reaction, sticker, trend } from './visuals.js'

const sans = '"PingFang SC","Microsoft YaHei",sans-serif'
const serif = '"Noto Serif SC","Songti SC","STSong",serif'
const mono = '"SF Mono",ui-monospace,monospace'
const disclaimer = '仅供娱乐互动 · 非正式法律或专业咨询意见'
const cut = (s, n) =>
  Array.from(s).length <= n
    ? s
    : Array.from(s)
        .slice(0, n - 1)
        .join('') + '…'

export async function poster(d, { format, night, mask, challenge, aliases }) {
  await document.fonts.ready
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  const tall = format === '9x16',
    long = format === 'long'
  const qrSize = tall ? 112 : 128
  const paper = night ? '#141413' : '#f6f3ec',
    ink = night ? '#fff9e9' : '#141413'
  const red = night ? '#ff614e' : '#d93829',
    accent = night ? '#cbfa73' : '#2563eb'
  const soft = night ? '#292927' : '#eae6dc',
    muted = night ? '#c5bfae' : '#625d55'
  const left = 30,
    right = tall ? 442 : 510,
    w = right - left
  const role = (id) =>
    cut(
      (!mask && aliases[id] && !/[@.\d:/]|微信|vx/i.test(aliases[id]) && aliases[id]) ||
        (id === 'plaintiff' ? '甲方' : '乙方'),
      8,
    )
  const setFont = (size, family = sans, weight = 750) => (ctx.font = `${weight} ${size}px ${family}`)
  function text(s, x, y, size = 16, color = ink, family = sans, align = 'left', max = w, weight = 750) {
    setFont(size, family, weight)
    ctx.fillStyle = color
    ctx.textAlign = align
    ctx.textBaseline = 'middle'
    ctx.fillText(s, x, y, max)
  }
  function rect(x, y, b, h, color, r = 0) {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.roundRect(x, y, b, h, r)
    ctx.fill()
  }
  function wrap(s, max, size, family, weight = 700) {
    setFont(size, family, weight)
    const lines = []
    let current = ''
    for (const ch of s.match(/TA|\d+(?::\d+)?%?|./gsu) || []) {
      const closing = /^[，。！？；、：,.:!?…）”」%]$/.test(ch)
      if (ch === '\n' || (!closing && ctx.measureText(current + ch).width > max)) {
        const open = current.match(/[“「（]$/)?.[0] || ''
        if (open) current = current.slice(0, -1)
        if (current) lines.push(current)
        current = open
      }
      if (ch !== '\n') current += ch
    }
    if (current) lines.push(current)
    return lines
  }
  function section(y, n, title) {
    rect(left, y - 12, 32, 24, ink, 4)
    text(n, left + 16, y, 14, paper, mono, 'center')
    text(title, left + 41, y, 18)
    rect(left + 168, y, w - 168, 1, ink)
  }
  function stamp(cx, cy, width) {
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(-0.17)
    ctx.scale(width / 170, width / 170)
    ctx.strokeStyle = red
    for (const [b, h, l, r] of [
      [166, 82, 5, 12],
      [153, 69, 1.5, 8],
    ]) {
      ctx.lineWidth = l
      ctx.beginPath()
      ctx.roundRect(-b / 2, -h / 2, b, h, r)
      ctx.stroke()
    }
    text(d.stamp, 0, -9, 34, red, serif, 'center', 143, 950)
    text(d.final ? '二 审 结 果' : '读 心 裁 判 所', 0, 21, 12, red, sans, 'center')
    ctx.restore()
  }
  const top = tall ? 157 : 32
  function header() {
    rect(left, top - 12, 29, 24, red, 6)
    ctx.fillStyle = '#fff'
    ctx.beginPath()
    ctx.ellipse(left + 14.5, top, 10, 6, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#141413'
    ctx.beginPath()
    ctx.arc(left + 15, top, 5, 0, Math.PI * 2)
    ctx.fill()
    text('读心裁判所', left + 37, top, 19, ink, serif)
    text(
      d.scene + '  /  ' + (challenge ? '二审邀请' : d.final ? '一审 vs 二审' : '大家评评理'),
      right,
      top,
      14,
      ink,
      sans,
      'right',
    )
    rect(left, top + 22, w, 2.5, ink)
  }
  function headline(y, width) {
    const s = challenge ? '不服？来二审' : d.headline
    const chars = Array.from(s)
    const len = chars.length
    let splitAt = Math.ceil(len / 2)
    if (/[，。！？、”」]/.test(chars[splitAt]) || (chars[splitAt - 1] === 'T' && chars[splitAt] === 'A'))
      splitAt--
    const rows = s.includes('\n')
      ? s.split('\n')
      : len > 7
        ? [chars.slice(0, splitAt).join(''), chars.slice(splitAt).join('')]
        : [s]
    const available = w - width - 6
    const size = Math.min(tall ? 45 : 49, Math.floor(available / Math.max(...rows.map((x) => x.length))))
    if (rows.length > 1) {
      ctx.save()
      ctx.translate(left, y + size * 0.87)
      ctx.rotate(-0.03)
      rect(0, 0, Math.min(available, rows[1].length * size), size * 0.19, night ? '#a63222' : '#ff927a')
      ctx.restore()
    }
    rows.forEach((l, i) =>
      text(l, left, y + (i - (rows.length - 1) / 2) * size * 1.13, size, ink, serif, 'left', available, 950),
    )
    const gap = rows.length > 1 ? (tall ? 91 : 109) : (tall ? 76 : 94)
    stamp(left + (tall ? 68 : 81), y + gap, tall ? 124 : 148)
    paint(ctx, sticker(d.sticker), right - width, top + (tall ? 32 : 43), width)
  }
  function bar(y) {
    const ratio = d.after
    const first = d.split ? role('plaintiff') : d.label,
      second = d.split ? role('defendant') : '满分 100'
    text(first, left, y, 17, ink, sans, 'left', w * 0.38)
    text(second, right, y, 17, ink, sans, 'right', w * 0.38)
    if (d.final) {
      const before = d.split ? d.before + ' : ' + (100 - d.before) : d.before + ' 分'
      text('一审  ' + before, left, y - 34, 17, muted, sans, 'left', 144)
      const start = left + 152
      rect(start, y - 38, w - 152, 8, d.split ? red : soft, 3)
      rect(start, y - 38, ((w - 152) * d.before) / 100, 8, d.split ? accent : red, 3)
      text('二审', (right + left) / 2, y, 16, red, sans, 'center')
    }
    if (d.split) {
      text(ratio + '%', left, y + 53, 69, accent, mono, 'left', w * 0.43, 950)
      text('VS', (left + right) / 2, y + 55, 20, ink, mono, 'center')
      text(100 - ratio + '%', right, y + 53, 69, red, mono, 'right', w * 0.43, 950)
    } else {
      text(ratio, left, y + 53, 82, red, mono, 'left', w * 0.55, 950)
      for (let i = 0; i < 14; i++)
        rect(right - 14 * 14 + i * 14, y + 30, 9, 45, i < Math.round(ratio * 0.14) ? red : soft, 1)
    }
    const x = Math.round((w * ratio) / 100)
    rect(left, y + 98, w, 13, d.split ? red : soft, 4)
    if (x) rect(left, y + 98, x, 13, d.split ? accent : red, 4)
    if (x > 5 && x < w - 5) rect(left + x - 2, y + 98, 4, 13, paper)
  }
  function drawQr(url, x, y, size) {
    const code = qrcode(0, 'Q')
    code.addData(url)
    code.make()
    const n = code.getModuleCount()
    const quiet = 4
    const total = n + quiet * 2
    const unit = Math.max(1, Math.floor((size * 2) / total)) / 2
    const edge = total * unit
    const ox = x + (size - edge) / 2
    const oy = y + (size - edge) / 2
    ctx.save()
    ctx.fillStyle = '#fff'
    ctx.strokeStyle = '#141413'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.roundRect(x, y, size, size, 8)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#111'
    for (let r = 0; r < n; r++)
      for (let c = 0; c < n; c++)
        if (code.isDark(r, c)) ctx.fillRect(ox + (c + quiet) * unit, oy + (r + quiet) * unit, unit, unit)
    ctx.restore()
  }
  function footer(y) {
    const url = challenge ? d.link : d.open || d.link
    const room = w - qrSize - 14
    rect(left, y, w, 1.5, ink)
    text('读心裁判所 · 趣味关系评议', left, y + 20, 15, ink, sans, 'left', room)
    text(disclaimer, left, y + 42, 12, muted, sans, 'left', room, 500)
    const label = '我也来测测'
    setFont(16, sans, 800)
    const pillW = Math.min(room, ctx.measureText(label).width + 28)
    const pillH = 32
    const pillY = y + qrSize - pillH - 2
    const hint = (mask ? '已脱敏 · ' : '请核对隐私 · ') + (challenge ? '扫码补充你的说法' : '扫码打开这份结果')
    text(hint, left, pillY - 16, 13, red, sans, 'left', room, 650)
    rect(left, pillY, pillW, pillH, red, 16)
    text(label, left + pillW / 2, pillY + pillH / 2, 16, '#fff', sans, 'center', pillW - 16, 800)
    drawQr(url, right - qrSize, y + 8, qrSize)
  }
  function cover() {
    header()
    headline(top + (tall ? 82 : 108), tall ? 187 : 222)
    const scoreY = top + (tall ? 235 : 296) + (d.final ? 36 : 0)
    bar(scoreY)
    const bottom = (tall ? 748 : 720) - (qrSize + 36)
    const q = challenge ? '你还记得哪段？也贴出来看看。' : d.quotes[0]
    let size = tall ? 25 : 29
    const chars = Array.from(cut(q, 28))
    const clauses = q.match(/^(.{5,15}?[，：。！？、])(.{5,15})$/)
    const rows =
      chars.length <= 13
        ? [q]
        : clauses
          ? clauses.slice(1)
          : [
              chars.slice(0, Math.ceil(chars.length / 2)).join(''),
              chars.slice(Math.ceil(chars.length / 2)).join(''),
            ]
    const start = scoreY + 111
    const space = bottom - start
    if (size * 1.3 * rows.length > space - 8) size = Math.max(18, Math.floor((space - 8) / (rows.length * 1.3)))
    const cy = start + space / 2
    const leading = size * 1.3
    rect(left, cy - (leading * rows.length) / 2, 5, leading * rows.length, red, 2)
    rows.forEach((s, i) =>
      text(s, left + 17, cy + leading * (i - (rows.length - 1) / 2), size, ink, serif, 'left', w - 22, 900),
    )
    footer(bottom)
  }
  const chartColors = { ink, red, accent, paper, green: night ? '#cbfa73' : '#168451' }
  function chartPanel(y) {
    const graphW = 220,
      center = left + w / 2
    const x1 = left + graphW / 2,
      x2 = right - graphW / 2
    text('关系雷达', x1, y, 17, ink, sans, 'center')
    text('聊天温度', x2, y, 17, ink, sans, 'center')
    rect(center, y - 7, 1.5, 208, soft)
    paint(ctx, radar(d.dimensions, chartColors), left, y + 20, graphW)
    paint(ctx, trend(d.chart, chartColors), right - graphW, y + 20, graphW)
    for (const [i, key] of ['red', 'green'].entries()) {
      const x = i ? center + 6 : center - 122
      rect(x, y + 217, 116, 34, i ? '#d5f59e' : '#ffd6c9', 17)
      paint(ctx, reaction(key + '_flag'), x + 10, y + 221, 26)
      text((i ? '加分 ' : '雷点 ') + d.chart[key], x + 43, y + 234, 16, '#141413', sans, 'left', 66)
    }
  }
  function full(draw) {
    let y = 472 + (d.final ? 36 : 0)
    if (draw) {
      header()
      headline(140, 222)
      bar(327 + (d.final ? 36 : 0))
      section(y, '01', d.final ? '一审局势图解' : '局势图解')
      chartPanel(y + 40)
    }
    y += 328
    if (draw) section(y, '02', '判官速评')
    y += 43
    for (const [i, q] of d.quotes.slice(0, 2).entries()) {
      if (draw) {
        text(num(i), left, y, 16, red, mono)
        text(q, left + 34, y, 22, ink, serif, 'left', w - 34, 900)
      }
      y += 34
    }
    y += 4
    const review = mask && !d.sample ? d.reasoning.replace(/“[^”]+”/g, '「原话已隐藏」') : d.reasoning
    const lines = wrap(cut(review, 88), w, 18, sans, 560)
    for (const line of lines) {
      if (draw) text(line, left, y, 18, muted, sans, 'left', w, 560)
      y += 27
    }
    y += 24
    if (draw) section(y, '03', '高能名场面')
    y += 30
    for (const item of d.lines) {
      const { right: end, tag } = item
      const msg = mask && !d.sample ? item.phrase : item.text.replace(/^（\d\d?:\d\d）/, '')
      const bubbles = wrap(bubbleExcerpt(msg), 370, 17, sans)
      const height = 24 * bubbles.length + 18
      if (draw) {
        const width = Math.min(400, Math.max(...bubbles.map((l) => ctx.measureText(l).width), 72) + 30)
        const x = end ? right - width : left
        const active = item.role === 'plaintiff'
        const fill = active ? '#d5f59e' : soft
        const align = end ? 'right' : 'left'
        const anchor = end ? right : left
        const pivot = item.index === d.chart.turn
        text(
          `${num(item.index - 1)} / ${role(item.role)}${pivot ? '  ·  拐点' : ''}`,
          anchor,
          y + 4,
          14,
          pivot ? red : muted,
          sans,
          align,
          240,
        )
        rect(x, y + 19, width, height, ink, 14)
        rect(x, y + 17, width, height, ink, 14)
        rect(x + 1.5, y + 18.5, width - 3, height - 3, fill, 13)
        bubbles.forEach((l, i) =>
          text(l, x + 15, y + 38 + 24 * i, 17, active ? '#141413' : ink, sans, 'left', width - 30, 700),
        )
        const cy = y + height + 40
        paint(ctx, reaction(tag), end ? right - 27 : left, cy - 13, 26)
        text(item.line, anchor + (end ? -33 : 33), cy, 16, muted, sans, align, w - 36, 630)
      }
      y += height + 72
    }
    y += 9
    if (draw) section(y, '04', d.final ? '一审嘴替速抄' : '嘴替速抄')
    y += 28
    d.reply.forEach((r, i) => {
      const rows = wrap(r, w - 112, 17, sans, 650)
      const h = rows.length * 23 + 23
      if (draw) {
        rect(left, y, w, h, soft, 19)
        paint(ctx, badge(i), left + 9, y + h / 2 - 17, 37)
        text(d.styleLabels[i], left + 52, y + h / 2, 16, accent)
        rows.forEach((l, j) => text(l, left + 97, y + 23 + j * 23, 17, ink, sans, 'left', w - 112, 650))
      }
      y += h + 10
    })
    return y + 8
  }
  const contentHeight = long ? full(false) : 0
  const footRoom = qrSize + 40
  const scale = long ? Math.min(1, (2100 - footRoom) / contentHeight) : 1
  const height = long
    ? Math.min(2100, Math.max(1200, Math.ceil(contentHeight * scale) + footRoom))
    : tall
      ? 960
      : 720
  canvas.width = 1080
  canvas.height = height * 2
  ctx.scale(2, 2)
  rect(0, 0, 540, height, paper)
  ctx.globalAlpha = 0.038
  for (let i = 0; i < height * 14; i++) rect((i * 137.573) % 540, (i * i * 17.149) % height, 1, 1, ink)
  ctx.globalAlpha = 1
  if (long) {
    ctx.save()
    ctx.scale(1, scale)
    full(true)
    ctx.restore()
    footer(height - footRoom + 16)
  } else cover()
  return canvas
}
