import { appealLink, appPath, casePath, $, icon, esc, modal, toast, copy, metric, tabs, onTabs, displayText } from './ui.js'
import { redact } from './dialogue.js'
import { poster } from './poster.js'
import { insights, stickerKey, replyLabels } from './visuals.js'

const sceneNames = { crush: '暧昧', quarrel: '吵架', blind_date: '相亲', workplace: '职场' }
const fallbackStamp = {
  crush: '推拉大师',
  quarrel: '答非所问',
  blind_date: '精打细算',
  workplace: '画饼充饥',
}
const covers = {
  demo_01_crush: '七点约饭\n一点半说刚洗澡',
  demo_02_quarrel: '忘了订位\n还说我攀比？',
  demo_03_blind_date: '首付各半\n只写你名？',
}
function shortTitle(title, scene) {
  const parts = title.split(/[,，。！!、：:\n]+|(?<=[？?])/).map((s) => s.trim()).filter(Boolean)
  if (parts.length === 2 && parts.every((s) => [...s].length <= 7) && [...parts.join('')].length <= 12)
    return parts.join('\n')
  // 只取完整短句，避免把半截长标题印在封面。
  return parts.find((s) => [...s].length >= 5 && [...s].length <= 12) ||
    { crush: '这算有戏吗？', quarrel: '这回谁理亏？', blind_date: '还要再见吗？', workplace: '这话怎么接？' }[scene]
}
function publicText(s) {
  return redact(displayText(s))
    .replace(/我方/g, '甲方')
    .replace(/对方/g, '乙方')
    .replace(
      /本院审理(认为|查明)[:：]?|二审合议庭查明|人民法院|法院|法庭|检察院|公安机关|法官|立案|定罪|判处|有期徒刑|拘留|传票|法律效力|公章|罪名?/g,
      '',
    )
    .replace(/判决书?|判令|原判/g, '结果')
    .replace(/NPD|自恋型人格障碍|抑郁症?|躁郁症|精神病|PUA/gi, '不合拍')
    .replace(/下头[男女]?/g, '伤人')
    .replace(
      /渣男|渣女|普信[男女]?|捞女|绿茶|死鸭子|他妈的|妈宝|杀猪盘|垃圾|傻逼|男女对立|[男女]的都这样|包脱单|包挽回|全网第一|100%测准|绝对准确|加我微信|私信领链接|搜我vx|点击下载/gi,
      '不合拍',
    )
    .replace(/写[他她]名(?!字)/g, '写TA的名字')
    .replace(/男朋友|女朋友|女生|男生|(?<!其)[他她]/g, 'TA')
    .replace(/[{}]/g, '')
}
export function content(c, final, stamps) {
  const a = final ? c.appeal : null,
    v = c.step2_verdict,
    s = c.step1_subtext
  const m = v.metrics,
    d = a?.before_after_metrics
  const split = m.primary_type === 'split_bar'
  const before = split ? m.plaintiff_ratio : m.primary_score
  const after = a ? (split ? d.after_plaintiff : d.after_score) : before
  const label = split ? '责任比' : publicText(m.primary_label.replace(/^对方/, ''))
  const ratio = split ? after + ':' + (100 - after) : label + ' ' + after + '/100'
  const original = v.stamp.text
  const stamp = a
    ? a.ruling_type === 'upheld'
      ? '建议先哄'
      : '人间清醒'
    : stamps.includes(original)
      ? original
      : v.stamp.tone === 'positive'
        ? '人间清醒'
        : fallbackStamp[c.scene]
  const filter = (str) => publicText(str.replaceAll(original, stamp))
  const quotes = (a ? a.final_quotes : v.quotes).map(filter)
  const reply = c.step3_replies.options.map((r) => filter(r.reply_text))
  const { selected, points, turn, red, green } = insights(s)
  const lines = selected
    .map((x) => ({
      role: x.speaker,
      right: (x.speaker === 'plaintiff') === (c.my_side === 'right'),
      index: x.index,
      tag: x.tag,
      phrase: filter(x.motive),
      line: filter(x.subtext),
      text: filter(x.original_text),
    }))
  const title = filter(a?.final_verdict_title || v.verdict_title)
  return {
    scene: sceneNames[c.scene],
    stamp,
    ratio,
    label,
    split,
    before,
    after,
    quotes,
    reply,
    lines,
    chart: { points, turn, red, green },
    dimensions: m.sub_metrics.map(({label, score}) => ({ label: filter(label), score })),
    sticker: stickerKey(c.scene, m, original, a?.ruling_type),
    styleLabels: replyLabels(c.step3_replies.options),
    final,
    sample: !!c.demo_case_id,
    reasoning: filter(a?.final_reasoning || v.judge_reasoning),
    headline: a ? filter(a.ruling_label) : covers[c.demo_case_id] || shortTitle(title, c.scene),
    link: appealLink(c),
    open: location.origin + appPath(casePath(c.case_id, final ? 'appeal-result' : '')),
  }
}
function showCopy(id, text) {
  $(id).innerHTML = esc(text)
    .replace(/https?:\/\/[^\s<]+/g, (url) => `<a href="${url}" target="_blank" rel="noopener">${url}</a>`)
    .replaceAll('\n', '<br>')
}
export function captionText(index, c, d, templates) {
  const vars = {
    场景: d.scene,
    印章: d.stamp,
    责任比: d.ratio,
    '责任比/核心指标': d.ratio,
    核心指标: d.split ? '责任比 ' + d.ratio : d.ratio,
    金句: d.quotes[0],
    嘴替一句: d.reply[0],
    二审链接: d.link,
  }
  let text
  if (index === 9) {
    const s = c.step2_verdict.share_copy.xiaohongshu
    text = publicText(
      [s.title, s.body, s.hashtags.join(' ')].join('\n').replaceAll(c.step2_verdict.stamp.text, d.stamp),
    )
  } else if (index === 10) {
    const s = c.step2_verdict.share_copy.douyin
    text = publicText(
      [s.caption, s.hashtags.join(' ')].join('\n').replaceAll(c.step2_verdict.stamp.text, d.stamp),
    )
  } else if (index === 11) {
    const s = c.appeal.share_copy
    text = publicText(s.challenge_result_caption) + '\n' + publicText(s.hashtags.join(' '))
  } else {
    let pattern = templates[index]
    if (!d.split && index === 1)
      pattern = pattern
        .replace('吵到最后', '聊到最后')
        .replace('责任比直接给到', '给了')
        .replace('#情侣吵架', '#关系复盘')
    text = pattern.replace(/\{([^}]+)\}/g, (_, k) => vars[k] || d.scene)
  }
  if (d.final) {
    if (!text.includes('#二审反转')) text += '\n#二审反转'
    if (!text.includes('#读心裁判所')) text += ' #读心裁判所'
  }
  const entry = d.open || d.link
  if (entry && !/https?:\/\/\S+/.test(text)) text = text.replace(/[ \t\r\n]+$/u, '') + '\n\n我也来测测：\n' + entry
  return text
}
function captions(c, d, templates) {
  const names = [
    '求吃瓜站队',
    '评理拉票',
    '反差冲突',
    '玩梗自嘲',
    '轻盈搞笑',
    '互晒互动',
    '傲娇挑衅',
    '撒娇拉扯',
    '搞笑吃瓜',
    '主审推荐',
    '主审推荐',
    '二审反转',
  ]
  const groups = [
    [0, 1, 9],
    [2, 3, 10],
    [4, 5],
  ]
  if (d.split) groups[0] = [1, 0, 9]
  if (d.final) groups.forEach((g) => g.unshift(11))
  const setText = () => {
    const t = captionText(Number($('template').value), c, d, templates)
    showCopy('caption', t)
    $('allCopy').onclick = () => copy(t)
    $('tagsCopy').onclick = () => copy(t.match(/#[^#\s]+/gu)?.join(' ') || '#读心裁判所 #关系复盘')
  }
  function group(i) {
    $('template').innerHTML = groups[i].map((j) => `<option value="${j}">${names[j]}</option>`).join('')
    setText()
  }
  $('template').onchange = setText
  onTabs('platform', group)
  group(0)
}
export function invitation(c, options, go) {
  const d = content(c, false, options.library.stamps)
  modal(
    '不服来辩 · 申请二审',
    `<div class="stack"><h2>${esc(metric(c.step2_verdict.metrics))}　不服？</h2>
    <p>也听听 TA 怎么说。能打开链接的人可以看脱敏聊天、提交一次二审。链接最多保留 24 小时，服务重启就失效。</p>
    <button id="link" class="primary red">${icon('copy')} 复制二审链接</button>
    <button id="respond" class="secondary">打开二审 · 我来补充</button>
    <button id="summon" class="secondary">生成 3:4 二审邀请卡</button>
    <b>这句发给 TA · 含链接</b>${tabs('tone', ['激一下', '撒个娇', '吃个瓜'], 0)}
    <p id="quote" class="box"></p><button id="sendCopy" class="primary">连话带链接一起复制</button></div>`,
  )
  $('link').onclick = () => copy(d.link)
  $('respond').onclick = () => go(casePath(c.case_id, 'appeal'))
  $('summon').onclick = () => studio(c, false, options, false, true)
  const update = (i) => {
    const t = captionText(i + 6, c, d, options.library.templates)
    showCopy('quote', t)
    $('sendCopy').onclick = () => copy(t)
  }
  update(0)
  onTabs('tone', update)
}
export function studio(c, final, options, only = false, challenge = false) {
  const d = content(c, final, options.library.stamps)
  const formats = ['3x4', '9x16', 'long']
  let selected = 0,
    night = options.dark,
    blob,
    version = 0
  modal(
    only ? '配文与话题' : challenge ? '二审邀请卡' : '分享图工坊',
    `<div class="studio stack">
    ${
      only
        ? ''
        : `${challenge ? '' : tabs('formats', ['小红书 3:4', '抖音 9:16', '完整长图'], 0)}
    <div class="controls"><label><input type="checkbox" id="mask" checked>隐私脱敏</label>
    <button id="skin" class="tiny"></button></div>
    <div class="preview"><img alt="分享图预览" id="preview"></div>
    <div class="between"><small id="specs"></small><small id="hint"></small></div>
    <button class="primary red" id="save">${icon('save')}保存高清 PNG</button>
    <small id="press">点图放大，手机可长按保存。二维码和配文链接打开的是同一份结果。</small>`
    }
    ${
      challenge
        ? ''
        : `${tabs('platform', ['小红书', '抖音', '朋友圈'], 0)}
    <select id="template" aria-label="配文模板"></select><div class="grid2">
    <button class="secondary" id="allCopy">复制全部配文</button><button class="secondary" id="tagsCopy">仅复制话题</button></div>
    <div id="caption" class="box"></div>`
    }</div>`,
  )
  if (!challenge) captions(c, d, options.library.templates)
  if (only) return
  const img = $('preview'),
    save = $('save')
  async function update() {
    const n = ++version
    const mask = $('mask').checked
    const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname)
    $('skin').textContent = night ? '暗夜黑 ⇄' : '档案白 ⇄'
    $('hint').textContent = local
      ? '这是本机链接，别人打不开。请用 duxin.onehtmlapp.com 再分享'
      : '扫二维码，或点配文里的链接，都能打开'
    save.disabled = true
    img.removeAttribute('src')
    try {
      const canvas = await poster(d, {
        format: formats[selected],
        night,
        mask,
        challenge,
        aliases: options.aliases,
      })
      const file = await new Promise((r) => canvas.toBlob(r, 'image/png'))
      if (n !== version || !img.isConnected) return
      if (!file?.size) throw Error()
      blob = file
      img.src = canvas.toDataURL('image/png')
      $('specs').textContent = canvas.width + ' × ' + canvas.height + ' · 2× PNG'
      save.disabled = false
    } catch {
      if (img.isConnected) toast('图片生成失败，请重试或切换画幅')
    }
  }
  if (!challenge)
    onTabs('formats', (i) => {
      selected = i
      if (i < 2) $('platform').children[i].click()
      update()
    })
  $('mask').onchange = () => {
    if (
      !$('mask').checked &&
      !confirm('关闭后会显示本次输入的原始称呼（如有），发布到社媒建议保持开启。确认关闭？')
    )
      $('mask').checked = true
    update()
  }
  $('skin').onclick = () => {
    night = !night
    update()
  }
  function enlarge() {
    if (!img.src) return
    const viewer = document.createElement('dialog')
    viewer.innerHTML = `<button class="tiny" style="margin:10px">关闭大图</button><img style="display:block;width:100%" alt="长按保存高清图" src="${img.src}">`
    document.body.append(viewer)
    viewer.showModal()
    viewer.onclose = () => viewer.remove()
    viewer.querySelector('button').onclick = () => viewer.close()
  }
  img.onclick = enlarge
  save.onclick = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `读心裁判所_${c.scene_label}_${c.case_no}${final ? '-二审' : challenge ? '-邀请' : ''}_${formats[selected]}.png`
    document.body.append(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 60000)
    $('press').textContent = '图片已生成。如未自动下载，请点开预览，长按高清图保存。'
    if (/MicroMessenger|aweme|xiaohongshu/i.test(navigator.userAgent)) enlarge()
  }
  update()
}
