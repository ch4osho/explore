import { projects } from '../shared/projects.js'

const BASE_URL = import.meta.env.BASE_URL
const grid = document.querySelector('#project-grid')
const count = document.querySelector('#project-count')

const statusLabels = {
  online: '在线',
  wip: '制作中',
  offline: '已下线',
}

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (char) => {
    const entities = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }
    return entities[char]
  })
}

/** 注册表存的是相对站点根目录的路径，这里统一拼上部署 base。 */
function toUrl(path = '') {
  return `${BASE_URL}${String(path).replace(/^\/+/, '')}`
}

function renderProject(project, index) {
  const entry = project.entry || project.pages?.[0]?.path || ''
  const tags = (project.tags || [])
    .map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`)
    .join('')
  const status = statusLabels[project.status] || statusLabels.online
  const pages = (project.pages || []).filter((page) => page.path)

  const pagesHtml =
    pages.length > 1
      ? `
        <div class="pages">
          <span class="pages-label">包含页面</span>
          ${pages
            .map(
              (page) =>
                `<a class="page-link" href="${escapeHtml(toUrl(page.path))}">${escapeHtml(page.title)}</a>`
            )
            .join('')}
        </div>`
      : ''

  return `
    <article class="project-card" data-project="${escapeHtml(project.id)}">
      <div class="card-top">
        <span class="card-index">${String(index + 1).padStart(2, '0')}</span>
        <span class="status">${escapeHtml(status)}</span>
      </div>
      <h3><a href="${escapeHtml(toUrl(entry))}">${escapeHtml(project.title)}</a></h3>
      <p class="summary">${escapeHtml(project.summary || '')}</p>
      ${tags ? `<div class="tags">${tags}</div>` : ''}
      ${pagesHtml}
    </article>`
}

count.textContent = `${projects.length} 个项目`

if (projects.length === 0) {
  grid.innerHTML =
    '<p class="empty">还没有项目。去 <code>shared/projects.js</code> 注册第一个吧。</p>'
} else {
  grid.innerHTML = projects.map(renderProject).join('')
}
