import { $, icon, esc, copy, stamp, metric, wideTag, tabs, onTabs, num, displayText, casePath, masters } from './ui.js'

import {
  insights,
  stickerKey,
  svg,
  sticker,
  trend,
  radar,
  badge,
  reaction,
  replyLabels,
  bubbleExcerpt,
} from './visuals.js'

function stats(m, before) {
  const split = m.primary_type === 'split_bar'
  const value = split ? m.plaintiff_ratio : m.primary_score
  const track = (n) => `<div class="track ${split ? 'split' : ''}"><i style="--value:${n}%"></i></div>`
  return `<div class="stats">
    <div class="between"><b>${split ? '我方责任' : esc(displayText(m.primary_label))}</b><b>${split ? '对方责任' : '满分 100'}</b></div>
    ${before ? `<div class="prior">一审 · ${esc(metric(before))}${track(split ? before.plaintiff_ratio : before.primary_score)}</div>` : ''}
    <div class="between"><strong>${value}${split ? '%' : ''}</strong>${before ? '<b class="second">二审</b>' : ''}${split ? `<strong>${100 - value}%</strong>` : ''}</div>
    ${track(value)}
  </div>`
}
function hero(c, a) {
  const v = c.step2_verdict
  const key = stickerKey(c.scene, v.metrics, v.stamp.text, a?.ruling_type)
  const title = esc(displayText(a?.final_verdict_title || v.verdict_title))
  const heading = c.demo_case_id
    ? title.replace(/^(失联六小时|忘订餐厅|包水电|礼物早买了)(.{2,6}，)(嘴硬)?(.{3,7})$/, '$1<br>$2$3<br>$4')
    : title
  return `<div class="heroTitle"><div><h1>${heading}</h1>
    ${stamp(a?.stamp || v.stamp)}</div>${svg(sticker(key), 'sticker')}</div>`
}
function charts(m, chart) {
  return `<div class="charts">
    <div><b>关系雷达</b>${svg(radar(m.sub_metrics), 'radar')}</div>
    <div><b>聊天温度</b>${svg(trend(chart), 'trend')}</div>
    </div><div class="tally"><span class="tag red_flag">${svg(reaction('red_flag'), 'face')}雷点 ${chart.red}</span>
    <span class="tag green_flag">${svg(reaction('green_flag'), 'face')}加分 ${chart.green}</span></div>`
}
const highlight = (text) => esc(displayText(text)).replace(/“([^”]{1,80})”/g, '<mark>“$1”</mark>')
const quoteList = (list) =>
  `<div class="quotes">${list.map((q, i) => `<button data-copy="${esc(displayText(q))}"><i>${num(i)}</i><span><b>${esc(displayText(q))}</b></span>${icon('copy', 14)}</button>`).join('')}</div>`
function transcript(c, chart) {
  return (chart?.rows || c.step1_subtext.dialogue_breakdown)
    .map((r, i) => {
      const me = r.speaker === 'plaintiff',
        right = me === (c.my_side === 'right')
      const fold = chart && !chart.selected.includes(r)
      const brief = chart ? bubbleExcerpt(r.original_text) : r.original_text
      const text =
        brief === r.original_text
          ? esc(brief)
          : `<span class="brief">${esc(brief)}</span><span class="complete">${esc(r.original_text)}</span>`
      return `<div class="line ${right ? 'right' : ''} ${me ? 'mine' : ''}" ${fold ? 'hidden' : ''}>
      <small>${num(i)} / ${me ? '我方' : '对方'}${chart?.turn === r.index ? '<b>拐点</b>' : ''}</small>
      <div class="bubble">${text}</div>
      <p>${svg(reaction(r.tag), 'face')}<span>${esc(displayText(r.subtext))}</span></p></div>`
    })
    .join('')
}
export function summary(c) {
  const v = c.step2_verdict
  return `<details class="box"><summary>一审 · ${esc(v.stamp.text)}　${esc(metric(v.metrics))}</summary>
    <h2>${esc(v.verdict_title)}</h2>${quoteList(v.quotes)}<details><summary>展开脱敏对话</summary>${transcript(c)}</details></details>`
}
export function bindCopies(parent) {
  parent.querySelectorAll('button[data-copy]').forEach((btn) => (btn.onclick = () => copy(btn.dataset.copy)))
}
function replyPanel(r) {
  return `<small>${esc(r.goal)}</small><blockquote>${esc(r.reply_text)}</blockquote>
  <button class="primary" data-copy="${esc(r.reply_text)}">${icon('copy')} 复制这句</button>
  <b>TA 会怎么回？</b>
  ${r.predicted_reactions
    .map(
      (x) => `<details><summary>
    <strong>${x.probability}%</strong><span>${esc(x.reaction_label)}</span>
    <i style="--value:${x.probability}%"></i></summary>
    <p>「${esc(x.likely_reply)}」</p><small>${esc(x.subtext)}</small>
    <p><b>接招　</b>${esc(x.counter_move)}</p><button class="tiny" data-copy="${esc(x.counter_move)}">${icon('copy', 14)} 复制接招</button></details>`,
    )
    .join('')}`
}
function finalCard(c) {
  const a = c.appeal,
    m = a.before_after_metrics,
    before = c.step2_verdict.metrics
  const after = {
    ...before,
    plaintiff_ratio: m.after_plaintiff,
    defendant_ratio: m.after_defendant,
    primary_score: m.after_score,
  }
  const evidence = (list, cls, title) =>
    list.length
      ? `<div><span class="tag ${cls}">${title}</span>${list.map((l) => `<p>${highlight(l)}</p>`).join('')}</div>`
      : ''
  return `<div class="paperCard shake"><span class="tag ${a.ruling_type === 'upheld' ? 'good' : 'gold'}">二审 · ${esc(displayText(a.ruling_label))}</span>
    ${c.is_demo ? '' : `<small>${masters[c.master]}</small>`}
    ${hero(c, a)}${stats(after, before)}</div><div id="fast"></div>
    <div class="stack">
      <article class="box review">${quoteList(a.final_quotes)}<p>${highlight(a.final_reasoning)}</p></article>
      <details class="box"><summary>这回多听了什么？</summary><div class="stack"><p>${highlight(a.appellant_statement)}</p>
        ${evidence(a.accepted_evidence, 'good', '这几条得算上')}${evidence(a.rejected_excuses, 'bad', '这理由说不过去')}</div></details>
      <div class="box"><p><b>给我方　</b>${highlight(a.dual_advice.for_plaintiff)}</p><p><b>给对方　</b>${highlight(a.dual_advice.for_defendant)}</p></div>
      ${summary(c)}
    </div>`
}
function firstCard(c) {
  const { step1_subtext: s, step2_verdict: v, step3_replies: r } = c
  const chart = insights(s)
  const labels = replyLabels(r.options).map((label, i) => svg(badge(i), 'badge') + label)
  return `<div class="paperCard shake"><div class="between"><span class="micro">VOL. 01 / ${esc(c.scene_label)}</span><small>${c.is_demo ? '演示结果' : masters[c.master] + ' · 三席合议'}</small></div>
    ${hero(c)}${stats(v.metrics)}${charts(v.metrics, chart)}
    </div><div id="fast"></div>${wideTag('01', '我为什么这么看', '点一句就能复制')}
    <article class="box review">${quoteList(v.quotes)}<p>${highlight(v.judge_reasoning)}</p></article>
    ${wideTag('02', '高能名场面', '精选 ' + chart.selected.length + ' 句')}
    <div class="highlights">${transcript(c, chart)}</div>
    <button class="secondary" id="expand" aria-expanded="false" hidden>展开全部 ${chart.rows.length} 句对话</button>
    ${wideTag('03', '这句怎么回？', '概率只是猜测')}
    ${tabs('styles', labels, 0)}<article class="reply stack box" id="reply"></article>`
}
export function showResult(c, final, go, share, invite) {
  const { step2_verdict: v, step3_replies: r } = c
  const header = `<div class="topline"><button id="back">← 首页</button><span class="micro">${c.case_no}${final ? ' / II' : ''}</span><span class="tag good">${icon('lock', 12)}已脱敏</span></div>`
  const safe = v.safety_notice
  $('page').innerHTML =
    header +
    (safe
      ? `<section class="box stack"><h2>${esc(v.verdict_title)}</h2><p>${esc(safe)}</p>${v.safe_reply ? `<p>安全时可回复「${esc(v.safe_reply)}」</p>` : ''}<button class="primary" id="tryToo">我也来测测</button></section>`
      : final
        ? finalCard(c)
        : firstCard(c)) +
    `<div class="stack" style="margin-top:16px"><button class="secondary" id="again">再看一段聊天 ↗</button>
    <div class="disclaimer">${c.is_demo ? (c.demo_case_id ? '试玩用的是示范内容。<br>' : '这是按关键词给出的演示结果，没调用模型。<br>') : ''}仅供娱乐互动 · 非正式法律或专业咨询意见</div></div>`
  $('back').onclick = $('again').onclick = () => go('/')
  if (safe) {
    $('tryToo').onclick = () => go('/')
    return
  }
  $('fast').innerHTML =
    `<div class="actions"><button class="primary span" id="tryToo">我也来测测</button><button class="primary red" id="studio">${icon('share')}${final ? '生成对比卡' : '生成分享图'}</button>
    <button class="secondary" id="appeal">${final ? '回看一审' : c.appeal ? '查看二审' : '不服来辩 · 二审'}</button></div>
    <div class="between"><button id="copyCaption" class="tiny">${icon('copy', 14)}复制配文</button><small>小红书 / 抖音 / 朋友圈</small></div>`
  $('tryToo').onclick = () => go('/')
  $('studio').onclick = () => share(c, final)
  $('copyCaption').onclick = () => share(c, final, true)
  $('appeal').onclick = () =>
    final ? go(casePath(c.case_id)) : c.appeal ? go(casePath(c.case_id, 'appeal-result')) : invite(c)
  bindCopies($('page'))
  if (!final) {
    const hidden = document.querySelectorAll('.line[hidden]')
    $('expand').hidden = !hidden.length && !document.querySelector('.brief')
    const expand = $('expand'),
      initial = expand.textContent
    expand.onclick = () => {
      const open = expand.getAttribute('aria-expanded') !== 'true'
      hidden.forEach((el) => (el.hidden = !open))
      expand.setAttribute('aria-expanded', String(open))
      expand.textContent = open ? '收起，只看精选' : initial
      const highlights = document.querySelector('.highlights')
      highlights.classList.toggle('expanded', open)
      highlights.scrollIntoView({ block: 'start' })
    }
    const render = (i) => {
      $('reply').innerHTML = replyPanel(r.options[i])
      bindCopies($('reply'))
    }
    onTabs('styles', render)
    render(0)
  }
  if (navigator.userActivation?.hasBeenActive && !matchMedia('(prefers-reduced-motion: reduce)').matches)
    navigator.vibrate?.(25)
}
