import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Circle, Code2, Copy, Download, FileText, Image, Layers, Minus, Plus, Square, Table2, Tag, Trash2, Triangle, Type, Upload } from 'lucide-react'
import './canvas.css'

type Kind = 'title' | 'text' | 'rect' | 'roundRect' | 'ellipse' | 'triangle' | 'diamond' | 'arrow' | 'line' | 'callout' | 'badge' | 'table' | 'code' | 'image'
type Align = 'left' | 'center' | 'right'
export type Item = { id: string; kind: Kind; x: number; y: number; w: number; h: number; text: string; color: string; background: string; fontSize: number; src?: string; align?: Align; bold?: boolean; opacity?: number; radius?: number; borderColor?: string; borderWidth?: number; shadow?: boolean; imageFit?: 'contain' | 'cover' }
export type Slide = { id: string; name: string; background: string; items: Item[] }
export type Deck = { title: string; slides: Slide[] }
type Drag = { id: string; mode: 'move' | 'resize'; startX: number; startY: number; item: Item }
const KEY = 'motu-canvas-v1'
const uid = () => Math.random().toString(36).slice(2, 11)
const initial: Deck = { title: '我的演示文稿', slides: [{ id: uid(), name: '封面', background: '#ffffff', items: [
  { id: uid(), kind: 'title', x: 80, y: 135, w: 770, h: 100, text: '让想法，自由成形', color: '#172d2b', background: 'transparent', fontSize: 58 },
  { id: uid(), kind: 'text', x: 84, y: 265, w: 700, h: 70, text: '在墨图 Studio 中拖拽组件，制作你的演示页面。', color: '#5d7771', background: 'transparent', fontSize: 25 },
  { id: uid(), kind: 'rect', x: 83, y: 367, w: 123, h: 8, text: '', color: '#55bea9', background: '#55bea9', fontSize: 16 },
] }] }

function loadDeck(): Deck {
  try {
    const value = localStorage.getItem(KEY)
    if (value) {
      const parsed = JSON.parse(value) as Deck
      if (typeof parsed.title === 'string' && Array.isArray(parsed.slides) && parsed.slides.length) return parsed
    }
  } catch { /* Keep the default canvas. */ }
  return initial
}
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!)
const safeName = (value: string) => value.replace(/[\\/:*?"<>|]/g, '-').trim() || '我的演示文稿'

const shapeKinds: Kind[] = ['rect', 'roundRect', 'ellipse', 'triangle', 'diamond', 'arrow', 'line']
const textKinds: Kind[] = ['title', 'text', 'callout', 'badge', 'code']
const kindName: Record<Kind, string> = { title: '标题', text: '正文', rect: '矩形', roundRect: '圆角矩形', ellipse: '圆形', triangle: '三角形', diamond: '菱形', arrow: '箭头', line: '线条', callout: '提示卡', badge: '标签', table: '表格', code: '代码块', image: '图片' }
const parseTable = (value: string) => value.split('\n').map(row => row.split('\t'))
function itemVisualStyle(item: Item): React.CSSProperties {
  return {
    width: '100%', height: '100%', boxSizing: 'border-box', overflow: 'hidden', whiteSpace: 'pre-wrap', lineHeight: 1.22,
    color: item.color, background: item.background, fontSize: item.fontSize,
    fontWeight: (item.bold ?? (item.kind === 'title')) ? 800 : 400,
    textAlign: item.align || 'left', opacity: item.opacity ?? 1,
    borderRadius: item.kind === 'ellipse' ? '50%' : item.radius ?? (item.kind === 'roundRect' ? 20 : item.kind === 'callout' ? 18 : item.kind === 'badge' ? 999 : 0),
    border: item.borderWidth ? `${item.borderWidth}px solid ${item.borderColor || item.color}` : undefined,
    boxShadow: item.shadow ? '0 12px 28px #0003' : undefined,
    clipPath: item.kind === 'triangle' ? 'polygon(50% 0, 100% 100%, 0 100%)' : item.kind === 'diamond' ? 'polygon(50% 0, 100% 50%, 50% 100%, 0 50%)' : item.kind === 'arrow' ? 'polygon(0 28%, 70% 28%, 70% 0, 100% 50%, 70% 100%, 70% 72%, 0 72%)' : undefined,
    padding: item.kind === 'callout' ? '16px 20px' : item.kind === 'badge' ? '8px 18px' : item.kind === 'code' ? '15px 18px' : 0,
    display: ['callout', 'badge'].includes(item.kind) ? 'flex' : 'block', alignItems: ['callout', 'badge'].includes(item.kind) ? 'center' : undefined,
    justifyContent: ['callout', 'badge'].includes(item.kind) ? (item.align === 'right' ? 'flex-end' : item.align === 'left' ? 'flex-start' : 'center') : undefined,
    fontFamily: item.kind === 'code' ? 'Consolas, "Liberation Mono", monospace' : undefined,
  }
}
function itemStyle(item: Item): React.CSSProperties { return { left: item.x, top: item.y, width: item.w, height: item.h } }
function itemContent(item: Item) {
  if (item.kind === 'image') return <img src={item.src} alt={item.text || '图片'} draggable={false} style={{ width: '100%', height: '100%', objectFit: item.imageFit || 'contain', pointerEvents: 'none' }} />
  if (item.kind === 'table') return <table className="canvas-table"><tbody>{parseTable(item.text).map((row, ri) => <tr key={ri}>{row.map((cell, ci) => ri === 0 ? <th key={ci}>{cell}</th> : <td key={ci}>{cell}</td>)}</tr>)}</tbody></table>
  return item.text
}
function itemMarkup(item: Item) {
  const visual = itemVisualStyle(item)
  const css = Object.entries(visual).filter(([, value]) => value !== undefined).map(([key, value]) => `${key.replace(/[A-Z]/g, match => '-' + match.toLowerCase())}:${typeof value === 'number' && !['opacity', 'fontWeight', 'lineHeight'].includes(key) ? `${value}px` : value}`).join(';')
  const content = item.kind === 'image' ? `<img src="${escapeHtml(item.src || '')}" alt="${escapeHtml(item.text)}" style="width:100%;height:100%;object-fit:${item.imageFit || 'contain'}">` : item.kind === 'table' ? `<table class="canvas-table"><tbody>${parseTable(item.text).map((row, ri) => `<tr>${row.map(cell => `<${ri === 0 ? 'th' : 'td'}>${escapeHtml(cell)}</${ri === 0 ? 'th' : 'td'}>`).join('')}</tr>`).join('')}</tbody></table>` : escapeHtml(item.text).replace(/\n/g, '<br>')
  return `<div class="item" style="left:${item.x}px;top:${item.y}px;width:${item.w}px;height:${item.h}px"><div style="${escapeHtml(css)}">${content}</div></div>`
}
export function deckHtml(deck: Deck) {
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${escapeHtml(deck.title)}</title><style>@page{size:13.333in 7.5in;margin:0}*{box-sizing:border-box}html,body{margin:0;padding:0;background:white;font-family:Arial,"Microsoft YaHei",sans-serif}.slide{position:relative;width:960px;height:540px;overflow:hidden;break-after:page;page-break-after:always}.slide:last-child{break-after:auto;page-break-after:auto}.item{position:absolute;overflow:hidden;white-space:pre-wrap;line-height:1.22}.canvas-table{width:100%;height:100%;border-collapse:collapse;table-layout:fixed;font-size:inherit}.canvas-table th,.canvas-table td{border:1px solid #a8c5bd;padding:8px;overflow:hidden;text-overflow:ellipsis}.canvas-table th{background:#e4f3ee;font-weight:700}</style></head><body>${deck.slides.map(slide => `<section class="slide" style="background:${escapeHtml(slide.background)}">${slide.items.map(itemMarkup).join('')}</section>`).join('')}</body></html>`
}

function markdownText(value: string) {
  return value.trim().replace(/\\/g, '\\\\').replace(/([`*_\[\]<>])/g, '\\$1').replace(/^([#>+-]|\d+\.)\s/gm, '\\$&')
}

export function deckMarkdown(deck: Deck) {
  const sections: string[] = []
  for (const slide of deck.slides) {
    const lines = [`## ${markdownText(slide.name || '未命名页面')}`]
    const sorted = [...slide.items].sort((a, b) => a.y - b.y || a.x - b.x)
    for (const item of sorted) {
      const content = markdownText(item.text)
      if (item.kind === 'title' && content) lines.push(`### ${content.replace(/\n/g, '  \n')}`)
      else if (item.kind === 'text' && content) lines.push(content.replace(/\n/g, '  \n'))
      else if (['callout', 'badge'].includes(item.kind) && content) lines.push(content.split('\n').map(line => `> ${line}`).join('\n'))
      else if (item.kind === 'code' && content) lines.push(`\`\`\`\n${item.text.replace(/\`\`\`/g, '\`\`\\\`')}\n\`\`\``)
      else if (item.kind === 'table') lines.push(parseTable(item.text).map((row, index) => `| ${row.map(cell => markdownText(cell).replace(/\|/g, '\\|')).join(' | ')} |${index === 0 ? `\n| ${row.map(() => '---').join(' | ')} |` : ''}`).join('\n'))
      else if (item.kind === 'image') {
        const label = markdownText(item.text || '图片').replace(/\n/g, ' ')
        if (item.src?.startsWith('data:image/')) lines.push(`![${label}](${item.src})`)
        else lines.push(`[图片：${label}]`)
      }
    }
    sections.push(lines.join('\n\n'))
  }
  return `# ${markdownText(deck.title || '我的演示文稿')}\n\n${sections.join('\n\n---\n\n')}\n`
}

export function deckVisualMarkdown(deck: Deck) {
  return `${deck.slides.map(slide => `\`\`\`motu-slide\n${JSON.stringify({ version: 1, slide }, null, 2)}\n\`\`\``).join('\n\n')}\n`
}

export function SlidePreview({ slide }: { slide: Slide }) {
  const color = (value: string) => /^(?:#[0-9a-fA-F]{3,8}|transparent)$/.test(value) ? value : 'transparent'
  return <svg className="motu-slide-preview" viewBox="0 0 960 540" role="img" aria-label={slide.name} xmlns="http://www.w3.org/2000/svg">
    <rect width="960" height="540" fill={color(slide.background)} />
    {slide.items.map(item => <foreignObject key={item.id} x={item.x} y={item.y} width={item.w} height={item.h}>
      <div style={{ ...itemVisualStyle(item), color: color(item.color), background: color(item.background) }}>
        {item.kind === 'image' ? <img src={/^data:image\/(?:png|jpeg|webp|gif|svg\+xml);base64,/.test(item.src || '') ? item.src : undefined} alt={item.text || '图片'} style={{ width: '100%', height: '100%', objectFit: item.imageFit || 'contain' }} /> : itemContent(item)}
      </div>
    </foreignObject>)}
  </svg>
}

export default function CanvasStudio({ onPdf, onConvert, notify }: { onPdf: (html: string, title: string, landscape: boolean) => Promise<void>; onConvert: (title: string, markdown: string) => void; notify: (message: string) => void }) {
  const [deck, setDeck] = useState<Deck>(loadDeck)
  const [slideId, setSlideId] = useState(() => loadDeck().slides[0].id)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [scale, setScale] = useState(0.8)
  const viewportRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<Drag | null>(null)
  const imageRef = useRef<HTMLInputElement>(null)
  const importRef = useRef<HTMLInputElement>(null)
  const slide = deck.slides.find(value => value.id === slideId) || deck.slides[0]
  const selected = slide.items.find(value => value.id === selectedId)

  useEffect(() => { const handler = () => void onPdf(deckHtml(deck), deck.title, true); window.addEventListener('canvas-export-pdf', handler); return () => window.removeEventListener('canvas-export-pdf', handler) }, [deck, onPdf])
  useEffect(() => {
    const command = (event: Event) => {
      const value = (event as CustomEvent<string>).detail
      if (value === 'save') void exportDeck()
      if (value === 'saveAs') void exportDeck(true)
      if (value === 'open') void openProject()
      if (value === 'new' && window.confirm('新建画布会替换当前画布。请先保存需要保留的项目。')) { void window.studio?.resetProject(); const next: Slide = { id: uid(), name: '第 1 页', background: '#ffffff', items: [] }; setDeck({ title: '我的演示文稿', slides: [next] }); setSlideId(next.id); setSelectedId(null) }
    }
    window.addEventListener('canvas-command', command)
    return () => window.removeEventListener('canvas-command', command)
  }, [deck])

  useEffect(() => { const timer = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(deck)) } catch { notify('本地备份空间不足，请导出画布文件') } }, 300); return () => clearTimeout(timer) }, [deck])
  useEffect(() => {
    const viewport = viewportRef.current
    if (!viewport) return
    const resize = () => setScale(Math.min(1.15, Math.max(0.35, (viewport.clientWidth - 72) / 960), Math.max(0.35, (viewport.clientHeight - 72) / 540)))
    const observer = new ResizeObserver(resize)
    observer.observe(viewport)
    resize()
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (!selectedId || ['INPUT', 'TEXTAREA'].includes((event.target as HTMLElement).tagName)) return
      if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); removeItem() }
      else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
        event.preventDefault()
        const step = event.shiftKey ? 10 : 1
        updateItem(selectedId, item => ({ ...item, x: item.x + (event.key === 'ArrowRight' ? step : event.key === 'ArrowLeft' ? -step : 0), y: item.y + (event.key === 'ArrowDown' ? step : event.key === 'ArrowUp' ? -step : 0) }))
      }
    }
    window.addEventListener('keydown', keydown)
    return () => window.removeEventListener('keydown', keydown)
  }, [selectedId, slideId])

  function updateSlide(id: string, edit: (slide: Slide) => Slide) { setDeck(current => ({ ...current, slides: current.slides.map(value => value.id === id ? edit(value) : value) })) }
  function updateItem(id: string, edit: (item: Item) => Item) { updateSlide(slideId, current => ({ ...current, items: current.items.map(item => item.id === id ? edit(item) : item) })) }
  function addItem(kind: Kind, src?: string) {
    const presets: Record<Kind, Partial<Item>> = {
      title: { w: 520, h: 76, text: '在右侧属性面板编辑标题', fontSize: 44, color: '#172d2b' },
      text: { w: 420, h: 92, text: '点击这里编辑正文内容', fontSize: 24, color: '#334c48' },
      rect: { w: 220, h: 120, background: '#65cbb5' }, roundRect: { w: 240, h: 130, background: '#65cbb5', radius: 24 }, ellipse: { w: 160, h: 160, background: '#65cbb5' },
      triangle: { w: 180, h: 155, background: '#65cbb5' }, diamond: { w: 180, h: 155, background: '#65cbb5' }, arrow: { w: 240, h: 110, background: '#65cbb5' },
      line: { w: 260, h: 4, background: '#65cbb5' },
      callout: { w: 320, h: 115, text: '重点提示', fontSize: 28, background: '#daf4ed', color: '#1c675b' },
      badge: { w: 150, h: 55, text: '新标签', fontSize: 22, background: '#d8f2e9', color: '#176a57', bold: true, align: 'center' },
      table: { w: 480, h: 180, text: '项目\t状态\t负责人\n需求分析\t完成\t张三\n界面设计\t进行中\t李四', fontSize: 17, background: '#ffffff' },
      code: { w: 430, h: 170, text: 'const idea = "墨图 Studio";\nconsole.log(idea);', fontSize: 19, color: '#e4f7f0', background: '#193630', radius: 12 },
      image: { w: 300, h: 200, src, text: '图片' },
    }
    const item: Item = { id: uid(), kind, x: 120, y: 120, w: 200, h: 100, text: '', color: '#203b36', background: 'transparent', fontSize: 20, ...presets[kind] }
    updateSlide(slideId, current => ({ ...current, items: [...current.items, item] }))
    setSelectedId(item.id)
  }
  function removeItem() { if (!selectedId) return; updateSlide(slideId, current => ({ ...current, items: current.items.filter(item => item.id !== selectedId) })); setSelectedId(null) }
  function duplicateItem() { if (!selected) return; const copy = { ...selected, id: uid(), x: selected.x + 24, y: selected.y + 24 }; updateSlide(slideId, current => ({ ...current, items: [...current.items, copy] })); setSelectedId(copy.id) }
  function changeLayer(direction: number) { if (!selectedId) return; updateSlide(slideId, current => { const items = [...current.items]; const index = items.findIndex(item => item.id === selectedId); const next = Math.max(0, Math.min(items.length - 1, index + direction)); if (index >= 0) items.splice(next, 0, ...items.splice(index, 1)); return { ...current, items } }) }
  function startDrag(event: PointerEvent, item: Item, mode: Drag['mode']) {
    event.preventDefault(); event.stopPropagation(); (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
    setSelectedId(item.id); dragRef.current = { id: item.id, mode, startX: event.clientX, startY: event.clientY, item: { ...item } }
  }
  function moveDrag(event: PointerEvent) {
    const drag = dragRef.current
    if (!drag) return
    const dx = Math.round((event.clientX - drag.startX) / scale), dy = Math.round((event.clientY - drag.startY) / scale)
    updateItem(drag.id, item => drag.mode === 'move' ? { ...item, x: Math.max(-item.w + 20, drag.item.x + dx), y: Math.max(-item.h + 20, drag.item.y + dy) } : { ...item, w: Math.max(30, drag.item.w + dx), h: Math.max(4, drag.item.h + dy) })
  }
  function addSlide() { const next: Slide = { id: uid(), name: `第 ${deck.slides.length + 1} 页`, background: '#ffffff', items: [] }; setDeck(current => ({ ...current, slides: [...current.slides, next] })); setSlideId(next.id); setSelectedId(null) }
  function duplicateSlide() { const next: Slide = { ...slide, id: uid(), name: `${slide.name} 副本`, items: slide.items.map(item => ({ ...item, id: uid() })) }; setDeck(current => ({ ...current, slides: [...current.slides, next] })); setSlideId(next.id); setSelectedId(null) }
  function deleteSlide() { if (deck.slides.length === 1) return; const slides = deck.slides.filter(value => value.id !== slideId); setDeck({ ...deck, slides }); setSlideId(slides[0].id); setSelectedId(null) }
  async function addImage(file?: File) { if (!file) return; if (file.size > 4 * 1024 * 1024) { notify('图片不能超过 4 MB'); return }; const reader = new FileReader(); reader.onload = () => addItem('image', String(reader.result)); reader.readAsDataURL(file) }
  async function exportDeck(saveAs = false) {
    const content = JSON.stringify(deck, null, 2)
    if (window.studio) { try { const result = await window.studio.saveProject({ title: deck.title, content, saveAs }); if (result) notify('画布项目已保存') } catch (error) { notify(error instanceof Error ? error.message : '保存项目失败') }; return }
    const blob = new Blob([content], { type: 'application/json' }); const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = `${safeName(deck.title)}.motu.json`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); notify('画布项目已导出')
  }
  function acceptDeck(content: string) { const parsed = JSON.parse(content) as Deck; if (!parsed.slides?.length || typeof parsed.title !== 'string' || parsed.slides.some(value => !Array.isArray(value.items) || value.items.some(item => !kindName[item.kind]))) throw Error(); setDeck(parsed); setSlideId(parsed.slides[0].id); setSelectedId(null); notify('画布项目已打开') }
  async function importDeck(file?: File) { if (!file) return; try { acceptDeck(await file.text()) } catch { notify('无法打开这个画布文件') } }
  async function openProject() { if (!window.studio) { importRef.current?.click(); return }; try { const result = await window.studio.openProject(); if (result) acceptDeck(result.content) } catch (error) { notify(error instanceof Error ? error.message : '无法打开这个画布文件') } }

  async function exportMarkdown(plainText = false) {
    const content = plainText ? deckMarkdown(deck) : deckVisualMarkdown(deck)
    if (window.studio) {
      try { const result = await window.studio.exportMarkdown({ title: deck.title, content }); if (result) notify('Markdown 已导出') }
      catch (error) { notify(error instanceof Error ? error.message : 'Markdown 导出失败') }
      return
    }
    const url = URL.createObjectURL(new Blob([content], { type: 'text/markdown;charset=utf-8' }))
    const link = document.createElement('a'); link.href = url; link.download = `${safeName(deck.title)}.md`; link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    notify('Markdown 已下载')
  }

  return <div className="canvas-studio">
    <div className="canvas-toolbar"><div className="canvas-deck-name"><span>演示画布</span><input aria-label="演示文稿标题" value={deck.title} onChange={event => setDeck({ ...deck, title: event.target.value })} /></div><div className="canvas-toolbar-actions"><button onClick={() => void openProject()}><Upload size={15}/>打开</button><button onClick={() => void exportDeck()}><Download size={15}/>保存项目</button><button onClick={() => onConvert(deck.title, deckVisualMarkdown(deck))} title="在墨图 Studio 的 Markdown 预览中保留画布版式"><FileText size={15}/>转到 Markdown</button><button onClick={() => void exportMarkdown()} title="导出墨图专用版式 .md 文件"><Download size={15}/>导出 .md</button><button onClick={() => void exportMarkdown(true)} title="导出通用 Markdown，仅提取文字和图片"><FileText size={15}/>纯文字 .md</button><button className="canvas-pdf" onClick={() => void onPdf(deckHtml(deck), deck.title, true)}><Download size={15}/>导出 PDF</button></div><input ref={importRef} hidden type="file" accept=".json,.motu.json,application/json" onChange={event => { void importDeck(event.target.files?.[0]); event.target.value = '' }} /></div>
    <div className="canvas-body"><aside className="canvas-slides"><div className="canvas-aside-heading">页面 <span>{deck.slides.length}</span></div>{deck.slides.map((value, index) => <button key={value.id} className={`slide-thumb ${value.id === slide.id ? 'selected' : ''}`} onClick={() => { setSlideId(value.id); setSelectedId(null) }}><span className="thumb-number">{index + 1}</span><span className="thumb-preview" style={{ background: value.background }}>{value.items.slice(0, 5).map(item => <span key={item.id} style={{ left: `${item.x / 9.6}%`, top: `${item.y / 5.4}%`, width: `${item.w / 9.6}%`, height: `${item.h / 5.4}%`, background: ['rect','ellipse','line','callout'].includes(item.kind) ? item.background : 'transparent', color: item.color, borderRadius: item.kind === 'ellipse' ? '50%' : 0 }}>{['title','text'].includes(item.kind) ? item.text.slice(0, 13) : ''}</span>)}</span><span className="thumb-label">{value.name}</span></button>)}<button className="add-slide" onClick={addSlide}><Plus size={16}/> 添加页面</button><div className="slide-actions"><button onClick={duplicateSlide} title="复制页面"><Copy size={15}/></button><button onClick={deleteSlide} title="删除页面" disabled={deck.slides.length === 1}><Trash2 size={15}/></button></div></aside>
      <div className="canvas-center"><div className="component-bar"><button onClick={() => addItem('title')}><Type size={17}/>标题</button><button onClick={() => addItem('text')}><Type size={15}/>正文</button><button onClick={() => addItem('callout')}><Layers size={16}/>提示卡</button><button onClick={() => addItem('badge')}><Tag size={16}/>标签</button><button onClick={() => addItem('table')}><Table2 size={16}/>表格</button><button onClick={() => addItem('code')}><Code2 size={16}/>代码</button><span className="component-divider"/><button onClick={() => addItem('rect')}><Square size={16}/>矩形</button><button onClick={() => addItem('roundRect')}><Square size={16}/>圆角</button><button onClick={() => addItem('ellipse')}><Circle size={16}/>圆形</button><button onClick={() => addItem('triangle')}><Triangle size={16}/>三角</button><button onClick={() => addItem('diamond')}><Square size={16} style={{ transform: 'rotate(45deg) scale(.75)' }}/>菱形</button><button onClick={() => addItem('arrow')}><span className="arrow-icon">➜</span>箭头</button><button onClick={() => addItem('line')}><Minus size={16}/>线条</button><span className="component-divider"/><button onClick={() => imageRef.current?.click()}><Image size={16}/>图片</button><input ref={imageRef} hidden type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={event => { void addImage(event.target.files?.[0]); event.target.value = '' }} /></div><div className="canvas-viewport" ref={viewportRef} onClick={() => setSelectedId(null)}><div className="canvas-scaled" style={{ width: 960 * scale, height: 540 * scale }}><div className="slide-artboard" style={{ transform: `scale(${scale})`, background: slide.background }}>{slide.items.map(item => <div key={item.id} role="button" tabIndex={0} aria-label={`${kindName[item.kind]}组件`} className={`canvas-item ${selectedId === item.id ? 'selected' : ''}`} style={itemStyle(item)} onPointerDown={event => startDrag(event, item, 'move')} onPointerMove={moveDrag} onPointerUp={() => dragRef.current = null} onClick={event => event.stopPropagation()}><div className="canvas-item-visual" style={itemVisualStyle(item)}>{itemContent(item)}</div>{selectedId === item.id && <span className="resize-handle" onPointerDown={event => startDrag(event, item, 'resize')} onPointerMove={moveDrag} onPointerUp={() => dragRef.current = null} />}</div>)}</div></div></div><div className="canvas-hint">拖动组件自由排版 · 拖右下角调整尺寸 · 方向键微调 · Delete 删除 <span>{Math.round(scale * 100)}%</span></div></div>
      <aside className="canvas-inspector"><div className="canvas-aside-heading">属性</div>{selected ? <div className="inspector-fields">
        <div className="inspector-kind">{kindName[selected.kind]}</div>
        {textKinds.includes(selected.kind) && <label>内容<textarea value={selected.text} onChange={event => updateItem(selected.id, item => ({ ...item, text: event.target.value }))} rows={selected.kind === 'code' ? 6 : 4}/></label>}
        {selected.kind === 'table' && <div className="table-editor"><div className="inspector-section-title">表格内容</div>{parseTable(selected.text).map((row, rowIndex) => <div className="table-editor-row" key={rowIndex}>{row.map((cell, colIndex) => <input key={colIndex} aria-label={`第 ${rowIndex + 1} 行第 ${colIndex + 1} 列`} value={cell} onChange={event => updateItem(selected.id, item => { const rows = parseTable(item.text); rows[rowIndex][colIndex] = event.target.value.replace(/[\t\n]/g, ' '); return { ...item, text: rows.map(value => value.join('\t')).join('\n') } })}/>)}</div>)}<div className="table-editor-actions"><button onClick={() => updateItem(selected.id, item => ({ ...item, text: `${item.text}\n${parseTable(item.text)[0].map(() => '单元格').join('\t')}` }))}>+ 行</button><button onClick={() => updateItem(selected.id, item => ({ ...item, text: parseTable(item.text).map(row => [...row, '单元格'].join('\t')).join('\n') }))}>+ 列</button><button onClick={() => updateItem(selected.id, item => ({ ...item, text: parseTable(item.text).slice(0, -1).join('\n') }))} disabled={parseTable(selected.text).length <= 1}>− 行</button><button onClick={() => updateItem(selected.id, item => ({ ...item, text: parseTable(item.text).map(row => row.slice(0, -1).join('\t')).join('\n') }))} disabled={parseTable(selected.text)[0].length <= 1}>− 列</button></div></div>}
        {selected.kind === 'image' && <><label>图片说明<input value={selected.text} onChange={event => updateItem(selected.id, item => ({ ...item, text: event.target.value }))}/></label><label>填充方式<select value={selected.imageFit || 'contain'} onChange={event => updateItem(selected.id, item => ({ ...item, imageFit: event.target.value as Item['imageFit'] }))}><option value="contain">完整显示</option><option value="cover">铺满裁切</option></select></label></>}
        <div className="inspector-section-title">布局</div>
        <div className="field-pair"><label>X<input type="number" value={selected.x} onChange={event => updateItem(selected.id, item => ({ ...item, x: Number(event.target.value) }))}/></label><label>Y<input type="number" value={selected.y} onChange={event => updateItem(selected.id, item => ({ ...item, y: Number(event.target.value) }))}/></label></div>
        <div className="field-pair"><label>宽度<input type="number" min="30" value={selected.w} onChange={event => updateItem(selected.id, item => ({ ...item, w: Math.max(30, Number(event.target.value)) }))}/></label><label>高度<input type="number" min="4" value={selected.h} onChange={event => updateItem(selected.id, item => ({ ...item, h: Math.max(4, Number(event.target.value)) }))}/></label></div>
        <div className="inspector-section-title">外观</div>
        {(textKinds.includes(selected.kind) || selected.kind === 'table') && <><label>字号<input type="range" min="8" max="90" value={selected.fontSize} onChange={event => updateItem(selected.id, item => ({ ...item, fontSize: Number(event.target.value) }))}/><input type="number" min="8" max="120" value={selected.fontSize} onChange={event => updateItem(selected.id, item => ({ ...item, fontSize: Number(event.target.value) }))}/></label>{selected.kind !== 'table' && <div className="inspector-toggle-row"><button className={selected.bold ?? selected.kind === 'title' ? 'active' : ''} onClick={() => updateItem(selected.id, item => ({ ...item, bold: !(item.bold ?? item.kind === 'title') }))}>粗体</button><select aria-label="文字对齐" value={selected.align || 'left'} onChange={event => updateItem(selected.id, item => ({ ...item, align: event.target.value as Align }))}><option value="left">左对齐</option><option value="center">居中</option><option value="right">右对齐</option></select></div>}</>}
        <div className="field-pair">{!shapeKinds.includes(selected.kind) && selected.kind !== 'image' && <label>文字色<input type="color" value={selected.color} onChange={event => updateItem(selected.id, item => ({ ...item, color: event.target.value }))}/></label>}<label>填充色<input type="color" value={selected.background === 'transparent' ? '#ffffff' : selected.background} onChange={event => updateItem(selected.id, item => ({ ...item, background: event.target.value }))}/></label></div>
        <label>透明度 <span>{Math.round((selected.opacity ?? 1) * 100)}%</span><input type="range" min="0" max="100" value={Math.round((selected.opacity ?? 1) * 100)} onChange={event => updateItem(selected.id, item => ({ ...item, opacity: Number(event.target.value) / 100 }))}/></label>
        {!['image', 'ellipse', 'triangle', 'diamond', 'arrow', 'line', 'table'].includes(selected.kind) && <label>圆角 <span>{selected.radius ?? (selected.kind === 'roundRect' ? 20 : selected.kind === 'callout' ? 18 : selected.kind === 'badge' ? 999 : 0)} px</span><input type="range" min="0" max="80" value={Math.min(80, selected.radius ?? (selected.kind === 'roundRect' ? 20 : selected.kind === 'callout' ? 18 : selected.kind === 'badge' ? 80 : 0))} onChange={event => updateItem(selected.id, item => ({ ...item, radius: Number(event.target.value) }))}/></label>}
        {!['image', 'table', 'triangle', 'diamond', 'arrow'].includes(selected.kind) && <><div className="field-pair"><label>描边<input type="number" min="0" max="20" value={selected.borderWidth || 0} onChange={event => updateItem(selected.id, item => ({ ...item, borderWidth: Math.max(0, Number(event.target.value)) }))}/></label><label>描边色<input type="color" value={selected.borderColor || selected.color} onChange={event => updateItem(selected.id, item => ({ ...item, borderColor: event.target.value }))}/></label></div></>}
        <label className="inspector-check"><input type="checkbox" checked={selected.shadow || false} onChange={event => updateItem(selected.id, item => ({ ...item, shadow: event.target.checked }))}/> 投影</label>
        <div className="inspector-section-title">图层</div><div className="inspector-actions"><button onClick={() => changeLayer(1)}>上移一层</button><button onClick={() => changeLayer(-1)}>下移一层</button><button onClick={duplicateItem}>复制</button><button onClick={removeItem}>删除</button></div>
      </div> : <div className="inspector-fields"><p className="inspector-empty">选择画布中的组件，调整位置、尺寸和样式。</p><label>页面名称<input value={slide.name} onChange={event => updateSlide(slideId, value => ({ ...value, name: event.target.value }))}/></label><label>页面背景<input type="color" value={slide.background} onChange={event => updateSlide(slideId, value => ({ ...value, background: event.target.value }))}/></label><div className="inspector-section-title">当前页面图层</div><div className="layer-list">{[...slide.items].reverse().map(item => <button key={item.id} onClick={() => setSelectedId(item.id)}>{kindName[item.kind]} · {item.text.slice(0, 12) || '图形'}</button>)}</div></div>}</aside>
    </div>
  </div>
}
