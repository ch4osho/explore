/**
 * Explore 知识文档库的文档注册表。
 *
 * 新增文档时：
 * 1. 把 HTML 文件放到 projects/docs/ 下；
 * 2. 在下面的 docs 数组里增加一条记录。
 *
 * file 相对当前目录；按数组顺序展示。
 */
export const docs = [
  {
    id: 'http-evolution',
    file: 'http-evolution.html',
    title: 'HTTP 协议演进史',
    subtitle: '从 HTTP/0.9 到 HTTP/3 的三十年',
    summary:
      '从 1991 年的 HTTP/0.9 到 2022 年的 HTTP/3，按历史顺序讲清每个版本的时代背景、解决的缺陷与核心机制，并补充 TCP/UDP/TLS 网络地基。',
    category: '计算机网络',
    tags: ['HTTP', '网络协议', '演进史'],
  },
  {
    id: 'js-prototype-gc-review',
    file: 'js-prototype-gc-review.html',
    title: '一个 null 引发的追问',
    subtitle: '原型链与垃圾回收',
    summary:
      '从浏览器中的 var a = null 出发，用生动比喻、互动实验与自测，讲清 JavaScript 的垃圾回收与原型链设计。',
    category: '前端',
    tags: ['JavaScript', '原型链', '垃圾回收'],
  },
]
