# Explore

个人小项目的静态门户：一个仓库、一个首页、每个项目一个独立子站。当前收录北京旅行项目（故宫导览 + 恭王府笔记）和知识文档库（HTTP 协议演进史、JavaScript 原型链、浏览器机制等），后续可直接在 `projects/` 下增加教育、游戏等纯 JS 项目。

- 线上地址：<https://ch4osho.github.io/explore/>
- 技术栈：Vite 5 + 原生 JS，无后端，托管在 GitHub Pages

## 本地运行

```bash
npm install
npm run dev      # 开发：http://localhost:5173/
npm run build    # 构建到 dist/
npm run preview  # 本地预览构建产物
```

开发服务器使用 `base: '/'`；生产构建 base 默认为 `/explore/`，在 GitHub Actions 中会自动取当前仓库名。

## 目录结构

```text
.
├─ index.html                  # 门户首页
├─ portal/                     # 门户的样式与渲染脚本
├─ shared/
│  ├─ projects.js              # 项目注册表（新增项目改这里）
│  └─ theme.css                # 公共设计变量与基础样式
├─ projects/
│  ├─ _template/               # 新项目模板，下划线开头不参与构建
│  ├─ travel/                  # 北京旅行项目
│  │  ├─ index.html            # 故宫导览
│  │  ├─ gongwangfu.html       # 恭王府笔记
│  │  ├─ assets/               # 项目自己的图片
│  │  └─ src/                  # 项目自己的 JS/CSS/数据
│  └─ docs/                    # 知识文档库
│     ├─ index.html            # 文档列表
│     ├─ docs.js               # 文档注册表（新增文档改这里）
│     ├─ style.css             # 列表页样式
│     ├─ main.js               # 列表渲染与分类筛选
│     ├─ http-evolution.html   # HTTP 协议演进史
│     ├─ js-prototype-gc-review.html  # 原型链与垃圾回收
│     ├─ js-prototype-chain-review.html  # JavaScript 原型链课程
│     └─ browser-internals.html  # 深入浏览器机制
├─ public/                     # 站点级公共静态资源（如 favicon）
├─ vite.config.js              # 多页面入口自动发现 + 本地开发接口
└─ .github/workflows/deploy.yml
```

所有 `projects/` 下的 `.html` 都会被 Vite 自动当作多页面入口，目录或文件名以 `_` 开头则跳过。每个项目自己管理自己的 JS、CSS 和资源，项目之间不互相 import；只有确实通用的内容才放进 `shared/`。

## 新增一个项目

1. 复制模板：

   ```powershell
   Copy-Item -Recurse projects/_template projects/<项目id>
   ```

   项目 id 用小写英文，例如 `education`、`game`。

2. 修改 `projects/<项目id>/index.html`、`style.css`、`main.js`。需要多页面时，直接在同一项目目录下再放 `.html` 文件即可，它们会自动进入构建。页面里的公共首页链接用相对路径 `../../`；资源放在项目自己的目录内，用相对路径引用。

3. 在 `shared/projects.js` 里注册：

   ```js
   {
     id: 'game',
     title: '小游戏',
     summary: '用一两句话介绍这个项目。',
     tags: ['游戏'],
     status: 'online',
     entry: 'projects/game/',
     pages: [
       { title: '开始游戏', path: 'projects/game/' },
     ],
   }
   ```

   路径相对站点根目录、不要以 `/` 开头，门户会自动套上部署 base。`pages` 可省略；有多个页面时门户会把它们逐一列出。

4. `npm run dev` 本地确认，然后提交并推送，GitHub Actions 会自动重新构建部署。

项目入口形如：`https://ch4osho.github.io/explore/projects/<项目id>/`。

## 新增一篇文档

1. 把独立的 HTML 文档放到 `projects/docs/` 目录。
2. 在 `projects/docs/docs.js` 的 `docs` 数组里增加一条记录，填写 `file`、`title`、`summary`、`category`、`tags` 等字段；`subtitle` 可选。
3. 运行 `npm run dev`，打开 `http://localhost:5173/projects/docs/` 检查文档列表和页面链接。

## 部署与路径

- `.github/workflows/deploy.yml` 在推送到 `main` 时执行 `npm ci`、`npm run build` 并用 `actions/deploy-pages` 发布 `dist/`。
- 部署 base 由工作流按当前仓库名写入 `BASE_PATH`，所以仓库改名后下一次部署会自然切换到新路径，不需要改代码。
- 如果以后绑定自定义域名，把工作流里的 `BASE_PATH` 改成 `/`，或在仓库 Variables 中配置。
- GitHub Pages 没有后端。旅游页面里的“添加锚点 / 校准”写入接口只存在于 `npm run dev` 的开发服务器；线上只能读取静态数据。其他项目请默认按纯前端方案设计。
