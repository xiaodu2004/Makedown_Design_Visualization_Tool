type Result<T> = { ok: boolean; result: T | null; error: string | null }

function unwrap<T>(value: string): T | null {
  const parsed = JSON.parse(value) as Result<T>
  if (!parsed.ok) throw new Error(parsed.error || '桌面文件操作失败')
  return parsed.result
}

export function initStudioBridge() {
  if (!window.qt?.webChannelTransport) return
  const script = document.createElement('script')
  script.src = 'qrc:///qtwebchannel/qwebchannel.js'
  script.onload = () => {
    if (!window.QWebChannel || !window.qt?.webChannelTransport) return
    new window.QWebChannel(window.qt.webChannelTransport, channel => {
      const native = channel.objects.studioBridge
      window.studio = {
        open: () => new Promise((resolve, reject) => native.open(raw => { try { resolve(unwrap(raw)) } catch (error) { reject(error) } })),
        save: payload => new Promise((resolve, reject) => native.save(JSON.stringify(payload), raw => { try { resolve(unwrap(raw)) } catch (error) { reject(error) } })),
        exportHtml: payload => new Promise((resolve, reject) => native.exportHtml(JSON.stringify(payload), raw => { try { resolve(unwrap(raw)) } catch (error) { reject(error) } })),
        exportMarkdown: payload => new Promise((resolve, reject) => native.exportMarkdown(JSON.stringify(payload), raw => { try { resolve(unwrap(raw)) } catch (error) { reject(error) } })),
        exportPdf: payload => new Promise((resolve, reject) => native.exportPdf(JSON.stringify(payload), raw => { try { resolve(unwrap(raw)) } catch (error) { reject(error) } })),
        openProject: () => new Promise((resolve, reject) => native.openProject(raw => { try { resolve(unwrap(raw)) } catch (error) { reject(error) } })),
        saveProject: payload => new Promise((resolve, reject) => native.saveProject(JSON.stringify(payload), raw => { try { resolve(unwrap(raw)) } catch (error) { reject(error) } })),
        resetProject: () => new Promise((resolve, reject) => native.resetProject(raw => { try { unwrap(raw); resolve() } catch (error) { reject(error) } })),
        onPdfFinished: callback => native.pdfFinished.connect(callback),
        resetFile: () => new Promise((resolve, reject) => native.resetFile(raw => { try { unwrap(raw); resolve() } catch (error) { reject(error) } })),
        onCommand: callback => {
          const listener = (event: Event) => callback((event as CustomEvent).detail)
          window.addEventListener('studio-command', listener)
          return () => window.removeEventListener('studio-command', listener)
        },
      }
      window.dispatchEvent(new Event('studio-ready'))
    })
  }
  document.head.appendChild(script)
}
