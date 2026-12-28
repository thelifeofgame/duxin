import { test } from 'node:test'
import assert from 'node:assert/strict'
import { examples } from '../engine.js'
import { verdict } from '../contract.js'
import { badge, bubbleExcerpt, insights, radar, sticker, stickerKey, svg, trend } from '../public/visuals.js'

test('长气泡保留结论且标明省略，短句保留原文', () => {
  const original = examples[2].demo_verdict.step1_subtext.dialogue_breakdown[4].original_text
  assert.match(bubbleExcerpt(original), /^…首付.*房产证.*水电物业.*够大气吧？$/)
  assert.ok([...bubbleExcerpt(original)].length <= 48)
  assert.equal(bubbleExcerpt('谢谢，我再想想。'), '谢谢，我再想想。')
})

test('示范案的精选句按原顺序排列，保留关键拐点和两边发言', () => {
  examples.forEach(({ demo_verdict: d, scene }, i) => {
    const v = d.step2_verdict
    const graph = insights(d.step1_subtext)
    assert.deepEqual(
      graph.selected.map((r) => r.index),
      [
        [1, 2, 7],
        [4, 5, 6],
        [1, 4, 5],
      ][i],
    )
    assert.equal(graph.turn, [7, 4, 5][i])
    assert.equal(graph.red, 3)
    assert.equal(graph.green, 1)
    assert.equal(new Set(graph.selected.map((r) => r.speaker)).size, 2)
    assert.equal(stickerKey(scene, v.metrics, v.stamp.text), ['bath', 'laugh', 'run'][i])
    assert.ok(v.judge_reasoning.length >= 60 && v.judge_reasoning.length <= 80)
    for (const r of graph.rows) assert.ok(r.subtext.length <= 22)
    for (const r of d.step3_replies.options) assert.ok(r.reply_text.length <= 30)
  })
})

test('温度按实际次序累加，单句或全中性时不捏造拐点', () => {
  const series = (...tags) =>
    insights({
      dialogue_breakdown: tags.map((tag, i) => ({ tag, index: i + 1 })),
      red_flags: [],
      green_flags: [],
      turning_points: [],
    })
  const graph = series('green_flag', 'red_flag', 'neutral', 'red_flag')
  assert.deepEqual(
    graph.points.map((p) => p.temp),
    [68, 42, 39, 13],
  )
  assert.equal(graph.turn, 4)
  assert.equal(graph.selected.length, 3)
  assert.match(svg(trend(graph), 'trend'), /拐点 04/)
  for (const n of [1, 8, 180]) {
    const plain = series(...Array(n).fill('neutral'))
    assert.doesNotMatch(svg(trend(plain), 'trend'), /NaN|Infinity|拐点/)
    assert.equal(plain.selected.length, Math.min(n, 3))
  }
})

test('三至四维雷达与零至二维降级，标签转义且不改变模型数据', () => {
  const v = examples[0].demo_verdict.step2_verdict
  const dims = [
    ...v.metrics.sub_metrics,
    { key: 'more', score: 100, label: '<坏标签>', max: 100, level: 'high' },
  ]
  for (let i = 0; i <= 4; i++) {
    const m = { ...v.metrics, sub_metrics: dims.slice(0, i) }
    verdict('score_gauge').parse({ ...v, metrics: m })
    const chart = svg(radar(m.sub_metrics), 'radar')
    assert.doesNotMatch(chart, /NaN|Infinity|<坏标签>/)
    assert.equal(chart.includes('opacity="0.34"'), i >= 3)
  }
  assert.equal(dims[3].label, '<坏标签>')
})

test('八套贴纸、三套徽章与职场反向分数，二审优先匹配', () => {
  const score = (n, scene = 'crush', stamp = '', ruling) =>
    stickerKey(scene, { primary_score: n }, stamp, ruling)
  const quarrel = (n) => stickerKey('quarrel', { defendant_ratio: n }, '')
  const keys = [
    score(30),
    score(35, 'blind_date'),
    score(20),
    quarrel(80),
    score(16, 'blind_date', '', 'partial_reversal'),
    quarrel(50),
    score(90),
    score(90, 'crush', '', 'upheld'),
  ]
  assert.deepEqual(
    keys.map((k) => sticker(k).alt),
    ['泡发了吧', '算盘响了', '连夜撤', '气笑了', '反转了!', '先吃瓜', '稳住了', '别内耗'],
  )
  assert.equal(score(92, 'workplace'), 'run')
  assert.equal(score(18, 'workplace'), 'cool')
  assert.equal(score(55, 'crush', '高危'), 'run')
  assert.equal(score(55, 'crush', '推拉大师'), 'bath')
  assert.equal(score(55, 'blind_date', '精打细算'), 'math')
  assert.equal(score(40, 'crush', '', 'full_reversal'), 'flip')
  for (const v of [...keys.map(sticker), ...[0, 1, 2].map(badge)]) {
    assert.match(svg(v, 'art'), /<path /)
    assert.doesNotMatch(svg(v, 'art'), /NaN|Infinity|undefined|\p{Extended_Pictographic}/u)
  }
})
