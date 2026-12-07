# 可视化编辑器

一个**纯前端**的可视化页面搭建器：从左侧拖拽组件、在右侧配置属性、实时预览，并能导入 / 导出 JSON。

构建产物可以直接**双击 `dist/index.html`** 在浏览器中使用（`file://`），无需任何服务器。

## ✨ 功能特性

- 🧩 **拖拽搭建**：组件面板拖入画布，支持容器嵌套、复制、删除、层级调整。
- ⚙️ **属性配置**：选中组件后在右侧面板配置属性、样式、事件等。
- 👀 **实时预览**：一键在「编辑 / 预览」之间切换，支持 PC / 移动端视图。
- 💾 **本地自动保存**：改动自动写入浏览器 `localStorage`，刷新不丢失；支持 `Ctrl/Cmd + S` 手动保存。
- 📥 **导入 / 导出**：导出当前页面 Schema 为 JSON，或导入已有 JSON 继续编辑。
- 📋 **复制 JSON**：一键复制当前页面 Schema。
- ♻️ **重置示例**：随时恢复为内置示例页面。
- 🎨 采用清爽的 `cxd` 主题。

## 🚀 快速开始（开发）

环境要求：Node.js ≥ 16。项目已内置 `.npmrc`（`legacy-peer-deps=true`），直接安装即可。

```bash
npm install
npm run dev
```

浏览器打开终端提示的地址（默认 <http://localhost:5173>）。

## 📦 构建产物（双击即用）

```bash
npm run build
```

构建后结构：

```
dist/
├─ index.html
└─ assets/
   ├─ app.js
   ├─ style.css
   └─ ...（少量字体资源）
```

**直接双击 `dist/index.html` 即可打开使用**（`file://`），不需要启动任何服务。

> 移动产物时请把 `index.html` 和同级的 `assets/` 目录一起移动。

为兼容 `file://`，构建做了这些处理：

- 入口脚本输出为**经典脚本（IIFE）+ `defer`**，避免 `type="module"` 在 `file://` 下被 CORS 拦截；
- 关闭代码分割（`inlineDynamicImports`），所有懒加载模块打进 `app.js`，避免运行时动态 `import()` 失败；
- 字体 / 小图片内联为 `data:` URI，离线图标字体正常显示；
- 产物使用相对路径 `./assets/...`。

## 📖 使用说明

| 操作 | 说明 |
| --- | --- |
| 添加组件 | 从左侧组件面板拖拽组件到中间画布 |
| 选中组件 | 点击画布中的组件，右侧出现属性面板 |
| 编辑属性 | 在右侧面板修改配置，画布实时更新 |
| 切换预览 | 点击顶部「预览 / 编辑」 |
| PC / 移动 | 顶部中间切换设备视图 |
| 导入 | 顶部「导入」选择 `*.json` 文件 |
| 导出 | 顶部「导出」下载当前 Schema |
| 保存 | 顶部「保存」或 `Ctrl/Cmd + S`，同时会自动保存 |

## 🗂 目录结构

```
amis-edit/
├─ index.html            # 开发入口 HTML
├─ vite.config.ts        # Vite 配置（经典脚本输出、file:// 兼容、主题）
├─ .npmrc                # legacy-peer-deps=true
├─ package.json
├─ README.md
├─ dist/                 # 构建产物（index.html + assets/）
└─ src/
   ├─ main.tsx           # 应用入口，加载主题与样式
   ├─ App.tsx            # 编辑器页面（工具栏 + Editor）
   ├─ initialSchema.ts   # 初始示例 Schema
   └─ styles.css         # 页面布局样式
```

## 🛠 技术实现

- 编辑器核心：`amis-editor` 的 `<Editor />` 组件（`value` / `onChange` 受控）。
- 运行时：React 16.14 + Vite 5 + Rollup（IIFE 输出）。
- 主题：`cxd`（`setDefaultTheme('cxd')` + `setThemeConfig(...)`）。
- `file://` 兼容：
  - 自定义 `transformIndexHtml` 插件：把 `type="module"` 改为经典脚本并加 `defer`，同时移除 `crossorigin`；
  - `rollupOptions.output.format = 'iife'` + `inlineDynamicImports = true`；
  - `assetsInlineLimit` 提高，内联字体与小图片。
- 其他兼容处理：
  - React 16 使用经典 JSX 转换（不依赖 `react/jsx-runtime`）。
  - `i18n-runtime` 固定为 `1.0.12`，并 alias 到其真实的 `lib` 入口。
- 本地持久化键名：`visual-editor-schema-v1`。

## 📄 License

MIT
