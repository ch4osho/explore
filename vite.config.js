import { defineConfig } from 'vite'
import basicSsl from '@vitejs/plugin-basic-ssl'
import fs from 'node:fs'
import path from 'node:path'

// 开发插件：接收前端提交的新锚点，追加写入 src/data.js
// 仅在 `vite`（开发服务器）下生效，生产构建不包含此接口
function landmarkWriter() {
  return {
    name: 'landmark-writer',
    configureServer(server) {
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
            const file = path.resolve(server.config.root, 'src/data.js')
            let content = fs.readFileSync(file, 'utf-8')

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
            fs.writeFileSync(file, content, 'utf-8')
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
            const file = path.resolve(server.config.root, 'src/data.js')
            let content = fs.readFileSync(file, 'utf-8')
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
            fs.writeFileSync(file, content, 'utf-8')
            json({ ok: true, updated })
          } catch (e) {
            json({ ok: false, error: String(e) }, 500)
          }
        })
      })
    },
    // 追加锚点后前端已手动同步渲染，无需整页刷新
    handleHotUpdate({ file }) {
      if (file.replace(/\\/g, '/').endsWith('src/data.js')) return []
    },
  }
}

export default defineConfig({
  // GitHub Pages 部署在 https://<user>.github.io/beijing-travel/ 子路径下，
  // 需要设置 base，Vite 才会给资源引用加上正确的前缀。
  // 本地 dev（base 为 '/'）不受影响：仅生产构建时应用此前缀。
  base: process.env.NODE_ENV === 'production' ? '/beijing-travel/' : '/',
  // basicSsl 生成自签名证书，让开发服务器走 https，
  // 以满足手机浏览器调用定位（Geolocation）所需的安全上下文
  plugins: [basicSsl(), landmarkWriter()],
  server: {
    host: true, // 允许手机在同一局域网访问，用于真机测试定位
    port: 5173,
  },
})
