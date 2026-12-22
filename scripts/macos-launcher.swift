import AppKit
import Darwin
import WebKit

private final class WeakScriptMessageHandler: NSObject, WKScriptMessageHandler {
    weak var target: WKScriptMessageHandler?

    init(target: WKScriptMessageHandler) {
        self.target = target
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        target?.userContentController(userContentController, didReceive: message)
    }
}

final class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate,
    WKDownloadDelegate, WKScriptMessageHandler {
    private var child: Process?
    private var stopping = false
    private var serviceExited = false
    private var startTimer: Timer?
    private var startDeadline = Date()
    private var window: NSWindow?
    private var webView: WKWebView?
    private var placeholderLabel: NSTextField?
    private var serviceURL: URL?
    private var pageLoaded = false
    private var downloadDestinations: [ObjectIdentifier: URL] = [:]

    private var logsDirectory: URL {
        FileManager.default.homeDirectoryForCurrentUser
            .appendingPathComponent("Library/Logs/HALOHUB Studio", isDirectory: true)
    }
    private var stdioFile: URL { logsDirectory.appendingPathComponent("launcher.log.stdio") }
    private var errorLogFile: URL { logsDirectory.appendingPathComponent("launcher.log") }
    private var uiLogFile: URL { logsDirectory.appendingPathComponent("launcher-ui.log") }

    func applicationDidFinishLaunching(_ notification: Notification) {
        buildMainMenu()
        createWindow()
        try? FileManager.default.createDirectory(at: logsDirectory, withIntermediateDirectories: true)
        try? Data().write(to: uiLogFile)

        guard let script = Bundle.main.url(forResource: "launcher", withExtension: "sh") else {
            alert("HALOHUB Studio 无法启动", "程序文件不完整：缺少 launcher.sh")
            NSApp.terminate(nil)
            return
        }
        let process = Process()
        process.executableURL = URL(fileURLWithPath: "/bin/zsh")
        process.arguments = [script.path] + Array(CommandLine.arguments.dropFirst())
        process.terminationHandler = { [weak self] proc in
            // launcher.sh execs node, so this pid is the service itself.
            let status = proc.terminationStatus
            DispatchQueue.main.async {
                guard let self else { return }
                self.child = nil
                self.serviceExited = true
                self.startTimer?.invalidate()
                self.startTimer = nil
                guard !self.stopping else { return }
                if status != 0 && status != 42 {
                    let detail = self.logTail()
                    self.alert(
                        "HALOHUB Studio 服务异常退出 (exit \(status))",
                        "日志：\(self.errorLogFile.path)\n\n\(detail)"
                    )
                }
                NSApp.terminate(nil)
            }
        }
        do {
            try process.run()
            child = process
        } catch {
            alert("HALOHUB Studio 无法启动", "无法运行启动脚本：\(error.localizedDescription)")
            NSApp.terminate(nil)
            return
        }

        startDeadline = Date().addingTimeInterval(30)
        startTimer = Timer.scheduledTimer(withTimeInterval: 0.1, repeats: true) { [weak self] _ in
            self?.pollServiceURL()
        }
        pollServiceURL()
    }

    // MARK: - Window & WebView

    private func createWindow() {
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .default()
        let controller = WKUserContentController()
        controller.addUserScript(WKUserScript(
            source: Self.clipboardBridgeScript,
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        ))
        controller.add(WeakScriptMessageHandler(target: self), name: "halohubClipboard")
        configuration.userContentController = controller

        let webView = WKWebView(frame: .zero, configuration: configuration)
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = false
        webView.isHidden = true

        let contentRect = NSRect(x: 0, y: 0, width: 1360, height: 880)
        let window = NSWindow(
            contentRect: contentRect,
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered,
            defer: false
        )
        window.title = "HALOHUB Studio"
        window.minSize = NSSize(width: 960, height: 640)
        window.isReleasedWhenClosed = false
        window.tabbingMode = .disallowed
        window.backgroundColor = NSColor(calibratedRed: 0.055, green: 0.063, blue: 0.078, alpha: 1)
        window.delegate = self

        let container = NSView(frame: NSRect(origin: .zero, size: contentRect.size))
        container.autoresizingMask = [.width, .height]
        container.wantsLayer = true
        container.layer?.backgroundColor = NSColor(calibratedRed: 0.055, green: 0.063, blue: 0.078, alpha: 1).cgColor

        let label = NSTextField(labelWithString: "正在启动 HALOHUB Studio…")
        label.font = NSFont.systemFont(ofSize: 14, weight: .medium)
        label.textColor = NSColor(calibratedWhite: 0.75, alpha: 1)
        label.alignment = .center
        label.sizeToFit()
        label.frame.origin = NSPoint(
            x: round((contentRect.width - label.frame.width) / 2),
            y: round((contentRect.height - label.frame.height) / 2)
        )
        label.autoresizingMask = [.minXMargin, .maxXMargin, .minYMargin, .maxYMargin]
        container.addSubview(label)

        webView.frame = container.bounds
        webView.autoresizingMask = [.width, .height]
        container.addSubview(webView)

        window.contentView = container
        window.center()
        window.setFrameAutosaveName("HALOHUB Studio Main Window")
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)

        self.window = window
        self.webView = webView
        self.placeholderLabel = label
    }

    private func pollServiceURL() {
        guard !stopping, !serviceExited else {
            startTimer?.invalidate()
            startTimer = nil
            return
        }
        if let url = readServiceURL() {
            startTimer?.invalidate()
            startTimer = nil
            loadService(url)
            return
        }
        if Date() >= startDeadline {
            startTimer?.invalidate()
            startTimer = nil
            alert(
                "HALOHUB Studio 无法启动",
                "未能在预期时间内获取本地服务地址。\n日志：\(errorLogFile.path)\n\n\(logTail())"
            )
            NSApp.terminate(nil)
        }
    }

    private func loadService(_ url: URL) {
        guard !pageLoaded else { return }
        pageLoaded = true
        serviceURL = url
        webView?.load(URLRequest(url: url))
        appendUILog("loading service on 127.0.0.1:\(url.port ?? 0)")
    }

    private func readServiceURL() -> URL? {
        guard let text = try? String(contentsOf: stdioFile, encoding: .utf8) else { return nil }
        guard let range = text.range(
            of: #"http://127\.0\.0\.1:[0-9]+/#token=[0-9a-f]{48}"#,
            options: .regularExpression
        ) else { return nil }
        return URL(string: String(text[range]))
    }

    private func isServiceURL(_ url: URL) -> Bool {
        guard let service = serviceURL,
              url.scheme == "http",
              url.host == "127.0.0.1",
              let port = url.port, port == service.port
        else { return false }
        return true
    }

    // MARK: - Reopen / lifecycle

    // Clicking the Dock icon or opening the app again only brings the single existing window
    // to the front; no second window or browser tab is ever created.
    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        guard let window else { return false }
        if window.isMiniaturized { window.deminiaturize(nil) }
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        return true
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        true
    }

    func applicationWillTerminate(_ notification: Notification) {
        stopping = true
        startTimer?.invalidate()
        startTimer = nil
        webView?.stopLoading()
        if let child, child.isRunning {
            child.terminate()
            let deadline = Date().addingTimeInterval(2)
            while child.isRunning && Date() < deadline {
                RunLoop.current.run(mode: .default, before: Date().addingTimeInterval(0.05))
            }
            if child.isRunning { kill(child.processIdentifier, SIGKILL) }
        }
        try? FileManager.default.removeItem(at: stdioFile)
        appendUILog("terminated")
    }

    // MARK: - WKNavigationDelegate

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = navigationAction.request.url else {
            decisionHandler(.cancel)
            return
        }
        if navigationAction.shouldPerformDownload {
            decisionHandler(.download)
            return
        }
        let scheme = url.scheme?.lowercased() ?? ""
        if scheme == "blob" {
            decisionHandler(.cancel)
            return
        }
        if isServiceURL(url) {
            decisionHandler(.allow)
            return
        }
        if scheme == "http" || scheme == "https" {
            NSWorkspace.shared.open(url)
        }
        decisionHandler(.cancel)
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationResponse: WKNavigationResponse,
                 decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        if !navigationResponse.canShowMIMEType {
            decisionHandler(.download)
            return
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        if !pageLoaded { return }
        if webView.isHidden {
            webView.isHidden = false
            placeholderLabel?.isHidden = true
            appendUILog("page loaded")
        }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        handleNavigationFailure(error)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        handleNavigationFailure(error)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        guard !stopping, let url = serviceURL else { return }
        appendUILog("web content process terminated; reloading")
        webView.load(URLRequest(url: url))
    }

    private func handleNavigationFailure(_ error: Error) {
        let code = (error as NSError).code
        if code == NSURLErrorCancelled || stopping || serviceExited { return }
        appendUILog("navigation failed (\(code)): \(error.localizedDescription)")
        placeholderLabel?.stringValue = "正在连接本地服务…"
        placeholderLabel?.isHidden = false
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) { [weak self] in
            guard let self, !self.stopping, !self.serviceExited, let url = self.serviceURL else { return }
            self.webView?.load(URLRequest(url: url))
        }
    }

    // MARK: - Downloads

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
        download.delegate = self
    }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String,
                  completionHandler: @escaping (URL?) -> Void) {
        let destination = uniqueDownloadURL(for: suggestedFilename)
        downloadDestinations[ObjectIdentifier(download)] = destination
        completionHandler(destination)
    }

    func downloadDidFinish(_ download: WKDownload) {
        guard let url = downloadDestinations.removeValue(forKey: ObjectIdentifier(download)) else { return }
        appendUILog("download saved: \(url.path)")
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        downloadDestinations.removeValue(forKey: ObjectIdentifier(download))
        appendUILog("download failed: \(error.localizedDescription)")
        let panel = NSAlert()
        panel.alertStyle = .warning
        panel.messageText = "下载失败"
        panel.informativeText = error.localizedDescription
        if let window, window.isVisible {
            panel.beginSheetModal(for: window, completionHandler: nil)
        } else {
            panel.runModal()
        }
    }

    private func uniqueDownloadURL(for suggestedFilename: String) -> URL {
        let fileManager = FileManager.default
        let downloads = fileManager.urls(for: .downloadsDirectory, in: .userDomainMask).first
            ?? fileManager.homeDirectoryForCurrentUser.appendingPathComponent("Downloads", isDirectory: true)
        try? fileManager.createDirectory(at: downloads, withIntermediateDirectories: true)
        var name = suggestedFilename.trimmingCharacters(in: .whitespacesAndNewlines)
        name = name.replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: ":", with: "_")
        if name.isEmpty || name == "." || name == ".." { name = "download" }
        let ext = (name as NSString).pathExtension
        let base = ext.isEmpty ? name : (name as NSString).deletingPathExtension
        var candidate = downloads.appendingPathComponent(name)
        var index = 1
        while fileManager.fileExists(atPath: candidate.path) {
            let next = ext.isEmpty ? "\(base) (\(index))" : "\(base) (\(index)).\(ext)"
            candidate = downloads.appendingPathComponent(next)
            index += 1
        }
        return candidate
    }

    // MARK: - WKUIDelegate

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let panel = NSAlert()
        panel.messageText = "HALOHUB Studio"
        panel.informativeText = message
        panel.addButton(withTitle: "好")
        present(panel) { _ in completionHandler() }
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let panel = NSAlert()
        panel.messageText = "HALOHUB Studio"
        panel.informativeText = message
        panel.addButton(withTitle: "确定")
        panel.addButton(withTitle: "取消")
        present(panel) { response in completionHandler(response == .alertFirstButtonReturn) }
    }

    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String,
                 defaultText: String?, initiatedByFrame frame: WKFrameInfo,
                 completionHandler: @escaping (String?) -> Void) {
        let panel = NSAlert()
        panel.messageText = "HALOHUB Studio"
        panel.informativeText = prompt
        let field = NSTextField(frame: NSRect(x: 0, y: 0, width: 320, height: 24))
        field.stringValue = defaultText ?? ""
        panel.accessoryView = field
        panel.addButton(withTitle: "确定")
        panel.addButton(withTitle: "取消")
        present(panel) { response in
            completionHandler(response == .alertFirstButtonReturn ? field.stringValue : nil)
        }
    }

    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.canChooseFiles = true
        panel.canChooseDirectories = parameters.allowsDirectories
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        if let window, window.isVisible {
            panel.beginSheetModal(for: window) { response in
                completionHandler(response == .OK ? panel.urls : nil)
            }
        } else {
            let response = panel.runModal()
            completionHandler(response == .OK ? panel.urls : nil)
        }
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = navigationAction.request.url {
            if isServiceURL(url) {
                webView.load(navigationAction.request)
            } else if let scheme = url.scheme?.lowercased(), scheme == "http" || scheme == "https" {
                NSWorkspace.shared.open(url)
            }
        }
        return nil
    }

    private func present(_ panel: NSAlert, completion: @escaping (NSApplication.ModalResponse) -> Void) {
        if let window, window.isVisible {
            panel.beginSheetModal(for: window, completionHandler: completion)
        } else {
            completion(panel.runModal())
        }
    }

    // MARK: - Clipboard bridge

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == "halohubClipboard",
              let body = message.body as? [String: Any],
              let id = (body["id"] as? NSNumber)?.intValue,
              let op = body["op"] as? String
        else { return }
        switch op {
        case "write":
            let pasteboard = NSPasteboard.general
            pasteboard.clearContents()
            pasteboard.setString(body["text"] as? String ?? "", forType: .string)
            replyClipboard(id: id, ok: true, value: "")
        case "read":
            replyClipboard(id: id, ok: true, value: NSPasteboard.general.string(forType: .string) ?? "")
        default:
            replyClipboard(id: id, ok: false, value: "unsupported clipboard operation")
        }
    }

    private func replyClipboard(id: Int, ok: Bool, value: String) {
        let script = "window.__halohubClipboardResult && window.__halohubClipboardResult(\(id), \(ok ? "true" : "false"), \(Self.jsStringLiteral(value)))"
        webView?.evaluateJavaScript(script, completionHandler: nil)
    }

    private static func jsStringLiteral(_ value: String) -> String {
        if let data = try? JSONSerialization.data(withJSONObject: [value], options: []),
           let array = String(data: data, encoding: .utf8), array.count >= 2 {
            return String(array.dropFirst().dropLast())
        }
        return "\"\""
    }

    private static let clipboardBridgeScript = """
    (function () {
      if (!window.webkit || !window.webkit.messageHandlers || !window.webkit.messageHandlers.halohubClipboard) return;
      var handler = window.webkit.messageHandlers.halohubClipboard;
      var seq = 0;
      var pending = {};
      window.__halohubClipboardResult = function (id, ok, value) {
        var entry = pending[id];
        if (!entry) return;
        delete pending[id];
        if (ok) entry.resolve(value); else entry.reject(new Error(value || 'clipboard unavailable'));
      };
      function request(op, text) {
        return new Promise(function (resolve, reject) {
          var id = ++seq;
          pending[id] = { resolve: resolve, reject: reject };
          try { handler.postMessage({ id: id, op: op, text: text == null ? '' : String(text) }); }
          catch (e) { delete pending[id]; reject(e); }
        });
      }
      var clipboard = {
        readText: function () { return request('read', ''); },
        writeText: function (text) { return request('write', text); }
      };
      try {
        Object.defineProperty(navigator, 'clipboard', { value: clipboard, configurable: true });
      } catch (e) {
        try {
          Object.defineProperty(Navigator.prototype, 'clipboard', {
            get: function () { return clipboard; },
            configurable: true
          });
        } catch (e2) {}
      }
    })();
    """

    // MARK: - Menu

    private func buildMainMenu() {
        let mainMenu = NSMenu()

        let appItem = NSMenuItem()
        let appMenu = NSMenu(title: "HALOHUB Studio")
        appItem.submenu = appMenu
        mainMenu.addItem(appItem)
        appMenu.addItem(withTitle: "关于 HALOHUB Studio", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        appMenu.addItem(.separator())
        let hideItem = appMenu.addItem(withTitle: "隐藏 HALOHUB Studio", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        hideItem.keyEquivalentModifierMask = [.command]
        let hideOthers = appMenu.addItem(withTitle: "隐藏其他", action: #selector(NSApplication.hideOtherApplications(_:)), keyEquivalent: "h")
        hideOthers.keyEquivalentModifierMask = [.command, .option]
        appMenu.addItem(withTitle: "全部显示", action: #selector(NSApplication.unhideAllApplications(_:)), keyEquivalent: "")
        appMenu.addItem(.separator())
        let quitItem = appMenu.addItem(withTitle: "退出 HALOHUB Studio", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        quitItem.keyEquivalentModifierMask = [.command]

        let editItem = NSMenuItem()
        let editMenu = NSMenu(title: "编辑")
        editItem.submenu = editMenu
        mainMenu.addItem(editItem)
        editMenu.addItem(withTitle: "撤销", action: Selector(("undo:")), keyEquivalent: "z")
        let redoItem = editMenu.addItem(withTitle: "重做", action: Selector(("redo:")), keyEquivalent: "z")
        redoItem.keyEquivalentModifierMask = [.command, .shift]
        editMenu.addItem(.separator())
        editMenu.addItem(withTitle: "剪切", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        editMenu.addItem(withTitle: "拷贝", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        editMenu.addItem(withTitle: "粘贴", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        editMenu.addItem(withTitle: "全选", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")

        let viewItem = NSMenuItem()
        let viewMenu = NSMenu(title: "显示")
        viewItem.submenu = viewMenu
        mainMenu.addItem(viewItem)
        let reloadItem = viewMenu.addItem(withTitle: "重新载入", action: #selector(reloadPage(_:)), keyEquivalent: "r")
        reloadItem.target = self
        let zoomInItem = viewMenu.addItem(withTitle: "放大", action: #selector(zoomIn(_:)), keyEquivalent: "+")
        zoomInItem.target = self
        let zoomOutItem = viewMenu.addItem(withTitle: "缩小", action: #selector(zoomOut(_:)), keyEquivalent: "-")
        zoomOutItem.target = self
        let zoomResetItem = viewMenu.addItem(withTitle: "实际大小", action: #selector(resetZoom(_:)), keyEquivalent: "0")
        zoomResetItem.target = self
        viewMenu.addItem(.separator())
        let fullScreenItem = viewMenu.addItem(withTitle: "进入全屏幕", action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f")
        fullScreenItem.keyEquivalentModifierMask = [.command, .control]

        let windowItem = NSMenuItem()
        let windowMenu = NSMenu(title: "窗口")
        windowItem.submenu = windowMenu
        mainMenu.addItem(windowItem)
        windowMenu.addItem(withTitle: "最小化", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        windowMenu.addItem(withTitle: "缩放", action: #selector(NSWindow.performZoom(_:)), keyEquivalent: "")
        windowMenu.addItem(.separator())
        windowMenu.addItem(withTitle: "关闭窗口", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        NSApp.windowsMenu = windowMenu

        NSApp.mainMenu = mainMenu
    }

    @objc private func reloadPage(_ sender: Any?) {
        guard let url = serviceURL else { return }
        webView?.load(URLRequest(url: url))
    }

    @objc private func zoomIn(_ sender: Any?) {
        setPageZoom((webView?.pageZoom ?? 1) + 0.1)
    }

    @objc private func zoomOut(_ sender: Any?) {
        setPageZoom((webView?.pageZoom ?? 1) - 0.1)
    }

    @objc private func resetZoom(_ sender: Any?) {
        webView?.pageZoom = 1
    }

    private func setPageZoom(_ value: CGFloat) {
        let clamped = min(2.0, max(0.5, value))
        webView?.pageZoom = (clamped * 10).rounded() / 10
    }

    // MARK: - Logging & alerts

    private func appendUILog(_ line: String) {
        let stamp = ISO8601DateFormatter().string(from: Date())
        guard let data = "[launcher] \(stamp) \(line)\n".data(using: .utf8) else { return }
        guard let handle = try? FileHandle(forWritingTo: uiLogFile) else { return }
        handle.seekToEndOfFile()
        handle.write(data)
        try? handle.close()
    }

    private func logTail() -> String {
        guard let text = try? String(contentsOf: errorLogFile, encoding: .utf8) else { return "" }
        return String(text.suffix(500))
    }

    private func alert(_ title: String, _ message: String) {
        let alert = NSAlert()
        alert.alertStyle = .critical
        alert.messageText = title
        alert.informativeText = message
        alert.runModal()
    }
}

@main
enum Launcher {
    @MainActor
    static func main() {
        let app = NSApplication.shared
        let delegate = AppDelegate()
        app.delegate = delegate
        app.setActivationPolicy(.regular)
        app.run()
    }
}
