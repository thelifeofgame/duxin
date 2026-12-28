import { $, icon, modal, toast } from './ui.js'

export function mountUpload(max, change) {
  const host = $('upload')
  let pages = [],
    busy = false
  host.innerHTML = `<div id="thumbs" class="thumbs"></div>
    <label class="file" id="drop"><span>${icon('picture', 32)}</span>
      <span><strong>点此上传聊天截图</strong><small>1–${max} 张 · PNG / JPG / WebP · 可拖入</small></span>
      <input type="file" multiple accept="image/png,image/jpeg,image/webp" aria-label="选择聊天截图" id="files">
    </label>
    <div class="guide"><label class="row"><input id="cover" type="checkbox" checked>自动遮住头像和顶栏</label><button id="adjust">调整范围 ⌄</button></div>
    <small id="checkMask" hidden>点开小图看一眼，遮住昵称，别挡住聊天。</small>
    <div id="ranges" hidden>
      <label class="between">顶栏 <input type="range" id="topMask" value="10" min="0" max="30"><span>10%</span></label>
      <label class="between">左右 <input type="range" id="sides" value="13" min="0" max="25"><span>13%</span></label>
    </div>`
  function render() {
    $('thumbs').replaceChildren()
    $('checkMask').hidden = !pages.length
    for (const [i, p] of pages.entries()) {
      const { width: w, height: h } = p.source
      const c = document.createElement('canvas')
      c.width = w
      c.height = h
      const ctx = c.getContext('2d')
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, w, h)
      ctx.drawImage(p.source, 0, 0)
      if ($('cover').checked) {
        ctx.fillStyle = '#292925'
        const a = Math.ceil((w * $('sides').value) / 100)
        ctx.fillRect(0, 0, w, Math.ceil((h * $('topMask').value) / 100))
        ctx.fillRect(0, 0, a, h)
        ctx.fillRect(w - a, 0, a, h)
      }
      p.url = c.toDataURL('image/jpeg', 0.87)
      const t = document.createElement('div')
      t.className = 'thumb'
      t.innerHTML = `<button><img alt="预览第 ${i + 1} 张" src="${p.url}"></button>
        <div><button aria-label="前移" ${i ? '' : 'disabled'}>←</button><button aria-label="移除">×</button><button aria-label="后移" ${i + 1 < pages.length ? '' : 'disabled'}>→</button></div>`
      const [view, prev, remove, next] = t.querySelectorAll('button')
      view.onclick = () => modal('截图预览 · ' + (i + 1), `<img src="${p.url}" alt="截图预览">`)
      prev.onclick = () => {
        pages.splice(i - 1, 0, ...pages.splice(i, 1))
        render()
      }
      next.onclick = () => {
        pages.splice(i + 1, 0, ...pages.splice(i, 1))
        render()
      }
      remove.onclick = () => {
        pages.splice(i, 1)
        render()
      }
      $('thumbs').append(t)
    }
    change()
  }
  async function add(files) {
    if (busy || !files.length) return
    if (pages.length + files.length > max) return toast('最多上传 ' + max + ' 张')
    busy = true
    try {
      const batch = []
      for (const f of files) {
        if (!['image/png', 'image/jpeg', 'image/webp'].includes(f.type)) throw Error()
        const img = new Image()
        const url = URL.createObjectURL(f)
        img.src = url
        try {
          await img.decode()
        } finally {
          URL.revokeObjectURL(url)
        }
        const scale = Math.min(1, 1600 / Math.max(img.width, img.height))
        const source = document.createElement('canvas')
        source.width = Math.max(1, Math.round(img.width * scale))
        source.height = Math.max(1, Math.round(img.height * scale))
        source.getContext('2d').drawImage(img, 0, 0, source.width, source.height)
        batch.push({ source })
      }
      if (host.isConnected) {
        pages.push(...batch)
        render()
      }
    } catch {
      toast('图片无法读取，请换用 PNG、JPG 或 WebP')
    } finally {
      busy = false
    }
  }
  $('files').onchange = (e) => {
    add([...e.target.files])
    e.target.value = ''
  }
  $('drop').ondragover = (e) => {
    e.preventDefault()
    $('drop').classList.add('over')
  }
  $('drop').ondragleave = () => $('drop').classList.remove('over')
  $('drop').ondrop = (e) => {
    e.preventDefault()
    $('drop').classList.remove('over')
    add([...e.dataTransfer.files])
  }
  $('adjust').onclick = () => ($('ranges').hidden = !$('ranges').hidden)
  $('cover').onchange = () => {
    if (!$('cover').checked && !confirm('关掉后，头像和顶栏会随截图一起上传。确认关闭？'))
      $('cover').checked = true
    render()
  }
  for (const el of [$('topMask'), $('sides')])
    el.oninput = () => {
      el.nextElementSibling.textContent = el.value + '%'
      render()
    }
  return () => (busy ? null : pages.map((x) => x.url))
}
