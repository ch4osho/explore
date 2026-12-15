# AGENTS.md

## 项目概览
- Explore 是个人静态门户：首页门户 + `projects/` 下的独立子站。
- 技术栈：Vite 5 + 原生 HTML/CSS/JS，无后端，部署到 GitHub Pages。
- 线上地址：https://ch4osho.github.io/explore/

## 常用命令
- `npm run dev`：本地开发，http://localhost:5173/
- `npm run build`：构建到 `dist/`
- `npm run preview`：本地预览构建产物

## 目录约定
- `portal/`：门户的样式与渲染脚本。
- `shared/projects.js`：项目注册表；新增项目必须在这里登记。
- `shared/theme.css`：公共设计变量与基础样式。
- `projects/<id>/`：一个独立子项目；`projects/_template/` 是新项目模板。
- 项目之间不要互相 import，通用内容才放进 `shared/`。
- 站点级公共静态资源放在 `public/`。

## 新增项目
1. 复制 `projects/_template` 为 `projects/<项目id>`，项目 id 使用小写英文。
2. 在 `shared/projects.js` 中增加一条记录。
3. `entry` 和 `pages[].path` 使用相对站点根的路径，且不要以 `/` 开头。
4. 页面返回门户使用 `../../` 相对路径；项目自己的资源使用相对路径引用。
5. 运行 `npm run dev` 验证，必要时运行 `npm run build`。

## 重要约束
- 保持纯前端、原生 JS/CSS，不引入新框架或依赖，除非确有必要。
- 所有路径必须兼容部署 base：生产环境为 `/explore/`，由工作流注入 `BASE_PATH`。
- GitHub Pages 没有后端；依赖开发服务器写入接口的功能（如锚点、校准）只能在 `npm run dev` 下使用。
- `projects/` 下的 `.html` 会自动成为 Vite 入口；以 `_` 开头的目录或文件名会被跳过。
- 不要提交 `dist/` 和 `node_modules/`。
