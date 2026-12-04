# Motu Studio

**Write in Markdown and arrange presentation slides freely in one desktop workspace.**

Motu Studio uses Python and PySide6 for its desktop window and native file operations. Its React and TypeScript interface can also run in a browser. The current version includes live Markdown preview, Mermaid diagrams, a multipage presentation canvas, PDF export, and local automatic backups.

[简体中文](README.md)

## Features at a glance

| Mode | What you can do | Common files |
| --- | --- | --- |
| Markdown | Write and preview documents; insert tables, callouts, lists, and Mermaid diagrams; export Markdown, HTML, or PDF | `.md`, `.markdown`, `.txt` |
| Presentation canvas | Drag components anywhere on 16:9 slides, create multiple slides, save an editable project, or export a PDF | `.motu.json`, `.md`, `.pdf` |

## Run from source

You need **Node.js 20+**, **Python 3.10+**, and a desktop environment capable of running Qt. For the first desktop launch:

```bash
npm ci
npm run build
python3 -m pip install -r requirements-desktop.txt
python3 desktop/studio.py
```

After the initial build and dependency installation, start the app with `python3 desktop/studio.py`. Run `npm run build` again after changing frontend source files so the desktop app loads the latest interface. The desktop File menu supports New, Open, Save, and Save As. HTML export is available in Markdown mode; PDF export works in both modes.

For the browser development version:

```bash
npm ci
npm run dev
```

Open the local address printed in the terminal. Browser saves download files. For a PDF, choose “Save as PDF” in the system print dialog.

Build and desktop startup checks:

```bash
npm run build
python3 desktop/studio.py --smoke
```

## Markdown workflow

- Rename the document with the title field at the top.
- Edit Markdown on the left and see the live preview on the right. On narrow screens, switch between “编辑” (Edit) and “预览” (Preview).
- Use the toolbar to insert headings, emphasis, links, lists, code blocks, and images. “插入组件” (Insert components) offers templates for callouts, numbered lists, tables, dividers, flowcharts, timelines, and mind maps.
- Write diagrams in `mermaid` code blocks. Click a heading in the document outline or preview to jump to its source.
- In the desktop app, “打开” (Open) accepts `.md`, `.markdown`, and `.txt` files; `Ctrl+S` saves the file. In the browser, use Import and Export to move content between a file and the editor.

Markdown mode exports the `.md` source, an `.html` page of the current preview, or a PDF. Wait for Mermaid diagrams to finish rendering before exporting HTML or PDF. Exported HTML includes diagrams that have already rendered; remote images still depend on their original URLs.

## Presentation canvas workflow

- Select “演示画布” (Presentation canvas) at the top. Add headings, body text, callouts, badges, tables, code blocks, local images, rectangles, rounded rectangles, circles, triangles, diamonds, arrows, and lines.
- Drag a component to move it, or drag its bottom-right handle to resize it. Arrow keys nudge the selection by one pixel, or ten pixels with `Shift`; `Delete` removes it.
- Edit a selected component in the right-hand properties panel. Controls include table cells and row/column changes, text alignment and size, colors, opacity, corners, border, shadow, image fit, and layer order. Click empty canvas space to edit the slide name and background or select a component from the layer list.
- Add, duplicate, or delete slides on the left. “保存项目” (Save project) writes an editable `.motu.json` file; “打开” (Open) loads one. Desktop `Ctrl+S` saves the current mode's file.
- “导出 PDF” (Export PDF) outputs every slide.

The canvas accepts PNG, JPEG, WebP, and SVG images up to **4 MB per image**. Images are embedded in project files and layout-preserving Markdown, so these files can become large. The desktop app limits each opened or saved document, project, and export payload to **20 MB**.

### Convert the canvas to Markdown

“转到 Markdown” (Convert to Markdown) and “导出 .md” (Export .md) store each slide in a `motu-slide` block. **Motu Studio** restores component positions, sizes, colors, shapes, and images in its Markdown preview and PDF export. Ordinary Markdown readers generally show the block source instead of the slide layout.

For a document readable in other Markdown apps, use “纯文字 .md” (Plain-text .md). It extracts headings, body text, callouts, badges, tables, code, and images in slide order, but drops free positioning and decorative shapes. Converting the canvas into the Markdown editor replaces the editor's current content, so save anything you want to keep first.

## Files and backups

Markdown and canvas work are backed up separately in the current app's local storage. Automatic backups help recover in-progress work; use Save or Export to keep a durable file on disk. Creating or opening a file can replace the current mode's content.

| Content | Recommended format | Notes |
| --- | --- | --- |
| Editable Markdown | `.md` | Keeps Markdown source |
| Editable canvas | `.motu.json` | Keeps slides, components, and properties |
| Layout-preserving Markdown | `motu-slide` `.md` | View the layout in Motu Studio |
| Portable Markdown | Plain-text `.md` | Keeps content, drops free positioning |
| Sharing or printing | `.html` / `.pdf` | HTML is for the Markdown preview; PDF works in both modes |

## Project layout and stack

| Path | Purpose |
| --- | --- |
| `src/App.tsx` | Markdown editor, preview, and export |
| `src/CanvasStudio.tsx` | Presentation canvas, components, and layout conversion |
| `desktop/studio.py` | PySide6 window, file dialogs, and PDF export |
| `requirements-desktop.txt` | Desktop Python dependency |

The frontend uses React, TypeScript, Vite, CodeMirror, react-markdown, remark-gfm, and Mermaid. The desktop layer uses Python, PySide6, Qt WebEngine, and Qt WebChannel.
