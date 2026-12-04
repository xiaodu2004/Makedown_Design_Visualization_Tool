import { isValidElement, useEffect, useMemo, useRef, useState } from 'react'
import CodeMirror, { type ReactCodeMirrorRef } from '@uiw/react-codemirror'
import { markdown } from '@codemirror/lang-markdown'
import { EditorView } from '@codemirror/view'
import Markdown, { defaultUrlTransform } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import {
  Bold, Check, ChevronDown, Code2, Columns2, Download, FilePlus2,
  FileText, Heading1, Image, Italic, Link2, List, ListChecks, Menu,
  Moon, PanelRightClose, PanelRightOpen, Share2, Sun, Upload,
  Workflow, X,
} from 'lucide-react'
import { sample } from './sample'
import CanvasStudio, { SlidePreview, type Slide } from './CanvasStudio'

const STORAGE_KEY = 'motu-document-v1'
type Doc = { title: string; content: string; updatedAt: number }
type Theme = 'dark' | 'light'
type MobileView = 'edit' | 'preview'

function loadDocument(): Doc {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved) {
      const parsed = JSON.parse(saved) as Doc
      if (typeof parsed.title === 'string' && typeof parsed.content === 'string') return parsed
    }
  } catch { /* Private browsing can disable storage. */ }
  return { title: '未命名文档', content: sample, updatedAt: Date.now() }
}

function downloadFile(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function safeName(name: string) {
  return name.trim().replace(/[\\/:*?"<>|]/g, '-').slice(0, 80) || '未命名文档'
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!)
}

let diagramNumber = 0
let mermaidLoader: Promise<typeof import('mermaid')> | undefined
function MermaidDiagram({ code, theme }: { code: string; theme: Theme }) {
  const [svg, setSvg] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    const render = async () => {
      try {
        mermaidLoader ??= import('mermaid')
        const mermaid = (await mermaidLoader).default
        mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: theme === 'dark' ? 'dark' : 'neutral', fontFamily: 'Inter, system-ui, sans-serif' })
        const id = `motu-diagram-${++diagramNumber}`
        const result = await mermaid.render(id, code)
        if (active) { setSvg(result.svg); setError('') }
      } catch (cause) {
        if (active) {
          setSvg('')
          setError(cause instanceof Error ? cause.message : '图示语法有误，请检查 Mermaid 代码。')
        }
      }
    }
    render()
    return () => { active = false }
  }, [code, theme])

  if (error) return <div className="diagram-error" role="alert"><strong>图示无法渲染</strong><span>{error}</span><code>{code}</code></div>
  return <div className="mermaid-diagram" aria-label="Mermaid 图示" dangerouslySetInnerHTML={{ __html: svg || '<span class="diagram-loading">图示渲染中…</span>' }} />
}

const exportCss = `
  *{box-sizing:border-box}body{max-width:850px;margin:0 auto;padding:48px 32px;color:#263238;background:#fff;font:17px/1.75 system-ui,-apple-system,"Segoe UI",sans-serif}
  h1,h2,h3,h4{line-height:1.3;color:#172b2c;margin:1.7em 0 .7em}h1{font-size:2.3em;margin-top:0}h2{font-size:1.65em;border-bottom:1px solid #e4e9e6;padding-bottom:.35em}
  p,ul,ol,blockquote,table,pre{margin:0 0 1.35em}a{color:#087d78}blockquote{border-left:4px solid #56b6a9;padding:.1em 1.2em;color:#596b6b;background:#f5faf8}
  code{font:0.9em ui-monospace,SFMono-Regular,Consolas,monospace;background:#f1f5f4;padding:.15em .35em;border-radius:4px}pre{background:#19272b;color:#e7f1ee;padding:1.2em;overflow:auto;border-radius:10px}pre code{background:none;color:inherit;padding:0}
  table{border-collapse:collapse;width:100%}th,td{border:1px solid #dce5e2;padding:.55em .8em;text-align:left}th{background:#f3f7f5}img{max-width:100%}hr{border:0;border-top:1px solid #dce5e2;margin:2em 0}
  .mermaid-diagram{overflow-x:auto;text-align:center;margin:2em 0;padding:1.5em;background:#192326;border-radius:10px}.mermaid-diagram svg{max-width:100%}.diagram-error{padding:1em;background:#fff2f0;color:#912d23;border-radius:8px;white-space:pre-wrap}
  .motu-slide-preview{display:block;width:100%;height:auto;margin:0 0 24px;box-shadow:0 8px 28px #0002}
  .canvas-table{width:100%;height:100%;border-collapse:collapse;table-layout:fixed;font-size:inherit}.canvas-table th,.canvas-table td{border:1px solid #a8c5bd;padding:8px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.canvas-table th{background:#e4f3ee;font-weight:700}
  input[type=checkbox]{accent-color:#087d78;margin-right:.5em}@media print{body{padding:0}}
`

export default function App() {
  const [doc, setDoc] = useState<Doc>(loadDocument)
  const [mode, setMode] = useState<'markdown' | 'canvas'>(() => localStorage.getItem('motu-mode') === 'canvas' ? 'canvas' : 'markdown')
  const [theme, setTheme] = useState<Theme>(() => localStorage.getItem('motu-theme') === 'light' ? 'light' : 'dark')
  const [filePath, setFilePath] = useState<string | null>(null)
  const [desktopReady, setDesktopReady] = useState(Boolean(window.studio))
  const [mobileView, setMobileView] = useState<MobileView>('edit')
  const [previewOpen, setPreviewOpen] = useState(true)
  const [exportOpen, setExportOpen] = useState(false)
  const [outlineOpen, setOutlineOpen] = useState(false)
  const [saveState, setSaveState] = useState<'saving' | 'saved' | 'error'>('saved')
  const [previewContent, setPreviewContent] = useState(doc.content)
  const [toast, setToast] = useState('')
  const editorRef = useRef<ReactCodeMirrorRef>(null)
  const previewRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const editorExtensions = useMemo(() => [markdown(), EditorView.lineWrapping], [])

  useEffect(() => { try { localStorage.setItem('motu-mode', mode) } catch { /* Storage can be unavailable. */ } }, [mode])

  useEffect(() => {
    setSaveState('saving')
    const timer = window.setTimeout(() => {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(doc)); setSaveState('saved') }
      catch { setSaveState('error') }
    }, 350)
    return () => window.clearTimeout(timer)
  }, [doc])

  useEffect(() => {
    const timer = window.setTimeout(() => setPreviewContent(doc.content), 180)
    return () => window.clearTimeout(timer)
  }, [doc.content])

  useEffect(() => { try { localStorage.setItem('motu-theme', theme) } catch { /* Storage can be unavailable. */ } }, [theme])
  useEffect(() => {
    const ready = () => setDesktopReady(true)
    window.addEventListener('studio-ready', ready)
    if (window.studio) setDesktopReady(true)
    return () => window.removeEventListener('studio-ready', ready)
  }, [])
  useEffect(() => { document.title = `${doc.title || '未命名文档'} · 墨图 Studio` }, [doc.title])
  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 3000)
    return () => window.clearTimeout(timer)
  }, [toast])
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault()
        if (mode === 'canvas') { window.dispatchEvent(new CustomEvent('canvas-command', { detail: 'save' })); return }
        if (window.studio) void saveDesktop()
        else { downloadFile(`${safeName(doc.title)}.md`, doc.content, 'text/markdown;charset=utf-8'); setToast('Markdown 已下载') }
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [doc, mode])

  const headings = useMemo(() => doc.content.split('\n').flatMap((line, index) => {
    const match = /^(#{1,3})\s+(.+)$/.exec(line)
    return match ? [{ level: match[1].length, label: match[2].replace(/[*_`]/g, ''), line: index + 1 }] : []
  }), [doc.content])
  const words = doc.content.trim() ? doc.content.trim().split(/\s+/).length : 0
  const characters = doc.content.length

  function updateContent(content: string) { setDoc(current => ({ ...current, content, updatedAt: Date.now() })) }
  function updateTitle(title: string) { setDoc(current => ({ ...current, title, updatedAt: Date.now() })) }
  function goToLine(line: number) {
    const view = editorRef.current?.view
    if (!view) return
    const position = view.state.doc.line(Math.min(line, view.state.doc.lines)).from
    view.dispatch({ selection: { anchor: position }, scrollIntoView: true })
    view.focus()
    setMobileView('edit')
    setOutlineOpen(false)
  }
  function insert(before: string, after = '', placeholder = '') {
    const view = editorRef.current?.view
    if (!view) return
    const range = view.state.selection.main
    const selected = view.state.sliceDoc(range.from, range.to) || placeholder
    const text = before + selected + after
    view.dispatch({ changes: { from: range.from, to: range.to, insert: text }, selection: { anchor: range.from + before.length, head: range.from + before.length + selected.length } })
    view.focus()
  }
  function insertTemplate(template: string) {
    const view = editorRef.current?.view
    if (!view) return
    const range = view.state.selection.main
    const prefix = range.from > 0 && view.state.sliceDoc(range.from - 1, range.from) !== '\n' ? '\n\n' : ''
    const suffix = range.to < view.state.doc.length && view.state.sliceDoc(range.to, range.to + 1) !== '\n' ? '\n\n' : '\n'
    const text = prefix + template + suffix
    view.dispatch({ changes: { from: range.from, to: range.to, insert: text }, selection: { anchor: range.from + prefix.length + template.length } })
    view.focus()
  }
  function newDocument() {
    if (!window.confirm('新建文档会替换当前内容。请先保存需要保留的文档。')) return
    if (window.studio) void window.studio.resetFile()
    setFilePath(null)
    setDoc({ title: '未命名文档', content: '# 新文档\n\n从这里开始写作。\n', updatedAt: Date.now() })
    setToast('已新建文档')
  }
  async function openDesktop() {
    if (!window.studio) return
    if (!window.confirm('打开文件会替换当前内容。请先保存需要保留的文档。')) return
    try {
      const opened = await window.studio.open()
      if (!opened) return
      setDoc({ title: opened.title, content: opened.content, updatedAt: Date.now() })
      setFilePath(opened.path)
      setMobileView('edit')
      setToast('文件已打开')
    } catch (error) { setToast(error instanceof Error ? error.message : '打开文件失败') }
  }
  async function saveDesktop(saveAs = false) {
    if (!window.studio) return
    try {
      const saved = await window.studio.save({ title: doc.title, content: doc.content, saveAs })
      if (!saved) return
      setFilePath(saved.path)
      setDoc(current => ({ ...current, title: saved.title }))
      setToast('文件已保存')
    } catch (error) { setToast(error instanceof Error ? error.message : '保存失败') }
  }
  async function importFile(file?: File) {
    if (!file) return
    if (!window.confirm('导入文件会替换当前内容。请先导出需要保留的文档。')) {
      if (fileRef.current) fileRef.current.value = ''
      return
    }
    try {
      const content = await file.text()
      setDoc({ title: file.name.replace(/\.(md|markdown|txt)$/i, ''), content, updatedAt: Date.now() })
      setMobileView('edit')
      setToast(`已导入 ${file.name}`)
    } catch { setToast('导入失败，请重试') }
    if (fileRef.current) fileRef.current.value = ''
  }
  function exportMarkdown() {
    if (window.studio) { void saveDesktop(true); setExportOpen(false); return }
    downloadFile(`${safeName(doc.title)}.md`, doc.content, 'text/markdown;charset=utf-8')
    setExportOpen(false)
    setToast('Markdown 已下载')
  }
  async function exportHtml() {
    if (previewContent !== doc.content) { setToast('预览更新中，请稍后再导出'); return }
    if (previewRef.current?.querySelector('.diagram-loading')) {
      setToast('图示仍在渲染，请稍后再导出 HTML')
      return
    }
    const body = previewRef.current?.innerHTML || ''
    const html = `<!doctype html>\n<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(doc.title)}</title><style>${exportCss}</style></head><body><article>${body}</article></body></html>`
    if (window.studio) {
      try {
        const saved = await window.studio.exportHtml({ title: doc.title, html })
        if (saved) { setExportOpen(false); setToast('HTML 已导出') }
      } catch (error) { setToast(error instanceof Error ? error.message : '导出失败') }
    } else {
      downloadFile(`${safeName(doc.title)}.html`, html, 'text/html;charset=utf-8')
      setExportOpen(false)
      setToast('HTML 已下载')
    }
  }

  async function exportPdf(html?: string, title?: string, landscape = false) {
    if (!html) {
      if (previewContent !== doc.content || previewRef.current?.querySelector('.diagram-loading')) { setToast('预览仍在更新，请稍后导出 PDF'); return }
      const visualSlides = /```motu-slide\b/.test(doc.content)
      landscape = visualSlides
      const slidePdfCss = visualSlides ? '@page{size:13.333in 7.5in;margin:0}body{max-width:none;width:960px;margin:0;padding:0}article{width:960px}.motu-slide-preview{width:960px;height:540px;margin:0;box-shadow:none;break-after:page;page-break-after:always}.motu-slide-preview:last-child{break-after:auto;page-break-after:auto}' : ''
      html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${escapeHtml(doc.title)}</title><style>${exportCss}${slidePdfCss}</style></head><body><article>${previewRef.current?.innerHTML || ''}</article></body></html>`
      title = doc.title
    }
    setExportOpen(false)
    if (window.studio) {
      try { const saved = await window.studio.exportPdf({ html, title: title || '未命名文档', landscape }); if (saved) setToast('正在生成 PDF…') }
      catch (error) { setToast(error instanceof Error ? error.message : 'PDF 导出失败') }
    } else {
      const frame = document.createElement('iframe')
      frame.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none'
      frame.srcdoc = html
      frame.onload = () => { frame.contentWindow?.focus(); frame.contentWindow?.print(); window.setTimeout(() => frame.remove(), 30000) }
      document.body.appendChild(frame)
      setToast('请在打印窗口选择“保存为 PDF”')
    }
  }

  async function convertCanvasToMarkdown(title: string, content: string) {
    if (!window.confirm('转为 Markdown 会替换当前 Markdown 编辑器的内容。请先保存需要保留的文档。')) return
    if (window.studio) {
      try { await window.studio.resetFile() }
      catch (error) { setToast(error instanceof Error ? error.message : '无法新建 Markdown 文档'); return }
    }
    setFilePath(null)
    setDoc({ title: title || '我的演示文稿', content, updatedAt: Date.now() })
    setMode('markdown')
    setMobileView('edit')
    setToast('已转为墨图版式 Markdown，预览保留画布布局')
  }

  useEffect(() => {
    const listener = () => window.studio?.onPdfFinished((_path, success) => setToast(success ? 'PDF 已导出' : 'PDF 导出失败'))
    window.addEventListener('studio-ready', listener)
    if (window.studio) listener()
    return () => window.removeEventListener('studio-ready', listener)
  }, [])

  useEffect(() => {
    if (!window.studio) return
    return window.studio.onCommand(command => {
      if (mode === 'canvas' && ['new', 'open', 'save', 'saveAs'].includes(command)) { window.dispatchEvent(new CustomEvent('canvas-command', { detail: command })); return }
      if (command === 'new') newDocument()
      if (command === 'open') void openDesktop()
      if (command === 'save') void saveDesktop()
      if (command === 'saveAs') void saveDesktop(true)
      if (command === 'exportHtml' && mode === 'markdown') void exportHtml()
      if (command === 'exportPdf') mode === 'canvas' ? window.dispatchEvent(new Event('canvas-export-pdf')) : void exportPdf()
    })
  }, [desktopReady, doc, previewContent, mode])

  const renderHeading = (Tag: 'h1' | 'h2' | 'h3') => ({ node, children, ...props }: any) =>
    <Tag {...props} className="jump-heading" onClick={() => node?.position?.start?.line && goToLine(node.position.start.line)} title="点击定位到源码">{children}</Tag>

  return <div className={`app theme-${theme}`}>
    <header className="topbar">
      <div className="brand" aria-label="墨图 Studio"><div className="brand-mark"><span>墨</span></div><div className="brand-copy"><strong>墨图 Studio</strong><small>MARKDOWN WORKSPACE</small></div></div>
      <div className="topbar-divider" />
      <div className="mode-switch"><button className={mode === 'markdown' ? 'active' : ''} onClick={() => setMode('markdown')}><FileText size={15}/> Markdown</button><button className={mode === 'canvas' ? 'active' : ''} onClick={() => setMode('canvas')}><Columns2 size={15}/> 演示画布</button></div>
      {mode === 'markdown' && <div className="document-title-wrap"><FileText size={17} strokeWidth={1.8} /><input aria-label="文档标题" className="document-title" value={doc.title} onChange={event => updateTitle(event.target.value)} spellCheck={false} /><span className="extension">.md</span></div>}
      <div className="top-actions">
        <span className={`save-indicator ${saveState}`}><span className="save-dot" />{mode === 'canvas' ? '本地自动备份' : saveState === 'saved' ? '已自动备份' : saveState === 'saving' ? '备份中' : '本地备份不可用'}</span>
        <button className="icon-button theme-toggle" title={theme === 'dark' ? '切换浅色模式' : '切换深色模式'} aria-label="切换主题" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</button>
        {mode === 'markdown' && desktopReady && <button className="save-button" onClick={() => void saveDesktop()}><Check size={15}/> 保存</button>}
        {mode === 'markdown' && <div className="export-wrap"><button className="primary-button" onClick={() => setExportOpen(!exportOpen)} aria-expanded={exportOpen}><Download size={16} /> 导出 <ChevronDown size={14} /></button>{exportOpen && <><button className="click-away" aria-label="关闭导出菜单" onClick={() => setExportOpen(false)} /><div className="export-menu"><button onClick={exportMarkdown}><FileText size={17} /><span><strong>Markdown 文件</strong><small>保留源码，继续编辑</small></span></button><button onClick={exportHtml}><Share2 size={17} /><span><strong>HTML 网页</strong><small>包含当前预览与图示</small></span></button><button onClick={() => void exportPdf()}><Download size={17} /><span><strong>PDF 文档</strong><small>导出当前预览</small></span></button></div></>}</div>}
      </div>
    </header>

    {mode === 'canvas' ? <CanvasStudio onPdf={exportPdf} onConvert={convertCanvasToMarkdown} notify={setToast}/> : <div className="workspace">
      <aside className={`sidebar ${outlineOpen ? 'sidebar-open' : ''}`}>
        <div className="sidebar-header"><span>工作区</span><button className="icon-button sidebar-close" onClick={() => setOutlineOpen(false)} aria-label="关闭目录"><X size={18}/></button></div>
        <button className="sidebar-item active"><FileText size={17}/><span>{doc.title || '未命名文档'}.md</span><span className="active-bar" /></button>
        <div className="sidebar-section-title">文档目录</div>
        <nav className="outline" aria-label="文档目录">{headings.length ? headings.map((heading, index) => <button key={`${heading.line}-${index}`} className={`outline-item level-${heading.level}`} onClick={() => goToLine(heading.line)} title={heading.label}>{heading.label}</button>) : <p className="empty-outline">输入标题后会显示在这里</p>}</nav>
        <div className="sidebar-bottom"><div className="sidebar-tip"><span className="tip-icon">✦</span><strong>写作小提示</strong><p>使用 <code>```mermaid</code> 代码块，让复杂想法成为清晰图示。</p></div><div className="sidebar-version">墨图 · 首版工作台</div></div>
      </aside>

      <main className="main-content">
        <div className="toolbar">
          <div className="toolbar-left">
            <button className="icon-button mobile-menu" aria-label="打开目录" onClick={() => setOutlineOpen(true)}><Menu size={19}/></button>
            <div className="breadcrumb"><span>工作区</span><span className="slash">/</span><strong>{doc.title || '未命名文档'}</strong></div>
          </div>
          <div className="toolbar-right"><button className="text-button" onClick={newDocument}><FilePlus2 size={16}/> 新建</button><button className="text-button" onClick={() => desktopReady ? void openDesktop() : fileRef.current?.click()}><Upload size={16}/> {desktopReady ? '打开' : '导入'}</button><input ref={fileRef} type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" hidden onChange={event => importFile(event.target.files?.[0])}/><span className="toolbar-separator"/><button className="icon-button preview-toggle" onClick={() => setPreviewOpen(!previewOpen)} title={previewOpen ? '隐藏预览' : '显示预览'} aria-label={previewOpen ? '隐藏预览' : '显示预览'}>{previewOpen ? <PanelRightClose size={18}/> : <PanelRightOpen size={18}/>}</button></div>
        </div>

        <div className="mobile-tabs"><button className={mobileView === 'edit' ? 'selected' : ''} onClick={() => setMobileView('edit')}>编辑</button><button className={mobileView === 'preview' ? 'selected' : ''} onClick={() => setMobileView('preview')}>预览</button></div>

        <div className={`panes ${previewOpen ? '' : 'preview-hidden'} mobile-${mobileView}`}>
          <section className="pane editor-pane" aria-label="Markdown 编辑器">
            <div className="pane-heading"><div className="pane-heading-label"><Code2 size={16}/><span>编辑器</span><span className="pane-badge">MARKDOWN</span></div><span className="pane-heading-note">专注模式，畅快书写</span></div>
            <div className="format-bar"><button title="标题" aria-label="插入标题" onClick={() => insert('## ', '', '小标题')}><Heading1 size={18}/></button><button title="加粗" aria-label="插入加粗" onClick={() => insert('**', '**', '重点内容')}><Bold size={17}/></button><button title="斜体" aria-label="插入斜体" onClick={() => insert('*', '*', '文字')}><Italic size={17}/></button><button title="链接" aria-label="插入链接" onClick={() => insert('[', '](https://example.com)', '链接文字')}><Link2 size={17}/></button><span className="format-divider"/><button title="无序列表" aria-label="插入列表" onClick={() => insert('- ', '', '列表项')}><List size={18}/></button><button title="任务列表" aria-label="插入任务列表" onClick={() => insert('- [ ] ', '', '待办事项')}><ListChecks size={18}/></button><button title="代码块" aria-label="插入代码块" onClick={() => insert('```\n', '\n```', '代码')}><Code2 size={17}/></button><span className="format-divider"/><button title="Mermaid 图示" aria-label="插入 Mermaid 图示" onClick={() => insert('```mermaid\n', '\n```', 'flowchart LR\n    A[开始] --> B[完成]')}><Workflow size={18}/></button><button title="图片" aria-label="插入图片链接" onClick={() => insert('![图片说明](', ')', 'https://example.com/image.png')}><Image size={18}/></button><details className="format-components"><summary>插入组件 <ChevronDown size={13}/></summary><div className="format-component-menu" onClick={event => event.currentTarget.parentElement?.removeAttribute('open')}><button onClick={() => insertTemplate('> **提示**\n> 在这里填写重要说明。')}>提示卡片</button><button onClick={() => insertTemplate('1. 第一步\n2. 第二步\n3. 第三步')}>有序列表</button><button onClick={() => insertTemplate('| 项目 | 状态 | 负责人 |\n| --- | --- | --- |\n| 需求分析 | 完成 | 张三 |\n| 界面设计 | 进行中 | 李四 |')}>表格</button><button onClick={() => insertTemplate('---')}>分隔线</button><button onClick={() => insertTemplate('```mermaid\nflowchart LR\n  A[开始] --> B[设计] --> C[完成]\n```')}>流程图</button><button onClick={() => insertTemplate('```mermaid\ntimeline\n  title 项目里程碑\n  规划 : 明确目标\n  设计 : 完成方案\n  发布 : 正式上线\n```')}>时间线</button><button onClick={() => insertTemplate('```mermaid\nmindmap\n  root((中心主题))\n    分支一\n      要点 A\n    分支二\n      要点 B\n```')}>思维导图</button></div></details></div>
            <CodeMirror ref={editorRef} value={doc.content} onChange={updateContent} extensions={editorExtensions} theme={theme} basicSetup={{ lineNumbers: true, highlightActiveLine: true, foldGutter: true }} height="100%" className="code-editor" aria-label="Markdown 源码" />
          </section>

          {<section className="pane preview-pane" aria-label="文档预览"><div className="pane-heading"><div className="pane-heading-label"><Columns2 size={16}/><span>实时预览</span><span className="live-badge"><span/>LIVE</span></div><span className="pane-heading-note">所见即所得</span></div><div className="preview-scroll"><div className="preview-page" ref={previewRef}><Markdown remarkPlugins={[remarkGfm]} urlTransform={(url, key, node) => key === 'src' && node.tagName === 'img' && /^data:image\/(?:png|jpeg|webp|gif|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(url) ? url : defaultUrlTransform(url)} components={{ h1: renderHeading('h1'), h2: renderHeading('h2'), h3: renderHeading('h3'), code({ className, children, ...props }) { const language = /language-([\w-]+)/.exec(className || '')?.[1]; if (language === 'mermaid') return <MermaidDiagram code={String(children).replace(/\n$/, '')} theme={theme}/>; if (language === 'motu-slide') { try { const data = JSON.parse(String(children)) as { version: number; slide: Slide }; if (data.version === 1 && typeof data.slide?.name === 'string' && Array.isArray(data.slide.items) && data.slide.items.every(item => typeof item.id === 'string' && typeof item.kind === 'string' && Number.isFinite(item.x) && Number.isFinite(item.y) && Number.isFinite(item.w) && Number.isFinite(item.h))) return <SlidePreview slide={data.slide}/> } catch { /* Show invalid blocks as code. */ } } return <code className={className} {...props}>{children}</code> }, pre({ children }) { const element = isValidElement(children) ? children as React.ReactElement<{ className?: string }> : null; return element && (element.type === MermaidDiagram || element.type === SlidePreview || /^language-(mermaid|motu-slide)$/.test(element.props.className || '')) ? <>{children}</> : <pre>{children}</pre> } }}>{previewContent}</Markdown></div></div></section>}
        </div>
        <footer className="statusbar"><div title={filePath || undefined}><span className="status-accent"/> {filePath ? filePath.split(/[\\/]/).pop() : 'Markdown'} <span className="status-divider">·</span> UTF-8</div><div><span>{characters} 字符</span><span className="status-divider">·</span><span>{words} 词</span><span className="status-divider">·</span><span>本地备份</span><Check size={13}/></div></footer>
      </main>
    </div>}
    {outlineOpen && <button className="mobile-backdrop" aria-label="关闭目录" onClick={() => setOutlineOpen(false)}/>}
    {toast && <div className="toast" role="status"><Check size={16}/>{toast}</div>}
  </div>
}
