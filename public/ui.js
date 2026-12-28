const paths = {
  history: 'M4 7V2M4 7h5M4 7a9 9 0 1 1-1 8M12 7v6l4 2',
  moon: 'M21 14A9.5 9.5 0 0 1 10 3a9.5 9.5 0 1 0 11 11Z',
  sun: 'M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
  width: 'M9 4H3v6M3 4l7 7m5 9h6v-6m0 6-7-7M15 4h6v6M3 14v6h6',
  crush: 'M12 21 3 12C-2 5 7 0 12 7 17 0 26 5 21 12ZM3 14h5l2-4 3 6 2-4h6',
  quarrel: 'M14 2 3 14h8l-1 8 11-13h-8Z',
  blind_date: 'M10 2a8 8 0 1 0 .1 0M16 16l6 6M7 13l1-6 6-1-1 6Z',
  workplace: 'M3 7h18v14H3ZM8 7V3h8v4M3 12q9 5 18 0M12 13v4',
  picture: 'M5 4h10m5 6v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6q0-2 2-2m-2 13 5-5 4 4 3-3 5 5M20 1v6m-3-3h6M8 8h.1',
  lock: 'M5 10h14v11H5ZM8 10V7a4 4 0 0 1 8 0v3m-4 4v3',
  arrow: 'M2 12h19m-7-7 7 7-7 7',
  copy: 'M8 8h13v13H8ZM3 15V3h12',
  save: 'M12 2v13m-5-5 5 5 5-5M3 16v5h18v-5',
  share: 'M4 10v11h16V10m-8 4V2m-5 5 5-5 5 5',
  key: 'M5 4a6 6 0 1 0 8 8l8 8m-4-4 3-3M5 4a6 6 0 0 1 8 8M7 8h.2',
  text: 'M3 6h18M3 12h18M3 18h10',
}
export const icon = (key, size = 18) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${paths[key]}"/></svg>`
export const $ = (id) => document.getElementById(id)
const BASE = document.querySelector('meta[name="app-base"]').content
export const appPath = (path) => BASE + path
export function routePath() {
  const path = location.pathname
  if (path === BASE) return '/'
  return path.startsWith(BASE + '/') ? path.slice(BASE.length) : path
}
export const casePath = (id, view = '') => '/case/' + id + (view ? '/' + view : '')
export const appealLink = (c) => location.origin + appPath(casePath(c.case_id, 'appeal'))
// 保留接口约定的角色名，只换掉页面和分享图上的叫法。
export const displayText = (s) =>
  s.replaceAll('原告', '我方').replaceAll('被告', '对方')
    .replaceAll('不算死罪', '还好说').replaceAll('维持原判', '看法没变')
export const esc = (s) =>
  String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
export const scenes = {
  crush: '暧昧读心',
  quarrel: '吵架判官',
  blind_date: '相亲避坑',
  workplace: '职场拆解',
}
export const masters = { deepseek: '吃瓜群众', sonnet: '读心大师' }
export const num = (i) => String(i + 1).padStart(2, '0')
export const wideTag = (n, t, extra = '') => `<h3><i>${n}</i>${t}<small>${extra}</small></h3>`
export const tabs = (id, labels, i) =>
  `<div class="tabs" id="${id}">${labels.map((label, j) => `<button type="button" aria-pressed="${i === j}">${label}</button>`).join('')}</div>`
export function onTabs(id, fn) {
  const root = $(id)
  Array.from(root.children).forEach(
    (btn, i) =>
      (btn.onclick = () => {
        for (const b of root.children) b.setAttribute('aria-pressed', String(b === btn))
        fn(i)
      }),
  )
}
let timer
export function toast(text) {
  $('toast').textContent = text
  const root = $('sheet').open ? $('sheet') : document.body
  root.append($('toast'))
  clearTimeout(timer)
  timer = setTimeout(() => ($('toast').textContent = ''), 2400)
}
export async function copy(text) {
  try {
    await navigator.clipboard.writeText(text)
    toast('已复制，可直接粘贴')
  } catch {
    modal('长按文字复制', `<textarea id="manual" readonly rows="9">${esc(text)}</textarea>`)
    $('manual').select()
  }
}
export function modal(title, body) {
  const el = $('sheet')
  document.body.append($('toast'))
  el.innerHTML = `<header class="modalTitle"><b>${esc(title)}</b><button id="close" aria-label="关闭">×</button></header><div class="modalBody">${body}</div>`
  $('close').onclick = () => el.close()
  if (!el.open) el.showModal()
  el.scrollTop = 0
}
export const stamp = ({ text }) => `<svg class="stamp" viewBox="0 0 128 70" aria-label="${esc(text)}">
  <rect x="3" y="3" width="122" height="64" rx="10" fill="none" stroke="currentColor" stroke-width="5"/>
  <rect x="9" y="9" width="110" height="52" rx="6" fill="none" stroke="currentColor" stroke-width="1.3"/>
  <g fill="currentColor" font-weight="900" text-anchor="middle">
    <text x="64" y="34" font-size="${Math.min(22, 102 / text.length)}">${esc(text)}</text>
    <text x="64" y="54" font-size="10" letter-spacing="2">读心裁判所</text>
  </g></svg>`
export function metric(m) {
  return m.primary_type === 'split_bar'
    ? `${m.plaintiff_ratio} : ${m.defendant_ratio}`
    : `${m.primary_label} ${m.primary_score}/100`
}
