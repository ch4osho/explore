import { defineConfig } from 'vite'
import basicSsl from '@vitejs/plugin-basic-ssl'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const rootDir = fileURLToPath(new URL('.', import.meta.url))
const travelDataFile = 'projects/travel/src/data.js'

// 递归收集 projects/ 下的 HTML 页面；目录或文件名以 _ 开头表示不参与构建（模板、草稿）。
function collectHtmlFiles(dir) {
  const files = []
  if (!fs.existsSync(dir)) return files

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('_') || entry.name.startsWith('.')) continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) files.push(...collectHtmlFiles(full))
    else if (entry.isFile() && entry.name.endsWith('.html')) files.push(full)
  }
  return files
}

// 门户首页 + 每个项目的所有 HTML 页面，自动成为多页面入口。
function collectEntries() {
  const input = { home: path.resolve(rootDir, 'index.html') }
  for (const file of collectHtmlFiles(path.resolve(rootDir, 'projects'))) {
    const key = path
      .relative(rootDir, file)
      .replace(/\.html$/, '')
      .replace(/[\\/]/g, '-')
    input[key] = file
  }
  return input
}

// 开发插件：接收前端提交的新锚点，追加写入旅游项目的数据文件。
// 仅在 `vite`（开发服务器）下生效，生产构建不包含此接口。
function landmarkWriter() {
  return {
    name: 'landmark-writer',
    configureServer(server) {
      const dataFile = path.resolve(server.config.root, travelDataFile)

      server.middlewares.use('/api/add-landmark', (req, res, next) => {
        if (req.method !== 'POST') return next()
        let body = ''
        req.on('data', (c) => (body += c))
        req.on('end', () => {
          const json = (obj, code = 200) => {
            res.statusCode = code
            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify(obj))
          }
          try {
            const { id, name, nx, ny } = JSON.parse(body || '{}')
            if (!name || typeof nx !== 'number' || typeof ny !== 'number') {
              return json({ ok: false, error: '参数不完整' }, 400)
            }
            let content = fs.readFileSync(dataFile, 'utf-8')

            const safeId = String(id || 'spot-' + Date.now()).replace(/[^\w-]/g, '')
            // 同 id 已存在则拒绝，避免重复
            if (new RegExp(`id:\\s*['"]${safeId}['"]`).test(content)) {
              return json({ ok: false, error: `id「${safeId}」已存在` }, 409)
            }
            const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")
            const entry =
              `  {\n` +
              `    id: '${safeId}',\n` +
              `    name: '${esc(name)}',\n` +
              `    nx: ${nx.toFixed(4)}, ny: ${ny.toFixed(4)},\n` +
              `    lat: 0, lng: 0,\n` +
              `    intro: '',\n` +
              `    story: '',\n` +
              `  },\n`

            // 在数组结束的 ] 前插入新条目
            const idx = content.lastIndexOf(']')
            if (idx === -1) return json({ ok: false, error: 'data.js 结构异常' }, 500)
            content = content.slice(0, idx) + entry + content.slice(idx)
            fs.writeFileSync(dataFile, content, 'utf-8')
            json({ ok: true, id: safeId })
          } catch (e) {
            json({ ok: false, error: String(e) }, 500)
          }
        })
      })

      // 更新已有锚点坐标：接收 [{id, nx, ny}, ...]，就地改写 data.js 中对应的 nx/ny
      server.middlewares.use('/api/update-coords', (req, res, next) => {
        if (req.method !== 'POST') return next()
        let body = ''
        req.on('data', (c) => (body += c))
        req.on('end', () => {
          const json = (obj, code = 200) => {
            res.statusCode = code
            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify(obj))
          }
          try {
            const list = JSON.parse(body || '[]')
            if (!Array.isArray(list) || list.length === 0) {
              return json({ ok: false, error: '无坐标数据' }, 400)
            }
            let content = fs.readFileSync(dataFile, 'utf-8')
            let updated = 0
            for (const { id, nx, ny } of list) {
              if (typeof nx !== 'number' || typeof ny !== 'number') continue
              const safeId = String(id).replace(/[^\w-]/g, '')
              // 定位该 id 块内的第一处 nx: ..., ny: ...，只替换数值
              const re = new RegExp(
                `(id:\\s*['"]${safeId}['"][\\s\\S]*?nx:\\s*)[\\d.]+(\\s*,\\s*ny:\\s*)[\\d.]+`
              )
              if (re.test(content)) {
                content = content.replace(re, `$1${nx.toFixed(4)}$2${ny.toFixed(4)}`)
                updated++
              }
            }
            fs.writeFileSync(dataFile, content, 'utf-8')
            json({ ok: true, updated })
          } catch (e) {
            json({ ok: false, error: String(e) }, 500)
          }
        })
      })
    },
    // 追加锚点后前端已手动同步渲染，无需整页刷新
    handleHotUpdate({ file }) {
      const normalized = file.replace(/\\/g, '/')
      if (normalized.endsWith(travelDataFile)) return []
    },
  }
}

export default defineConfig(({ command }) => {
  // GitHub Pages 项目站点部署在 https://<user>.github.io/<repo>/ 子路径下。
  // 生产构建用 base 给资源加前缀；CI 会通过 BASE_PATH 传入当前仓库名。
  // 本地 dev 保持 '/'，方便现有 /api 开发接口和手机真机调试。
  const base = command === 'build' ? process.env.BASE_PATH || '/explore/' : '/'

  return {
    base,
    // basicSsl 生成自签名证书，让开发服务器走 https，
    // 以满足手机浏览器调用定位（Geolocation）所需的安全上下文
    plugins: [basicSsl(), landmarkWriter()],
    build: {
      rollupOptions: {
        input: collectEntries(),
      },
    },
    server: {
      host: true, // 允许手机在同一局域网访问，用于真机测试定位
      port: 5173,
    },
  }
})
