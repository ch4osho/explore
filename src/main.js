import './style.css'
import { landmarks } from './data.js'
import { wgs84ToGcj02 } from './coords.js'

// ============ DOM 引用 ============
const mapWrap = document.getElementById('mapWrap')
const markersEl = document.getElementById('markers')
const mapStage = document.getElementById('mapStage')
const mapImg = document.getElementById('mapImg')
const zoomIn = document.getElementById('zoomIn')
const zoomOut = document.getElementById('zoomOut')
const zoomReset = document.getElementById('zoomReset')
const sheet = document.getElementById('sheet')
const sheetMask = document.getElementById('sheetMask')
const sheetTitle = document.getElementById('sheetTitle')
const sheetIntro = document.getElementById('sheetIntro')
const sheetStory = document.getElementById('sheetStory')
const sheetAnalogy = document.getElementById('sheetAnalogy')
const analogyText = document.getElementById('analogyText')
const sheetFacts = document.getElementById('sheetFacts')
const factsList = document.getElementById('factsList')
const playBtn = document.getElementById('playBtn')
const stopBtn = document.getElementById('stopBtn')
const locateBtn = document.getElementById('locateBtn')
const nearbyTip = document.getElementById('nearbyTip')
const nearbyText = document.getElementById('nearbyText')
const nearbyPlay = document.getElementById('nearbyPlay')
const nearbyClose = document.getElementById('nearbyClose')
const calibBtn = document.getElementById('calibBtn')
const calibBar = document.getElementById('calibBar')
const exportBtn = document.getElementById('exportBtn')
const calibExit = document.getElementById('calibExit')
const addBtn = document.getElementById('addBtn')
const addBar = document.getElementById('addBar')
const addExit = document.getElementById('addExit')
const addModal = document.getElementById('addModal')
const addName = document.getElementById('addName')
const addId = document.getElementById('addId')
const addCoord = document.getElementById('addCoord')
const addSave = document.getElementById('addSave')
const addCancel = document.getElementById('addCancel')

let currentId = null // 当前打开讲解卡的景点 id
let calibrating = false // 是否处于校准模式
let adding = false // 是否处于添加锚点模式
let pendingPoint = null // 待保存的新锚点归一化坐标 {nx, ny}
const markerMap = {} // id -> marker DOM 元素

// ============ 1. 在平面图上铺交互点 ============
function createMarker(lm) {
  const el = document.createElement('div')
  el.className = 'marker'
  el.dataset.id = lm.id
  el.style.left = lm.nx * 100 + '%'
  el.style.top = lm.ny * 100 + '%'
  el.innerHTML = `<div class="m-dot"></div><div class="m-label">${lm.name}</div>`

  el.addEventListener('click', () => {
    if (calibrating) return // 校准模式下点击不弹卡，只用于拖动
    if (adding) return // 添加模式下不弹卡
    if (movedSincePress) return // 刚拖动过地图，不算点击
    openSheet(lm.id)
  })

  markerMap[lm.id] = el
  markersEl.appendChild(el)
  enableDrag(el, lm)
  return el
}

function drawMarkers() {
  landmarks.forEach(createMarker)
}

// ============ 2. 底部讲解卡 ============
function openSheet(id) {
  const lm = landmarks.find((l) => l.id === id)
  if (!lm) return
  currentId = id

  sheetTitle.textContent = lm.name
  sheetIntro.textContent = lm.intro
  sheetStory.textContent = lm.story

  // 现代类比：有则渲染（允许 <b> 高亮），无则隐藏
  if (lm.analogy) {
    analogyText.innerHTML = lm.analogy
    sheetAnalogy.hidden = false
  } else {
    sheetAnalogy.hidden = true
  }

  // 趣闻列表：有则渲染，无则隐藏
  factsList.innerHTML = ''
  if (Array.isArray(lm.facts) && lm.facts.length) {
    lm.facts.forEach((f) => {
      const li = document.createElement('li')
      li.textContent = f
      factsList.appendChild(li)
    })
    sheetFacts.hidden = false
  } else {
    sheetFacts.hidden = true
  }

  sheet.hidden = false
  sheetMask.hidden = false

  // 高亮当前地标
  document.querySelectorAll('.marker').forEach((el) => {
    el.classList.toggle('active', el.dataset.id === id)
  })

  stopSpeak()
}

function closeSheet() {
  sheet.hidden = true
  sheetMask.hidden = true
  currentId = null
  stopSpeak()
  document.querySelectorAll('.marker').forEach((el) => el.classList.remove('active'))
}

document.getElementById('sheetClose').addEventListener('click', closeSheet)
sheetMask.addEventListener('click', closeSheet)

// ============ 3. 文字转语音（TTS） ============
const synth = window.speechSynthesis
let currentUtter = null

function speak(text) {
  if (!synth) {
    alert('当前浏览器不支持语音播报，请阅读文字讲解。')
    return
  }
  stopSpeak()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'zh-CN'
  u.rate = 0.95 // 略慢，讲解更清晰
  u.pitch = 1
  u.onend = () => {
    playBtn.hidden = false
    stopBtn.hidden = true
  }
  currentUtter = u
  synth.speak(u)
  playBtn.hidden = true
  stopBtn.hidden = false
}

function stopSpeak() {
  if (synth && synth.speaking) synth.cancel()
  currentUtter = null
  playBtn.hidden = false
  stopBtn.hidden = true
}

// 组合朗读文本：类比 + 正文 + 趣闻
function fullNarration(lm) {
  let text = ''
  if (lm.analogy) {
    // 去掉 <b> 等标签，只读纯文本
    text += lm.analogy.replace(/<[^>]+>/g, '') + '。'
  }
  text += lm.story || ''
  if (Array.isArray(lm.facts) && lm.facts.length) {
    text += '。这里还有几则趣闻：' + lm.facts.join(' ')
  }
  return text
}

playBtn.addEventListener('click', () => {
  const lm = landmarks.find((l) => l.id === currentId)
  if (lm) speak(fullNarration(lm))
})
stopBtn.addEventListener('click', stopSpeak)

// ============ 4. 地理定位 + 就近匹配 ============
let watchId = null
let highAccuracyMode = true // 定位精度模式：超时后自动降级为 false
let lastPromptedId = null // 上次已提示的景点，避免同一景点反复弹窗
const TRIGGER_RADIUS = 30 // 米：进入该半径内触发提示

// 两坐标间距离（Haversine，返回米）
function distance(lat1, lng1, lat2, lng2) {
  const R = 6371000
  const toRad = (d) => (d * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(a))
}

function findNearest(lat, lng) {
  let best = null
  let min = Infinity
  landmarks.forEach((lm) => {
    const d = distance(lat, lng, lm.lat, lm.lng)
    if (d < min) {
      min = d
      best = lm
    }
  })
  return { lm: best, dist: min }
}

// 临时调试面板：真机排查定位问题用，验证完连同调用一起删除
let debugEl = null
function showDebug(raw, gcj, lm, dist) {
  if (!debugEl) {
    debugEl = document.createElement('div')
    debugEl.style.cssText =
      'position:fixed;left:8px;bottom:8px;z-index:9999;max-width:92vw;' +
      'background:rgba(0,0,0,.82);color:#0f0;font:12px/1.5 monospace;' +
      'padding:8px 10px;border-radius:8px;white-space:pre;pointer-events:none;'
    document.body.appendChild(debugEl)
  }
  debugEl.textContent =
    `原始WGS84: ${raw.latitude.toFixed(5)}, ${raw.longitude.toFixed(5)}\n` +
    `转GCJ02  : ${gcj.lat.toFixed(5)}, ${gcj.lng.toFixed(5)}\n` +
    `GPS精度  : ±${Math.round(raw.accuracy)} m\n` +
    `最近景点 : ${lm.name}\n` +
    `锚点坐标 : ${lm.lat}, ${lm.lng}\n` +
    `距离     : ${dist.toFixed(1)} m  (阈值 ${TRIGGER_RADIUS} m)`
}

function onPosition(pos) {
  const { latitude, longitude } = pos.coords
  // 浏览器返回 WGS-84，data.js 锚点为 GCJ-02，先转换再比对，
  // 否则在国内会有约 500 米的系统性偏移。
  const { lat, lng } = wgs84ToGcj02(latitude, longitude)
  const { lm, dist } = findNearest(lat, lng)
  if (!lm) return

  // 临时调试面板：把关键数字显示在屏幕上，便于异地/真机排查定位不触发的原因
  showDebug(pos.coords, { lat, lng }, lm, dist)

  // 在地图上标出“当前所在”的最近景点
  document.querySelectorAll('.marker').forEach((el) => {
    el.classList.toggle('here', el.dataset.id === lm.id && dist <= TRIGGER_RADIUS)
  })

  // 进入触发半径且不是刚提示过的景点 → 弹提示
  if (dist <= TRIGGER_RADIUS && lm.id !== lastPromptedId) {
    lastPromptedId = lm.id
    nearbyText.textContent = `您似乎到了「${lm.name}」，播放讲解？`
    nearbyTip.hidden = false
    nearbyPlay.onclick = () => {
      nearbyTip.hidden = true
      openSheet(lm.id)
      speak(fullNarration(lm))
    }
  }
  // 离开当前景点范围后，允许它再次被提示
  if (dist > TRIGGER_RADIUS * 1.6 && lm.id === lastPromptedId) {
    lastPromptedId = null
  }
}

function onPositionError(err) {
  // 超时且当前为高精度模式 → 自动降级为低精度（网络定位）重试一次
  if (err.code === 3 && highAccuracyMode) {
    highAccuracyMode = false
    stopLocate()
    startLocate(false)
    return
  }

  stopLocate()
  let msg
  if (err.code === 1) {
    msg = '定位权限被拒绝。请在浏览器和手机系统设置中允许本页面使用定位。'
  } else if (err.code === 2) {
    // POSITION_UNAVAILABLE：定位源不可用（常见于自签名 https 或系统定位关闭）
    msg =
      '暂时无法获取位置（信号弱或定位服务不可用）。\n' +
      '请确认：手机已打开“定位/GPS”，且浏览器有定位权限。\n' +
      '（错误码 2）'
  } else {
    // TIMEOUT：降级后仍超时
    msg =
      '定位超时，可能在室内 GPS 信号弱。可到窗边或空旷处重试。\n' +
      '（错误码 3）'
  }
  msg += '\n你仍可手动点击地图上的景点查看讲解。'
  alert(msg)
}

function startLocate(highAccuracy = true) {
  if (!('geolocation' in navigator)) {
    alert('当前浏览器不支持定位。你可以手动点击景点查看讲解。')
    return
  }
  highAccuracyMode = highAccuracy
  // 先取一次当前位置（较宽松参数，快速拿到一个初始点），再持续 watch
  navigator.geolocation.getCurrentPosition(onPosition, () => {}, {
    enableHighAccuracy: false,
    maximumAge: 60000, // 允许用 1 分钟内的缓存位置，秒回
    timeout: 30000,
  })
  watchId = navigator.geolocation.watchPosition(onPosition, onPositionError, {
    enableHighAccuracy: highAccuracy,
    maximumAge: 10000,
    timeout: 30000, // 放宽到 30s，室内 GPS 冷启动也来得及
  })
  locateBtn.classList.add('active')
}

function stopLocate() {
  if (watchId !== null) {
    navigator.geolocation.clearWatch(watchId)
    watchId = null
  }
  locateBtn.classList.remove('active')
  document.querySelectorAll('.marker').forEach((el) => el.classList.remove('here'))
}

locateBtn.addEventListener('click', () => {
  if (watchId === null) startLocate()
  else stopLocate()
})

nearbyClose.addEventListener('click', () => {
  nearbyTip.hidden = true
})

// ============ 5. 校准模式：拖动点位，松手自动写回 data.js ============
// 保存坐标到 data.js（带防抖，避免频繁写盘）；失败时静默提示
let saveTimer = null
const pendingSaves = new Map() // id -> {id, nx, ny}
function saveCoords(lm) {
  pendingSaves.set(lm.id, { id: lm.id, nx: lm.nx, ny: lm.ny })
  clearTimeout(saveTimer)
  saveTimer = setTimeout(async () => {
    const list = [...pendingSaves.values()]
    pendingSaves.clear()
    try {
      const res = await fetch('/api/update-coords', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(list),
      })
      const data = await res.json()
      if (!res.ok || !data.ok) throw new Error(data.error || '保存失败')
      flashCalibTip(`已保存 ${data.updated} 个坐标 ✓`)
    } catch (err) {
      flashCalibTip('保存失败：' + err.message, true)
    }
  }, 400)
}

// 在校准工具条上短暂显示保存状态
let tipTimer = null
function flashCalibTip(msg, isError = false) {
  const span = calibBar.querySelector('span')
  if (!span) return
  span.textContent = msg
  span.style.color = isError ? '#ffd2d2' : '#d5ffe0'
  clearTimeout(tipTimer)
  tipTimer = setTimeout(() => {
    span.textContent = '校准模式：拖动圆点到准确位置'
    span.style.color = ''
  }, 1800)
}

// 让某个 marker 可拖动，拖动时实时更新其归一化坐标 nx/ny
function enableDrag(el, lm) {
  let dragging = false
  let moved = false

  const onDown = (e) => {
    if (!calibrating) return
    dragging = true
    moved = false
    el.setPointerCapture?.(e.pointerId)
    e.preventDefault()
  }

  const onMove = (e) => {
    if (!dragging) return
    moved = true
    const rect = mapStage.getBoundingClientRect()
    // 归一化坐标 = 指针相对图片左上角的位置 / 图片尺寸，限制在 0~1
    const nx = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width))
    const ny = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height))
    lm.nx = nx
    lm.ny = ny
    el.style.left = nx * 100 + '%'
    el.style.top = ny * 100 + '%'
  }

  const onUp = (e) => {
    if (dragging && moved) saveCoords(lm) // 松手且确实移动过 → 自动写回
    dragging = false
    el.releasePointerCapture?.(e.pointerId)
  }

  el.addEventListener('pointerdown', onDown)
  el.addEventListener('pointermove', onMove)
  el.addEventListener('pointerup', onUp)
  el.addEventListener('pointercancel', onUp)
}

function enterCalib() {
  calibrating = true
  document.body.classList.add('calibrating')
  calibBar.hidden = false
  calibBtn.classList.add('active')
  closeSheet()
  if (adding) exitAdd() // 两种模式互斥
}

function exitCalib() {
  calibrating = false
  document.body.classList.remove('calibrating')
  calibBar.hidden = true
  calibBtn.classList.remove('active')
}

calibBtn.addEventListener('click', () => {
  if (calibrating) exitCalib()
  else enterCalib()
})
calibExit.addEventListener('click', exitCalib)

// 导出：把当前所有点位的 nx/ny 生成可直接粘回 data.js 的片段
exportBtn.addEventListener('click', async () => {
  const lines = landmarks.map(
    (lm) =>
      `  { id: '${lm.id}', nx: ${lm.nx.toFixed(4)}, ny: ${lm.ny.toFixed(4)} }, // ${lm.name}`
  )
  const text = '// 校准后的坐标（把每个 nx/ny 填回 data.js 对应景点）\n' + lines.join('\n')
  try {
    await navigator.clipboard.writeText(text)
    alert('已复制到剪贴板！粘贴到聊天里发给我，我帮你写回 data.js。\n\n' + text)
  } catch {
    // 剪贴板不可用时直接弹出让用户手动复制
    prompt('复制下面的坐标：', text)
  }
})

// ============ 5.5 添加锚点模式（仅本地开发用） ============
function enterAdd() {
  adding = true
  document.body.classList.add('adding')
  addBar.hidden = false
  addBtn.classList.add('active')
  closeSheet()
  if (calibrating) exitCalib() // 两种模式互斥
}

function exitAdd() {
  adding = false
  document.body.classList.remove('adding')
  addBar.hidden = true
  addBtn.classList.remove('active')
}

addBtn.addEventListener('click', () => {
  if (adding) exitAdd()
  else enterAdd()
})
addExit.addEventListener('click', exitAdd)

// 添加模式下点击地图 → 记录坐标并弹出输入框
mapStage.addEventListener('click', (e) => {
  if (!adding) return
  if (movedSincePress) return // 刚才是拖动地图，不当作落点
  const rect = mapStage.getBoundingClientRect()
  const nx = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width))
  const ny = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height))
  pendingPoint = { nx, ny }
  addCoord.textContent = `nx ${nx.toFixed(4)}, ny ${ny.toFixed(4)}`
  addName.value = ''
  addId.value = ''
  addModal.hidden = false
  addName.focus()
})

function closeAddModal() {
  addModal.hidden = true
  pendingPoint = null
}
addCancel.addEventListener('click', closeAddModal)
addModal.addEventListener('click', (e) => {
  if (e.target === addModal) closeAddModal() // 点遮罩关闭
})

// 保存：POST 到开发服务器写入 data.js，同时在页面即时渲染新锚点
addSave.addEventListener('click', async () => {
  const name = addName.value.trim()
  if (!name) {
    alert('请填写地标名称')
    addName.focus()
    return
  }
  if (!pendingPoint) return
  const id = addId.value.trim() || 'spot-' + Date.now()
  const payload = { id, name, nx: pendingPoint.nx, ny: pendingPoint.ny }

  addSave.disabled = true
  try {
    const res = await fetch('/api/add-landmark', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const data = await res.json()
    if (!res.ok || !data.ok) throw new Error(data.error || '保存失败')

    // 写盘成功：把新锚点同步进内存并即时渲染，无需刷新
    const lm = {
      id: data.id,
      name,
      nx: pendingPoint.nx,
      ny: pendingPoint.ny,
      lat: 0,
      lng: 0,
      intro: '',
      story: '',
    }
    landmarks.push(lm)
    createMarker(lm)
    closeAddModal()
  } catch (err) {
    alert('保存失败：' + err.message + '\n（该功能仅在本地 npm run dev 下可用）')
  } finally {
    addSave.disabled = false
  }
})

// ============ 6. 地图缩放 + 平移引擎 ============
// stage 通过 transform: translate(tx,ty) scale(scale) 实现缩放平移
// transform-origin 固定在 0,0，所有计算围绕视口坐标进行
const view = { scale: 1, tx: 0, ty: 0 }
const MIN_SCALE = 1
const MAX_SCALE = 5

function applyView() {
  mapStage.style.transform = `translate(${view.tx}px, ${view.ty}px) scale(${view.scale})`
  mapStage.style.setProperty('--zoom', view.scale) // 供 marker 反向缩放，保持视觉大小
}

// 把平移限制在合理范围，避免把地图拖出屏幕外
function clampView() {
  const wrapRect = mapWrap.getBoundingClientRect()
  const baseW = mapStage.offsetWidth
  const baseH = mapStage.offsetHeight
  const scaledW = baseW * view.scale
  const scaledH = baseH * view.scale

  // 水平：地图比视口窄则居中，否则限制不留白边
  if (scaledW <= wrapRect.width) {
    view.tx = (wrapRect.width - scaledW) / 2
  } else {
    view.tx = Math.min(0, Math.max(wrapRect.width - scaledW, view.tx))
  }
  // 垂直：地图通常比视口高，顶到边即可
  if (scaledH <= wrapRect.height) {
    view.ty = (wrapRect.height - scaledH) / 2
  } else {
    view.ty = Math.min(0, Math.max(wrapRect.height - scaledH, view.ty))
  }
}

// 以某个视口坐标点为锚点缩放（该点在缩放前后停留在指针下）
function zoomAt(clientX, clientY, nextScale) {
  const wrapRect = mapWrap.getBoundingClientRect()
  const px = clientX - wrapRect.left
  const py = clientY - wrapRect.top
  const s = Math.min(MAX_SCALE, Math.max(MIN_SCALE, nextScale))
  // 锚点在 stage 局部坐标 = (px - tx) / scale，缩放后要保持该点不动
  const localX = (px - view.tx) / view.scale
  const localY = (py - view.ty) / view.scale
  view.tx = px - localX * s
  view.ty = py - localY * s
  view.scale = s
  clampView()
  applyView()
}

function resetView() {
  view.scale = 1
  view.tx = 0
  view.ty = 0
  clampView()
  applyView()
}

// --- 滚轮缩放（桌面）---
mapWrap.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault()
    const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15
    zoomAt(e.clientX, e.clientY, view.scale * factor)
  },
  { passive: false }
)

// --- 指针拖动平移 + 双指捏合 ---
// 用 pointer 事件统一处理鼠标和触摸；记录活动指针
const pointers = new Map()
let panLast = null // 单指/鼠标平移：上一次位置
let pinchLast = null // 双指捏合：上一次两指距离与中点
let movedSincePress = false // 是否发生过拖动（用于区分点击）

function dist2(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y)
}
function mid2(a, b) {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}

mapWrap.addEventListener('pointerdown', (e) => {
  // 校准模式下的拖点由 marker 自己处理，这里不接管
  if (calibrating) return
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  movedSincePress = false
  if (pointers.size === 1) {
    panLast = { x: e.clientX, y: e.clientY }
  } else if (pointers.size === 2) {
    const [a, b] = [...pointers.values()]
    pinchLast = { dist: dist2(a, b), mid: mid2(a, b) }
    panLast = null
  }
})

mapWrap.addEventListener('pointermove', (e) => {
  if (calibrating) return
  if (!pointers.has(e.pointerId)) return
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })

  if (pointers.size >= 2 && pinchLast) {
    // 双指捏合缩放
    const [a, b] = [...pointers.values()]
    const d = dist2(a, b)
    const m = mid2(a, b)
    const factor = d / pinchLast.dist
    zoomAt(m.x, m.y, view.scale * factor)
    pinchLast = { dist: d, mid: m }
    movedSincePress = true
  } else if (panLast) {
    // 单指/鼠标平移
    const dx = e.clientX - panLast.x
    const dy = e.clientY - panLast.y
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) movedSincePress = true
    view.tx += dx
    view.ty += dy
    panLast = { x: e.clientX, y: e.clientY }
    clampView()
    applyView()
  }
})

function endPointer(e) {
  if (calibrating) return
  pointers.delete(e.pointerId)
  if (pointers.size === 1) {
    // 从双指回到单指，重置平移基准
    const [p] = [...pointers.values()]
    panLast = { x: p.x, y: p.y }
    pinchLast = null
  } else if (pointers.size === 0) {
    panLast = null
    pinchLast = null
  }
}
mapWrap.addEventListener('pointerup', endPointer)
mapWrap.addEventListener('pointercancel', endPointer)

// 缩放按钮：以视口中心为锚点
function centerZoom(factor) {
  const r = mapWrap.getBoundingClientRect()
  zoomAt(r.left + r.width / 2, r.top + r.height / 2, view.scale * factor)
}
zoomIn.addEventListener('click', () => centerZoom(1.3))
zoomOut.addEventListener('click', () => centerZoom(1 / 1.3))
zoomReset.addEventListener('click', resetView)

// 窗口尺寸变化时重新约束
window.addEventListener('resize', () => {
  clampView()
  applyView()
})

// ============ 启动 ============
drawMarkers()
// 图片加载完成后再初始化视图（此时 stage 高度才确定）
if (mapImg.complete) resetView()
else mapImg.addEventListener('load', resetView)
