/**
 * Explore 项目注册表。
 *
 * 新增项目时只需在这里加一条记录：
 * - entry：项目首页路径（相对于站点根目录，末尾保留 /）
 * - pages：项目内可直达的页面，可选；有多个页面时门户会逐一列出
 * - status：online（在线）| wip（制作中）| offline（已下线）
 *
 * 路径不要以 / 开头，门户会自动拼接 Vite 的 BASE_URL。
 */
export const projects = [
  {
    id: 'travel',
    title: '北京旅行',
    summary:
      '故宫中轴线地图导览，搭配恭王府参观笔记；支持景点定位、语音讲解与沿途打卡。',
    tags: ['旅行', '地图', '语音'],
    status: 'online',
    entry: 'projects/travel/',
    pages: [
      { title: '故宫导览', path: 'projects/travel/' },
      { title: '恭王府笔记', path: 'projects/travel/gongwangfu.html' },
    ],
  },
  {
    id: 'docs',
    title: '知识文档',
    summary: '前端、计算机网络、计算机组成等学习笔记的长期归档，随时翻阅回顾。',
    tags: ['前端', '计算机网络', '计算机组成'],
    status: 'online',
    entry: 'projects/docs/',
  },
]
