"""墨图 Studio：PySide6 桌面窗口与原生文件操作。"""

from __future__ import annotations

import json
import os
import re
import sys
import tempfile
from pathlib import Path

from PySide6.QtCore import QObject, QMarginsF, QSizeF, QStandardPaths, QTimer, QUrl, Signal, Slot
from PySide6.QtGui import QAction, QDesktopServices, QIcon, QKeySequence, QPageLayout, QPageSize
from PySide6.QtWebChannel import QWebChannel
from PySide6.QtWebEngineCore import QWebEnginePage, QWebEngineProfile
from PySide6.QtWebEngineWidgets import QWebEngineView
from PySide6.QtWidgets import QApplication, QFileDialog, QMainWindow, QMessageBox


ROOT = Path(__file__).resolve().parent.parent
INDEX = ROOT / "dist" / "index.html"
MAX_FILE_BYTES = 20 * 1024 * 1024


def response(result=None, error: str | None = None) -> str:
    return json.dumps({"ok": error is None, "result": result, "error": error}, ensure_ascii=False)


def safe_name(value: str) -> str:
    return re.sub(r'[\\/:*?"<>|]', "-", value.strip() or "未命名文档")[:80]


def write_text_atomic(path: Path, content: str) -> None:
    temporary: Path | None = None
    try:
        with tempfile.NamedTemporaryFile("w", encoding="utf-8", dir=path.parent, prefix=f".{path.name}.", suffix=".tmp", delete=False) as file:
            file.write(content)
            temporary = Path(file.name)
        os.replace(temporary, path)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


class StudioBridge(QObject):
    """A deliberately small bridge exposed to the Markdown renderer."""

    pdfFinished = Signal(str, bool)

    def __init__(self, parent: QMainWindow) -> None:
        super().__init__(parent)
        self.window = parent
        self.current_path: Path | None = None
        self.current_project_path: Path | None = None
        self._pdf_pages: dict[str, QWebEnginePage] = {}
        self._pdf_sources: dict[str, Path] = {}

    @Slot(result=str)
    def open(self) -> str:
        path, _ = QFileDialog.getOpenFileName(
            self.window, "打开 Markdown 文档", "", "Markdown 文档 (*.md *.markdown *.txt)"
        )
        if not path:
            return response()
        try:
            file_path = Path(path)
            if file_path.stat().st_size > MAX_FILE_BYTES:
                raise ValueError("文件超过 20 MB，无法打开。")
            content = file_path.read_text(encoding="utf-8-sig")
            self.current_path = file_path
            return response({
                "title": re.sub(r"\.(md|markdown|txt)$", "", file_path.name, flags=re.I),
                "content": content,
                "path": str(file_path),
            })
        except (OSError, UnicodeError, ValueError) as error:
            return response(error=str(error))

    @Slot(str, result=str)
    def save(self, payload: str) -> str:
        try:
            data = json.loads(payload)
            content = data["content"]
            if not isinstance(content, str) or len(content.encode("utf-8")) > MAX_FILE_BYTES:
                raise ValueError("文件内容无效或超过 20 MB。")
            path = None if data.get("saveAs") else self.current_path
            if path is None:
                selected, _ = QFileDialog.getSaveFileName(
                    self.window, "保存 Markdown 文档", f"{safe_name(str(data.get('title', '未命名文档')))}.md", "Markdown 文档 (*.md)"
                )
                if not selected:
                    return response()
                path = Path(selected)
                if not path.suffix:
                    path = path.with_suffix(".md")
            write_text_atomic(path, content)
            self.current_path = path
            return response({"path": str(path), "title": path.stem})
        except (KeyError, OSError, UnicodeError, ValueError, TypeError) as error:
            return response(error=str(error))

    @Slot(str, result=str)
    def exportHtml(self, payload: str) -> str:
        try:
            data = json.loads(payload)
            html = data["html"]
            if not isinstance(html, str) or len(html.encode("utf-8")) > MAX_FILE_BYTES:
                raise ValueError("HTML 内容无效或超过 20 MB。")
            selected, _ = QFileDialog.getSaveFileName(
                self.window, "导出 HTML 网页", f"{safe_name(str(data.get('title', '未命名文档')))}.html", "HTML 网页 (*.html)"
            )
            if not selected:
                return response()
            path = Path(selected)
            if not path.suffix:
                path = path.with_suffix(".html")
            write_text_atomic(path, html)
            return response({"path": str(path)})
        except (KeyError, OSError, UnicodeError, ValueError, TypeError) as error:
            return response(error=str(error))

    @Slot(str, result=str)
    def exportMarkdown(self, payload: str) -> str:
        try:
            data = json.loads(payload)
            content = data["content"]
            if not isinstance(content, str) or len(content.encode("utf-8")) > MAX_FILE_BYTES:
                raise ValueError("Markdown 内容无效或超过 20 MB。")
            selected, _ = QFileDialog.getSaveFileName(
                self.window, "导出演示 Markdown", f"{safe_name(str(data.get('title', '我的演示文稿')))}.md", "Markdown 文档 (*.md)"
            )
            if not selected:
                return response()
            path = Path(selected)
            if not path.suffix:
                path = path.with_suffix(".md")
            write_text_atomic(path, content)
            return response({"path": str(path)})
        except (KeyError, OSError, UnicodeError, ValueError, TypeError) as error:
            return response(error=str(error))

    @Slot(str, result=str)
    def exportPdf(self, payload: str) -> str:
        try:
            data = json.loads(payload)
            html = data["html"]
            if not isinstance(html, str) or len(html.encode("utf-8")) > MAX_FILE_BYTES:
                raise ValueError("PDF 内容无效或超过 20 MB。")
            selected, _ = QFileDialog.getSaveFileName(
                self.window, "导出 PDF", f"{safe_name(str(data.get('title', '未命名文档')))}.pdf", "PDF 文件 (*.pdf)"
            )
            if not selected:
                return response()
            path = Path(selected)
            if not path.suffix:
                path = path.with_suffix(".pdf")
            key = str(path)
            if key in self._pdf_pages:
                raise ValueError("这个 PDF 正在生成，请稍后再试。")
            page = QWebEnginePage(self.window.profile, self.window)
            self._pdf_pages[key] = page
            with tempfile.NamedTemporaryFile("w", encoding="utf-8", suffix=".html", delete=False) as source:
                source.write(html)
                self._pdf_sources[key] = Path(source.name)
            landscape = bool(data.get("landscape"))
            if landscape:
                page_size = QPageSize(QSizeF(13.333, 7.5), QPageSize.Unit.Inch)
            else:
                page_size = QPageSize(QPageSize.PageSizeId.A4)
            layout = QPageLayout(page_size, QPageLayout.Orientation.Landscape if landscape else QPageLayout.Orientation.Portrait, QMarginsF(0, 0, 0, 0))

            def loaded(ok: bool) -> None:
                if ok:
                    page.printToPdf(key, layout)
                else:
                    self._pdf_pages.pop(key, None)
                    self._pdf_sources.pop(key, None).unlink(missing_ok=True)
                    page.deleteLater()
                    self.pdfFinished.emit(key, False)

            def finished(file_path: str, success: bool) -> None:
                self._pdf_pages.pop(key, None)
                self._pdf_sources.pop(key, None).unlink(missing_ok=True)
                page.deleteLater()
                self.pdfFinished.emit(file_path, success)

            page.loadFinished.connect(loaded)
            page.pdfPrintingFinished.connect(finished)
            page.load(QUrl.fromLocalFile(str(self._pdf_sources[key])))
            return response({"path": key})
        except (KeyError, OSError, UnicodeError, ValueError, TypeError) as error:
            return response(error=str(error))

    @Slot(result=str)
    def openProject(self) -> str:
        selected, _ = QFileDialog.getOpenFileName(self.window, "打开画布项目", "", "墨图项目 (*.motu.json *.json)")
        if not selected:
            return response()
        try:
            path = Path(selected)
            if path.stat().st_size > MAX_FILE_BYTES:
                raise ValueError("项目超过 20 MB，无法打开。")
            content = path.read_text(encoding="utf-8-sig")
            data = json.loads(content)
            if not isinstance(data, dict) or not isinstance(data.get("slides"), list) or not data["slides"]:
                raise ValueError("这不是有效的墨图项目。")
            self.current_project_path = path
            return response({"content": content, "path": str(path)})
        except (OSError, UnicodeError, ValueError, TypeError) as error:
            return response(error=str(error))

    @Slot(str, result=str)
    def saveProject(self, payload: str) -> str:
        try:
            data = json.loads(payload)
            content = data["content"]
            if not isinstance(content, str) or len(content.encode("utf-8")) > MAX_FILE_BYTES:
                raise ValueError("项目内容无效或超过 20 MB。")
            project = json.loads(content)
            if not isinstance(project, dict) or not isinstance(project.get("slides"), list) or not project["slides"]:
                raise ValueError("这不是有效的墨图项目。")
            path = None if data.get("saveAs") else self.current_project_path
            if path is None:
                selected, _ = QFileDialog.getSaveFileName(self.window, "保存画布项目", f"{safe_name(str(data.get('title', '我的演示文稿')))}.motu.json", "墨图项目 (*.motu.json)")
                if not selected:
                    return response()
                path = Path(selected)
                if not path.name.endswith(".json"):
                    path = Path(f"{path}.motu.json")
            write_text_atomic(path, content)
            self.current_project_path = path
            return response({"path": str(path)})
        except (KeyError, OSError, UnicodeError, ValueError, TypeError) as error:
            return response(error=str(error))

    @Slot(result=str)
    def resetProject(self) -> str:
        self.current_project_path = None
        return response()

    @Slot(result=str)
    def resetFile(self) -> str:
        self.current_path = None
        return response()


class StudioPage(QWebEnginePage):
    def acceptNavigationRequest(self, url: QUrl, navigation_type, is_main_frame: bool) -> bool:
        if is_main_frame and url.scheme() in ("http", "https"):
            QDesktopServices.openUrl(url)
            return False
        return super().acceptNavigationRequest(url, navigation_type, is_main_frame)


class StudioWindow(QMainWindow):
    def __init__(self) -> None:
        super().__init__()
        self.setWindowTitle("墨图 Studio")
        self.setWindowIcon(QIcon(str(ROOT / "desktop" / "icon.svg")))
        self.resize(1440, 900)
        self.setMinimumSize(800, 600)

        storage = Path(QStandardPaths.writableLocation(QStandardPaths.StandardLocation.AppDataLocation))
        storage.mkdir(parents=True, exist_ok=True)
        self.profile = QWebEngineProfile("MotuStudio", self)
        self.profile.setPersistentStoragePath(str(storage / "web-storage"))
        self.profile.setCachePath(str(storage / "cache"))

        self.view = QWebEngineView(self)
        self.page = StudioPage(self.profile, self.view)
        self.view.setPage(self.page)
        self.setCentralWidget(self.view)
        self.view.titleChanged.connect(lambda title: self.setWindowTitle(title or "墨图 Studio"))

        self.channel = QWebChannel(self.page)
        self.bridge = StudioBridge(self)
        self.channel.registerObject("studioBridge", self.bridge)
        self.page.setWebChannel(self.channel)
        self._create_menu()
        self.view.setUrl(QUrl.fromLocalFile(str(INDEX)))

    def _send_command(self, command: str) -> None:
        self.page.runJavaScript(
            f"window.dispatchEvent(new CustomEvent('studio-command', {{detail: {json.dumps(command)}}}))"
        )

    def _add_action(self, menu, label: str, shortcut: str, command: str) -> None:
        action = QAction(label, self)
        action.setShortcut(QKeySequence(shortcut))
        action.triggered.connect(lambda: self._send_command(command))
        menu.addAction(action)

    def _create_menu(self) -> None:
        file_menu = self.menuBar().addMenu("文件")
        self._add_action(file_menu, "新建", "Ctrl+N", "new")
        self._add_action(file_menu, "打开…", "Ctrl+O", "open")
        file_menu.addSeparator()
        self._add_action(file_menu, "保存", "Ctrl+S", "save")
        self._add_action(file_menu, "另存为…", "Ctrl+Shift+S", "saveAs")
        self._add_action(file_menu, "导出 HTML…", "Ctrl+E", "exportHtml")
        self._add_action(file_menu, "导出 PDF…", "Ctrl+P", "exportPdf")
        file_menu.addSeparator()
        quit_action = QAction("退出", self)
        quit_action.triggered.connect(self.close)
        file_menu.addAction(quit_action)

        edit_menu = self.menuBar().addMenu("编辑")
        for label, shortcut, action_kind in (
            ("撤销", "Ctrl+Z", QWebEnginePage.WebAction.Undo),
            ("重做", "Ctrl+Shift+Z", QWebEnginePage.WebAction.Redo),
            ("剪切", "Ctrl+X", QWebEnginePage.WebAction.Cut),
            ("复制", "Ctrl+C", QWebEnginePage.WebAction.Copy),
            ("粘贴", "Ctrl+V", QWebEnginePage.WebAction.Paste),
            ("全选", "Ctrl+A", QWebEnginePage.WebAction.SelectAll),
        ):
            action = QAction(label, self)
            action.setShortcut(QKeySequence(shortcut))
            action.triggered.connect(lambda checked=False, kind=action_kind: self.page.triggerAction(kind))
            edit_menu.addAction(action)


def main() -> int:
    application = QApplication(sys.argv)
    application.setApplicationName("墨图 Studio")
    application.setOrganizationName("墨图")
    if not INDEX.exists():
        QMessageBox.critical(None, "墨图 Studio", "找不到构建后的界面。请先运行 npm install 和 npm run build。")
        return 1
    window = StudioWindow()
    window.show()
    if "--smoke" in sys.argv:
        attempts = 0

        def check_bridge() -> None:
            nonlocal attempts
            attempts += 1

            def handle(raw) -> None:
                try:
                    value = json.loads(raw) if isinstance(raw, str) and raw else None
                except ValueError:
                    value = None
                if isinstance(value, dict) and value.get("ready") and value.get("heading") == "墨图 Studio" and value.get("uiReady"):
                    print(json.dumps(value, ensure_ascii=False), flush=True)
                    application.exit(0)
                elif attempts >= 40:
                    print(json.dumps({"error": "桌面界面或 Python 桥接未就绪", "last": value, "url": window.view.url().toString()}, ensure_ascii=False), flush=True)
                    application.exit(2)

            window.page.runJavaScript(
                "JSON.stringify({ready: !!window.studio, heading: document.querySelector('.brand-copy strong')?.textContent || null, uiReady: !!document.querySelector('.save-button, .canvas-studio')})",
                handle,
            )

        timer = QTimer(window)
        timer.timeout.connect(check_bridge)
        timer.start(250)
    exit_code = application.exec()
    window.page.setWebChannel(None)
    window.page.deleteLater()
    window.view.deleteLater()
    application.processEvents()
    return exit_code


if __name__ == "__main__":
    raise SystemExit(main())
