const ink = '#151513',
  white = '#fffdf4',
  gold = '#ffda44',
  red = '#ff5039',
  blue = '#518bff',
  lime = '#bafa74',
  pink = '#ff917c'
const font = '"PingFang SC","Microsoft YaHei",sans-serif'
const shape = (d, fill = 'none', stroke = ink, width = 4, opacity = 1) => ({
  d,
  fill,
  stroke,
  width,
  opacity,
})
const dot = (x, y, r, fill = ink, stroke = 'none', width = 0) =>
  shape(`M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`, fill, stroke, width)
const label = (text, x, y, size, fill = ink) => ({ text, x, y, size, fill })
const escape = (s) =>
  String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')

// 用同一批路径和坐标生成内嵌 SVG 和 2× Canvas，海报不需要等待外链图片。
export function svg({ w, h, parts, alt, rotate = 0 }, cls) {
  const nodes = parts.map((p) =>
    p.d
      ? `<path d="${p.d}" fill="${p.fill}" stroke="${p.stroke}" stroke-width="${p.width}" opacity="${p.opacity}"/>`
      : `<text x="${p.x}" y="${p.y}" font-size="${p.size}" fill="${p.fill}" text-anchor="middle" dominant-baseline="central" font-weight="900">${escape(p.text)}</text>`,
  )
  const accessibility = alt ? `role="img" aria-label="${escape(alt)}"` : 'aria-hidden="true"'
  return `<svg class="${cls}" viewBox="0 0 ${w} ${h}" ${accessibility} stroke-linecap="round" stroke-linejoin="round"><g transform="rotate(${rotate} ${w / 2} ${h / 2})">${nodes.join('')}</g></svg>`
}
export function paint(ctx, { w, h, parts, rotate = 0 }, x, y, width) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(width / w, width / w)
  ctx.translate(w / 2, h / 2)
  ctx.rotate((rotate * Math.PI) / 180)
  ctx.translate(-w / 2, -h / 2)
  ctx.lineJoin = ctx.lineCap = 'round'
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  for (const p of parts) {
    ctx.globalAlpha = p.opacity ?? 1
    ctx.fillStyle = p.fill
    if (!p.d) {
      ctx.font = `900 ${p.size}px ${font}`
      ctx.fillText(p.text, p.x, p.y)
      continue
    }
    const path = new Path2D(p.d)
    if (p.fill !== 'none') ctx.fill(path)
    if (p.stroke !== 'none') {
      ctx.lineWidth = p.width
      ctx.strokeStyle = p.stroke
      ctx.stroke(path)
    }
  }
  ctx.restore()
}

export function stickerKey(scene, metrics, stamp, ruling) {
  if (ruling) return ruling === 'upheld' ? 'tea' : 'flip'
  const { primary_score: score, defendant_ratio: blame } = metrics
  if (/高危|快跑|劝退/.test(stamp)) return 'run'
  if (scene === 'quarrel') {
    if (/抱抱|安慰/.test(stamp)) return 'tea'
    if (blame === 50) return 'pop'
    return blame > 50 || /答非所问|倒打一耙|甩锅/.test(stamp) ? 'laugh' : 'tea'
  }
  // 职场给的是风险分，方向和暧昧、相亲相反。
  const good = scene === 'workplace' ? 100 - score : score
  if (good <= 20) return 'run'
  if (good >= 75 || /清醒|奔赴|可继续|好心/.test(stamp)) return 'cool'
  if (/算盘|精打细算|抠门/.test(stamp) || (scene === 'blind_date' && good < 45)) return 'math'
  if (/推拉|敷衍|深夜|解闷/.test(stamp) || (scene === 'crush' && good < 45)) return 'bath'
  if (/答非所问|甩锅|画饼/.test(stamp)) return 'laugh'
  return /安慰|抱抱|先哄/.test(stamp) ? 'tea' : 'pop'
}
const quips = {
  bath: '泡发了吧',
  math: '算盘响了',
  run: '连夜撤',
  laugh: '气笑了',
  flip: '反转了!',
  pop: '先吃瓜',
  cool: '稳住了',
  tea: '别内耗',
}
const flash = (x, y, r) =>
  shape(
    `M${x} ${y - r}l${r * 0.3} ${r * 0.7} ${r * 0.7} ${r * 0.3} -${r * 0.7} ${r * 0.3} -${r * 0.3} ${r * 0.7} -${r * 0.3} -${r * 0.7} -${r * 0.7} -${r * 0.3} ${r * 0.7} -${r * 0.3}Z`,
    gold,
    ink,
    2.5,
  )
const line = (d, width = 3.5, color = ink) => shape(d, 'none', color, width)
const face = () => [
  shape(
    'M49 121Q24 117 29 90Q34 60 59 56Q81 51 105 62Q131 75 127 101Q125 119 105 123Q78 130 49 121Z',
    white,
    ink,
    5,
  ),
  shape('M64 60Q48 50 60 47L71 54Q71 40 79 46L80 55Q92 48 91 56L78 62Z', ink, ink, 2),
  line('M42 104l10 1M103 105l10 -1', 7, pink),
]
const eyes = () => [dot(60, 87, 5), dot(96, 87, 5)]
const grin = () => [
  shape('M62 99Q79 104 96 96Q92 116 80 115Q67 115 62 99Z', ink),
  shape('M72 111Q80 105 88 110Q81 117 72 111', red, 'none'),
]
const glasses = (sun = false) => [
  shape('M40 77H73Q76 104 55 100Q42 99 40 77ZM83 77H117Q115 101 100 100Q84 100 83 77Z', sun ? ink : white),
  line('M74 82Q78 79 83 82M40 80L32 77M118 80L125 79'),
  ...(sun
    ? [line('M51 91l7-9M60 90l6-8M94 91l7-9M103 90l6-8', 3, white)]
    : [line('M51 86l13 3M93 89l13-3'), dot(60, 91, 2.7), dot(97, 91, 2.7)]),
]
const paw = (x, y) => [dot(x, y, 10, white, ink, 3.5), line(`M${x - 3} ${y + 2}v5m6-5v5`, 2)]
const body = (fill) => shape('M37 139Q37 108 76 106Q119 108 121 137Q100 149 40 144Z', fill)
const scenes = {
  bath() {
    return [
      line('M19 95C32 79 7 80 23 63M134 97C151 84 125 80 142 60', 5, blue),
      ...face(),
      shape('M56 59Q48 53 52 47L93 48L102 63Z', blue),
      line('M62 54l25 2', 2.5, white),
      dot(60, 87, 12, white, ink, 3.5),
      dot(96, 87, 12, white, ink, 3.5),
      dot(61, 81, 5),
      dot(97, 81, 5),
      line('M48 73l16-4M94 69l16 5M72 105l13-1'),
      shape(
        'M21 118Q13 106 27 106Q31 94 43 103Q58 99 60 115Q79 106 86 117Q97 104 105 110Q125 96 137 117Z',
        white,
      ),
      shape('M22 118L30 140Q35 149 52 148H112Q129 148 135 118Z', blue),
      shape('M18 114H141Q150 120 140 126H19Q9 120 18 114Z', white),
      line('M42 134h26', 3, white),
      ...paw(64, 117),
      shape(
        'M98 113Q88 110 88 102L94 100Q96 88 107 94Q115 99 110 105L123 103Q125 117 102 115Z',
        gold,
        ink,
        3,
      ),
      dot(101, 99, 1.9),
      dot(17, 104, 4, white, ink, 2),
      dot(137, 50, 5, white, blue, 2),
    ]
  },
  math() {
    const p = [
      body(lime),
      ...face(),
      ...glasses(),
      line('M74 106q12 4 17-2M23 64l-7-8M20 73l-10-3'),
      flash(135, 67, 12),
      shape('M34 112H123V149H34Z', gold),
      shape('M40 118H117V143H40Z', white, ink, 2),
    ]
    for (let i = 0; i < 6; i++) {
      const x = 48 + i * 12
      p.push(
        line(`M${x} 118v25`, 1.7),
        line(`M${x - 3} 123h6M${x - 3} ${i % 2 ? 131 : 138}h6`, 5, i % 2 ? red : ink),
      )
    }
    return [...p, ...paw(32, 130), ...paw(124, 121)]
  },
  run() {
    return [
      line('M12 79h23M18 68h24M24 91h13M12 139h16'),
      shape(
        'M69 113Q59 130 48 126L33 118Q22 122 31 136Q68 153 79 130L100 137Q102 150 119 148Q140 147 129 136L118 132Q112 117 98 113Z',
        ink,
      ),
      shape('M39 120Q56 100 78 100L112 114L94 135L63 129L67 119Z', red),
      shape('M88 109L130 102Q146 88 149 104Q148 120 116 121L99 123Z', white),
      shape('M50 99Q32 89 47 68Q63 47 99 53Q123 55 134 77Q150 111 106 112Q64 115 50 99Z', white),
      line('M75 56l-10-7m18 4-2-6M84 71l16 7-16 6M124 70l-12 7 13 5', 4),
      shape('M97 93Q116 81 119 100L97 102Z', red, ink, 3),
      shape('M65 65Q69 82 60 82Q50 80 65 65Z', blue, ink, 2),
      line('M22 110Q20 94 40 100L41 109'),
      shape('M12 111L46 104L52 130L17 136Z', gold),
      line('M16 120l31-6M31 115l1 5'),
      ...paw(49, 107),
    ]
  },
  laugh() {
    return [
      body(gold),
      ...face(),
      line('M43 78Q48 60 66 69M87 79L108 75', 5),
      line('M49 86l17-1M88 87h19'),
      dot(56, 89, 4),
      dot(95, 90, 4),
      ...grin(),
      shape('M117 70Q119 60 112 55Q122 60 127 49Q125 60 136 63Q126 61 123 73Z', red, ink, 2),
      line('M19 93l-8-4M20 103l-9 4M136 96l9-4M136 106l10 4'),
      shape('M38 139Q29 125 45 123L74 130Q89 123 93 132Q98 146 73 145Z', white),
      shape('M104 143Q128 135 112 124Q89 121 61 133Q51 142 68 147Z', white),
      line('M68 138l5 6M74 136l5 7', 2.5),
    ]
  },
  flip() {
    return [
      shape(
        'M15 122L27 99L15 93L24 88L12 70L40 82L48 128M146 123L135 109L148 98L135 94L146 75L112 94L107 127',
        gold,
        ink,
        3,
      ),
      body(red),
      ...face(),
      dot(59, 84, 12, white, ink, 3),
      dot(97, 84, 12, white, ink, 3),
      dot(59, 84, 3),
      dot(97, 84, 3),
      dot(78, 108, 10, ink),
      line('M48 67l10-3M99 65l11 4'),
      shape('M13 131H147V145H13Z', red),
      ...paw(33, 125),
      ...paw(124, 124),
      shape(
        'M46 109L78 118Q70 136 55 131Q43 128 46 109ZM87 121L116 130Q107 147 94 143Q81 141 87 121Z',
        blue,
        ink,
        3.5,
      ),
      line('M76 121l10 3M46 109l-8-10M116 130l2-14'),
      line('M56 124l8-6M95 137l8-7', 3, white),
      line('M133 51l-4 16M145 57l-8 12', 5, red),
    ]
  },
  pop() {
    return [
      body(blue),
      ...face(),
      ...eyes(),
      line('M48 75l14-4M91 72l15 3'),
      dot(79, 102, 5),
      flash(24, 67, 9),
      flash(133, 85, 10),
      shape('M49 118Q37 104 56 104Q59 92 71 103Q83 96 88 105Q102 93 106 108Q123 106 110 119Z', gold, ink, 3),
      line('M60 111q4-6 9-1M83 113q3-8 9-2', 2.5),
      shape('M47 117H113L106 149H55Z', red),
      line('M62 121l4 23M80 121v23M98 121l-4 23', 8, white),
      ...paw(45, 127),
      ...paw(114, 127),
      dot(26, 98, 5, gold, ink, 2),
    ]
  },
  cool() {
    return [
      body(lime),
      ...face(),
      ...glasses(true),
      line('M65 106q11 10 25-1', 4),
      flash(23, 71, 11),
      flash(131, 61, 10),
      shape(
        'M95 127Q108 117 112 100Q117 90 124 101Q127 106 123 114Q151 110 143 125L137 141Q134 148 113 145L95 142Z',
        white,
      ),
      line('M141 124l-10-1M138 134l-10-1'),
      shape('M85 122h16v24H85Z', blue),
      line('M26 131l-11 5M26 119l-14-2'),
    ]
  },
  tea() {
    return [
      body(blue),
      ...face(),
      line('M45 86q8-14 19-1M87 85q8-13 18 0M68 101q8 9 17 0'),
      shape('M15 69Q6 58 24 51L54 48Q78 41 75 55L63 63Q56 71 44 66L28 76Z', white),
      line('M45 66l8-7M54 67l8-8', 2.5),
      shape('M12 52l14-5 11 26-16 7Z', lime, ink, 3),
      shape('M133 73Q109 57 121 51Q128 49 132 57Q140 44 146 55Q149 64 133 73Z', red, ink, 3),
      line('M115 110l11-22', 6),
      shape('M92 109H133L127 148H99Z', gold),
      line('M91 110h43', 7, ink),
      dot(105, 140, 3),
      dot(115, 136, 3),
      dot(121, 142, 3),
      ...paw(94, 125),
      ...paw(130, 122),
    ]
  },
}
export function sticker(key) {
  const alt = quips[key]
  const bubble = 'M22 25Q22 7 44 7H117Q139 7 139 23Q139 38 119 38H103L95 47L90 38H43Q22 38 22 25Z'
  const art = scenes[key]()
  const rim = art.map((p) => line(p.d, p.width + 6, white))
  return {
    w: 160,
    h: 160,
    alt,
    rotate: -4,
    parts: [
      ...rim,
      shape(bubble, gold, white, 9),
      ...art,
      shape(bubble, gold, ink, 3.6),
      label(alt, 80, 22, 21),
    ],
  }
}

const styles = ['体面', '阴阳', '摊牌']
export const replyLabels = (options) =>
  options.map((x, i) => (i === 1 && /俏皮/.test(x.style_label) ? '俏皮' : styles[i]))
export function badge(i) {
  const art = [
    [
      line('M10 21q3-5 6 0M22 21q3-5 6 0M14 28q5 6 10 0', 2.5),
      shape('M31 34L28 24Q29 19 33 24L34 13Q36 9 39 14Q44 12 44 18L43 30Q39 42 31 34Z', lime, ink, 2.5),
      line('M8 6l3 4M19 4v4', 2),
    ],
    [line('M11 20l7 2-7 1M27 22l7-2-1 3M13 29Q25 37 33 27', 3), line('M17 31l11 1', 2)],
    [
      dot(14, 21, 2),
      dot(24, 21, 2),
      line('M15 29h8', 3),
      shape(
        'M29 33L25 22Q26 18 30 21L30 11Q31 8 34 10Q37 4 40 10Q45 9 45 16L44 29Q43 40 29 33Z',
        red,
        ink,
        2.5,
      ),
      line('M35 11v6M40 11v6', 1.8),
    ],
  ]
  return {
    w: 48,
    h: 44,
    alt: '',
    parts: [dot(21, 24, 17, white, ink, 3), line('M10 27h2M27 27h2', 3, pink), ...art[i]],
  }
}
export function reaction(tag) {
  const bad = tag === 'red_flag'
  return {
    w: 32,
    h: 32,
    alt: bad ? '雷点' : tag === 'green_flag' ? '加分' : '留意',
    rotate: bad ? -10 : 9,
    parts: [
      dot(16, 16, 13, bad ? red : tag === 'green_flag' ? lime : gold, ink, 2.5),
      line(bad ? 'M8 10l5 3M19 13l5-3M11 22q5-6 10 0' : 'M9 19q7 10 14 0', 2.6),
      dot(11, 14, 1.8),
      dot(21, 14, 1.8),
    ],
  }
}

// 长气泡优先从句界截取后半段，避免把话说到一半就截掉结论。
export function bubbleExcerpt(value) {
  const chars = Array.from(value)
  if (chars.length <= 48) return value
  const end = chars.slice(-48)
  const cut = end.findIndex((ch) => /[，。？！、,?!\n]/.test(ch))
  if (cut >= 0 && cut < 20) return '…' + end.slice(cut + 1).join('')
  return chars.slice(0, 23).join('') + '…' + chars.slice(-23).join('')
}

// 拐点若也列在红绿旗证据里，按该旗计温；没有方向的拐点算中性。
export function insights(s) {
  const red = new Set(s.red_flags.map((x) => x.evidence_index))
  const green = new Set(s.green_flags.map((x) => x.evidence_index))
  const rows = s.dialogue_breakdown.map((r) =>
    r.tag !== 'turning_point'
      ? r
      : {
          ...r,
          tag: red.has(r.index) ? 'red_flag' : green.has(r.index) ? 'green_flag' : r.tag,
        },
  )
  let temp = 50
  const points = rows.map(({ tag, index }) => {
    temp += tag === 'green_flag' ? 18 : tag === 'red_flag' ? -26 : -3
    return { index, tag, temp }
  })
  const risks = points.filter((p) => p.tag === 'red_flag')
  const low = risks.reduce((a, b) => (!a || b.temp < a.temp ? b : a), null)
  const pivot = s.turning_points.find((p) => risks.some((r) => r.index === p.evidence_index))
  const turn = pivot?.evidence_index ?? low?.index ?? s.turning_points[0]?.evidence_index
  const flags = rows.filter((x) => ['green_flag', 'red_flag'].includes(x.tag))
  const candidates = flags.length ? flags : rows
  const focus = [low?.index, ...s.turning_points.map((p) => p.evidence_index), ...red, ...green]
  const key = candidates.find((x) => x.index === turn) || candidates[0]
  const chosen = new Set()
  const add = (r) => {
    if (r && chosen.size < 3) chosen.add(r.index)
  }
  add(key)
  const opposite = candidates.filter((x) => x.speaker !== key.speaker && x.tag !== key.tag)
  add(opposite.find((x) => green.has(x.index)) || opposite[0])
  for (const id of focus) {
    if (chosen.size === 3) break
    add(candidates.find((x) => x.index === id))
  }
  candidates.forEach(add)
  return {
    rows,
    selected: rows.filter((x) => chosen.has(x.index)),
    points,
    turn,
    red: s.red_flags.length || risks.length,
    green: s.green_flags.length || points.filter((p) => p.tag === 'green_flag').length,
  }
}

const web = {
  ink: 'var(--ink)',
  red: 'var(--red)',
  accent: 'var(--blue)',
  green: 'var(--green)',
  paper: 'var(--card)',
}
const polygon = (xy) => 'M' + xy.map(([x, y]) => x + ' ' + y).join('L') + 'Z'
function short(s) {
  const name = s
    .replace(/^(原告|被告|我方|对方|甲方|乙方|关系)/, '')
    .replace(/^(拉扯)吊人度$/, '$1')
    .replace(/(指数|程度|值)$/, '')
  return Array.from(name || s)
    .slice(0, 4)
    .join('')
}
export function radar(metrics, colors = web) {
  const { ink, red, accent } = colors
  const parts = []
  const alt = metrics.map((m) => m.label + ' ' + m.score).join('，') || '暂无分项'
  if (!metrics.length) parts.push(label(alt, 104, 83, 18, ink))
  if (metrics.length < 3) {
    metrics.forEach(({ label: name, score }, i) => {
      const y = (metrics.length === 1 ? 65 : 37) + i * 72
      parts.push(
        label(short(name) + ' ' + score, 104, y, 17, ink),
        shape(`M18 ${y + 22}h172`, 'none', ink, 9, 0.14),
      )
      if (score) parts.push(line(`M18 ${y + 22}h${1.72 * score}`, 9, accent))
    })
  } else {
    const triangle = metrics.length === 3
    const vertices = triangle
      ? [
          [104, 32],
          [162, 130],
          [46, 130],
        ]
      : [
          [54, 35],
          [154, 35],
          [154, 135],
          [54, 135],
        ]
    const positions = triangle
      ? [
          [104, 13],
          [156, 154],
          [52, 154],
        ]
      : [
          [52, 13],
          [156, 13],
          [156, 157],
          [52, 157],
        ]
    const cy = triangle ? 97 : 85
    const project = ([x, y], k) => [104 + (x - 104) * k, cy + (y - cy) * k]
    for (const k of [1, 0.75, 0.5, 0.25])
      parts.push(shape(polygon(vertices.map((v) => project(v, k))), 'none', ink, 1.5, k === 1 ? 0.42 : 0.19))
    for (const [x, y] of vertices) parts.push(shape(`M104 ${cy}L${x} ${y}`, 'none', ink, 1.5, 0.25))
    const xy = vertices.map((v, i) => project(v, metrics[i].score / 100))
    const path = polygon(xy)
    parts.push(shape(path, red, 'none', 0, 0.34), line(path, 3.5, red))
    xy.forEach(([x, y], i) => {
      const m = metrics[i],
        name = short(m.label)
      const [cx, ty] = positions[i]
      const size = name.length >= 4 && m.score === 100 ? 14 : 15.5
      const dx = (String(m.score).length * 0.61 * size + 5) / 2
      parts.push(
        dot(x, y, 4.4, red, colors.paper, 1.8),
        label(name, cx - dx, ty, size, ink),
        label(String(m.score), cx + (name.length * size) / 2 + 2, ty, size, accent),
      )
    })
  }
  return { w: 208, h: 172, alt, parts }
}

export function trend({ points, turn }, colors = web) {
  const { ink, red, accent, green, paper } = colors
  const parts = []
  for (let x = 12; x <= 196; x += 23) parts.push(shape(`M${x} 48V145`, 'none', ink, 1, 0.13))
  for (let y = 48; y <= 145; y += 24) {
    for (let x = 12; x < 196; x += 10) parts.push(shape(`M${x} ${y}h5`, 'none', ink, 1.4, 0.24))
  }
  const temps = points.map((p) => p.temp)
  const max = Math.max(60, ...temps),
    min = Math.min(40, ...temps)
  const step = 184 / Math.max(1, points.length - 1)
  const coords = points.map((p, i) => [
    points.length === 1 ? 104 : 12 + i * step,
    50 + (90 * (max - p.temp)) / (max - min),
  ])
  if (coords.length > 1) {
    const path = 'M' + coords.map((p) => p.join(' ')).join('L')
    parts.push(shape(path + 'V145H12Z', accent, 'none', 0, 0.1), line(path, 3.7, accent))
  }
  const radius = Math.min(5, step * 0.32)
  let alt = '聊天温度，共' + points.length + '句'
  points.forEach(({ tag, index }, i) => {
    const [x, y] = coords[i]
    if (index === turn) return
    if (radius >= 1.5)
      parts.push(
        dot(x, y, radius, tag === 'red_flag' ? red : tag === 'green_flag' ? green : accent, paper, 2),
      )
  })
  const pos = points.findIndex((p) => p.index === turn)
  if (pos !== -1) {
    const [x, y] = coords[pos],
      cx = Math.max(50, Math.min(158, x))
    parts.push(
      line(`M${x} ${y}V40L${cx} 27`, 2, red),
      dot(x, y, 7, red, paper, 2),
      line(`M${cx - 31} 18h62`, 28, red),
      label('拐点 ' + String(turn).padStart(2, '0'), cx, 18, 16, '#fff'),
    )
    alt += '，第' + turn + '句是拐点'
  } else parts.push(label('没踩雷', 104, 18, 16, green))
  parts.push(label('开聊', 26, 160, 15, ink), label('最后', 181, 160, 15, ink))
  return { w: 208, h: 172, parts, alt }
}
