export {}

declare global {
  interface Window {
    qt?: { webChannelTransport?: unknown }
    QWebChannel?: new (transport: unknown, callback: (channel: { objects: { studioBridge: {
      open(callback: (response: string) => void): void
      save(payload: string, callback: (response: string) => void): void
      exportHtml(payload: string, callback: (response: string) => void): void
      exportMarkdown(payload: string, callback: (response: string) => void): void
      exportPdf(payload: string, callback: (response: string) => void): void
      openProject(callback: (response: string) => void): void
      saveProject(payload: string, callback: (response: string) => void): void
      resetProject(callback: (response: string) => void): void
      pdfFinished: { connect(callback: (path: string, success: boolean) => void): void }
      resetFile(callback: (response: string) => void): void
    } } }) => void) => void
    studio?: {
      open(): Promise<{ title: string; content: string; path: string } | null>
      save(payload: { title: string; content: string; saveAs?: boolean }): Promise<{ title: string; path: string } | null>
      exportHtml(payload: { title: string; html: string }): Promise<{ path: string } | null>
      exportMarkdown(payload: { title: string; content: string }): Promise<{ path: string } | null>
      exportPdf(payload: { title: string; html: string; landscape: boolean }): Promise<{ path: string } | null>
      openProject(): Promise<{ content: string; path: string } | null>
      saveProject(payload: { title: string; content: string; saveAs?: boolean }): Promise<{ path: string } | null>
      resetProject(): Promise<void>
      onPdfFinished(callback: (path: string, success: boolean) => void): void
      resetFile(): Promise<void>
      onCommand(callback: (command: 'new' | 'open' | 'save' | 'saveAs' | 'exportHtml' | 'exportPdf') => void): () => void
    }
  }
}
