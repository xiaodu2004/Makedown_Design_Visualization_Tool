# 墨图 Studio

**Markdown 写作与自由排版演示画布，集中在一个桌面工作台。**

墨图 Studio 以 Python + PySide6 提供桌面窗口和原生文件操作，界面由 React、TypeScript 构建，也可直接在浏览器中运行。当前版本支持实时 Markdown 预览、Mermaid 图示、多页演示画布、PDF 导出和本地自动备份。

[English](README.en.md)

## 功能概览

| 模式 | 可以做什么 | 常用文件 |
| --- | --- | --- |
| Markdown | 编辑与实时预览文档，插入表格、提示卡、列表和 Mermaid 图示，导出 Markdown、HTML、PDF | `.md`、`.markdown`、`.txt` |
| 演示画布 | 在 16:9 页面上自由拖拽组件，制作多页演示，保存项目或导出 PDF | `.motu.json`、`.md`、`.pdf` |

## 运行桌面版

需要 Node.js 20+、Python 3.10+，以及可运行 Qt 图形界面的桌面环境。首次运行先安装依赖并构建界面：

```bash
npm ci
npm run build
python3 -m pip install -r requirements-desktop.txt
python3 desktop/studio.py
```

之后只需运行 `python3 desktop/studio.py`。修改前端源码后，需要重新执行 `npm run build`，桌面版才会加载新界面。桌面版的文件菜单提供新建、打开、保存和另存为；Markdown 模式可导出 HTML，两个模式均可导出 PDF。

桌面启动检查：

```bash
python3 desktop/studio.py --smoke
```

## 运行浏览器版

```bash
npm run dev
```

打开终端输出的本地地址。浏览器版的保存操作会下载文件；导出 PDF 时，在系统打印窗口选择“保存为 PDF”。

## 使用 Markdown 模式

- 点击顶部标题可以重命名当前文档。
- 在编辑区输入 Markdown；右侧会实时更新。工具栏的「插入组件」提供提示卡、有序列表、表格、分隔线、流程图、时间线和思维导图模板。窄屏设备用「编辑 / 预览」切换。
- 使用 `mermaid` 代码块生成流程图等图示。
- 点击预览中的标题可定位到源码。
- 桌面版使用「打开」载入 `.md`、`.markdown` 或 `.txt` 文件，`Ctrl+S` 保存到本地文件；浏览器版用「导入」和「导出」传递文件。

Markdown 模式可导出源码 `.md`、当前预览的 `.html` 和 PDF。导出 HTML 或 PDF 前，请等待 Mermaid 图示渲染完成。HTML 会包含已渲染的图示；远程图片仍依赖其原始地址。

## 使用演示画布

- 点击顶部「演示画布」切换到幻灯片工作区。可以添加文字、提示卡、标签、表格、代码块、本地图片和矩形、圆角矩形、圆形、三角形、菱形、箭头、线条；拖动组件改变位置，拖右下角调整尺寸。在右侧编辑表格单元格、文字、对齐、字号、颜色、透明度、圆角、描边、投影、图片填充、层级与页面背景。
- 选中组件后，方向键每次移动 1 像素，按住 `Shift` 时每次移动 10 像素；`Delete` 删除组件。点击空白处可编辑页面名称、背景，并从图层列表选中组件。
- 画布支持添加、复制、删除页面；使用「保存项目」保存为 `.motu.json`，随后可继续编辑。桌面版 `Ctrl+S` 保存当前模式的文件。
- 在演示画布中点击「转到 Markdown」，墨图会写入 `motu-slide` 画布块；墨图 Studio 的 Markdown 预览和 PDF 导出会保留组件的位置、大小、颜色、形状与图片。「导出 .md」保存这种版式文档。普通 Markdown 阅读器通常只会显示画布块源码；需要通用文档时使用「纯文字 .md」，它按页面顺序提取标题、正文、提示卡、标签、表格、代码和图片，但不保留自由定位与装饰形状。嵌入图片会使 `.md` 文件变大。
- 演示画布的「导出 PDF」会输出全部页面。

画布支持 PNG、JPEG、WebP 和 SVG 图片，单张不超过 **4 MB**。图片会嵌入项目文件与版式 Markdown，因此文件可能较大。桌面版单次打开或保存的文档、项目与导出内容上限为 **20 MB**。画布转换到 Markdown 编辑器会替换编辑器当前内容，请先保存需要保留的文档。

## 文件与备份

Markdown 与演示画布分别自动备份到当前应用的本地存储。自动备份方便恢复当前工作，但正式文件仍应通过「保存」或「导出」写入磁盘。新建和打开会替换当前模式的内容。

| 内容 | 推荐保存方式 | 说明 |
| --- | --- | --- |
| 可继续编辑的 Markdown | `.md` | 保留 Markdown 源码 |
| 可继续编辑的画布 | `.motu.json` | 保留页面、组件及属性 |
| 保留画布版式的 Markdown | `motu-slide` `.md` | 需在墨图 Studio 中预览版式 |
| 通用 Markdown | 「纯文字 .md」 | 保留内容，舍弃自由排版 |
| 分享或打印 | `.html` / `.pdf` | HTML 用于 Markdown 预览；PDF 可用于两个模式 |

## 项目结构与技术栈

| 路径 | 用途 |
| --- | --- |
| `src/App.tsx` | Markdown 编辑、预览和导出 |
| `src/CanvasStudio.tsx` | 演示画布、组件和版式转换 |
| `desktop/studio.py` | PySide6 窗口、文件对话框和 PDF 导出 |
| `requirements-desktop.txt` | 桌面版 Python 依赖 |

前端使用 React、TypeScript、Vite、CodeMirror、react-markdown、remark-gfm 和 Mermaid；桌面层使用 Python、PySide6、Qt WebEngine 与 Qt WebChannel。
