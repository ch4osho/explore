import { docs } from './docs.js'

const grid = document.querySelector('#doc-grid')
const filters = document.querySelector('#filters')
const visibleCount = document.querySelector('#visible-count')
const docCount = document.querySelector('#doc-count')

const allDocs = docs
  .filter((doc) => doc && typeof doc.file === 'string' && doc.file.trim())
  .map((doc) => ({
    ...doc,
    file: doc.file.trim(),
    title: doc.title || doc.file,
    category: doc.category || '未分类',
    tags: Array.isArray(doc.tags) ? doc.tags : [],
  }))

const categories = [...new Set(allDocs.map((doc) => doc.category))]
let activeCategory = 'all'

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

function toHref(file) {
  return `./${String(file).replace(/^\/+/, '')}`
}

function renderFilters() {
  const entries = [
    { key: 'all', label: '全部', count: allDocs.length },
    ...categories.map((category) => ({
      key: category,
      label: category,
      count: allDocs.filter((doc) => doc.category === category).length,
    })),
  ]

  filters.innerHTML = entries
    .map(
      ({ key, label, count }) => `
        <button
          class="filter${key === activeCategory ? ' is-active' : ''}"
          type="button"
          data-category="${escapeHtml(key)}"
          aria-pressed="${key === activeCategory}"
        >
          ${escapeHtml(label)}
          <span class="filter-count">${count}</span>
        </button>`
    )
    .join('')
}

function renderDocs() {
  const filtered =
    activeCategory === 'all'
      ? allDocs
      : allDocs.filter((doc) => doc.category === activeCategory)

  visibleCount.textContent =
    activeCategory === 'all'
      ? `共 ${allDocs.length} 篇`
      : `${filtered.length} / ${allDocs.length} 篇`

  if (filtered.length === 0) {
    grid.innerHTML = `
      <p class="empty">
        ${
          allDocs.length === 0
            ? '还没有文档。把 HTML 文件放进 <code>projects/docs/</code>，再在 <code>docs.js</code> 里登记。'
            : '这个分类下暂时没有文档。'
        }
      </p>`
    return
  }

  grid.innerHTML = filtered
    .map((doc) => {
      const index = allDocs.indexOf(doc) + 1
      const tags = doc.tags
        .map((tag) => `<span class="doc-tag">${escapeHtml(tag)}</span>`)
        .join('')

      return `
        <article class="doc-card" data-category="${escapeHtml(doc.category)}">
          <div class="doc-card-top">
            <span class="doc-index">${String(index).padStart(2, '0')}</span>
            <span class="doc-category">${escapeHtml(doc.category)}</span>
          </div>
          <h3 class="doc-title">
            <a href="${escapeHtml(toHref(doc.file))}">${escapeHtml(doc.title)}</a>
          </h3>
          ${doc.subtitle ? `<p class="doc-subtitle">${escapeHtml(doc.subtitle)}</p>` : ''}
          ${doc.summary ? `<p class="doc-summary">${escapeHtml(doc.summary)}</p>` : ''}
          <div class="doc-card-bottom">
            <div class="doc-tags">${tags}</div>
            <span class="doc-open" aria-hidden="true">阅读文章 <span>→</span></span>
          </div>
        </article>`
    })
    .join('')
}

filters.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-category]')
  if (!button) return

  activeCategory = button.dataset.category
  filters.querySelectorAll('.filter').forEach((item) => {
    const active = item === button
    item.classList.toggle('is-active', active)
    item.setAttribute('aria-pressed', String(active))
  })
  renderDocs()
})

docCount.textContent = `${allDocs.length} 篇文档`
renderFilters()
renderDocs()
