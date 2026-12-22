import AppKit
import Darwin

final class AppDelegate: NSObject, NSApplicationDelegate {
    private var child: Process?
    private var stopping = false

    private var logsDirectory: URL {
        FileManager.default.homeDirectoryForCurrentUser
            .appendingPathComponent("Library/Logs/HALOHUB Studio", isDirectory: true)
    }
    private var stdioFile: URL { logsDirectory.appendingPathComponent("launcher.log.stdio") }
    private var errorLogFile: URL { logsDirectory.appendingPathComponent("launcher.log") }

    func applicationDidFinishLaunching(_ notification: Notification) {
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
                guard !self.stopping else { return }
                if status != 0 && status != 42 {
                    let detail = self.logTail()
                    self.alert(
                        "HALOHUB Studio 服务异常退出 (exit \(status))",
                        "日志：\(self.errorLogFile.path)\n\n\(detail)"
                    )
                }
                // The service stops on its own when the last page closes.
                NSApp.terminate(nil)
            }
        }
        do {
            try process.run()
            child = process
        } catch {
            alert("HALOHUB Studio 无法启动", "无法运行启动脚本：\(error.localizedDescription)")
            NSApp.terminate(nil)
        }
    }

    // Clicking the Dock icon or the app again while it is running brings the existing UI tab
    // to the front; a new tab is only opened when no tab for this service is found.
    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        guard let child, child.isRunning else { return false }
        let running = Set(NSWorkspace.shared.runningApplications.compactMap { $0.bundleIdentifier })
        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            guard let self, let url = self.waitForServiceURL() else { return }
            if self.focusExistingTab(originPrefix: self.originPrefix(of: url), running: running) { return }
            DispatchQueue.main.async { NSWorkspace.shared.open(url) }
        }
        return false
    }

    func applicationWillTerminate(_ notification: Notification) {
        stopping = true
        if let child, child.isRunning {
            child.terminate()
            let deadline = Date().addingTimeInterval(2)
            while child.isRunning && Date() < deadline {
                RunLoop.current.run(mode: .default, before: Date().addingTimeInterval(0.05))
            }
            if child.isRunning { kill(child.processIdentifier, SIGKILL) }
        }
        try? FileManager.default.removeItem(at: stdioFile)
    }

    private func serviceURL() -> URL? {
        guard let text = try? String(contentsOf: stdioFile, encoding: .utf8) else { return nil }
        guard let range = text.range(
            of: #"http://127\.0\.0\.1:[0-9]+/#token=[0-9a-f]{48}"#,
            options: .regularExpression
        ) else { return nil }
        return URL(string: String(text[range]))
    }

    private func waitForServiceURL() -> URL? {
        for attempt in 0..<20 {
            if let url = serviceURL() { return url }
            if attempt < 19 { usleep(100_000) }
        }
        return nil
    }

    private func originPrefix(of url: URL) -> String {
        guard let scheme = url.scheme, let host = url.host, let port = url.port else {
            return url.absoluteString
        }
        return "\(scheme)://\(host):\(port)/"
    }

    // Browsers with an AppleScript tab model that can select an existing tab.
    private static let scriptableBrowsers: [(bundleId: String, chromium: Bool)] = [
        ("com.google.Chrome", true),
        ("com.google.Chrome.canary", true),
        ("com.microsoft.edgemac", true),
        ("com.brave.Browser", true),
        ("com.vivaldi.Vivaldi", true),
        ("com.apple.Safari", false),
        ("com.apple.SafariTechnologyPreview", false)
    ]

    private func focusExistingTab(originPrefix prefix: String, running: Set<String>) -> Bool {
        for browser in Self.scriptableBrowsers where running.contains(browser.bundleId) {
            let source = browser.chromium
                ? chromiumScript(bundleId: browser.bundleId, prefix: prefix)
                : safariScript(bundleId: browser.bundleId, prefix: prefix)
            if runOsascript(source) == "true" { return true }
        }
        return false
    }

    private func chromiumScript(bundleId: String, prefix: String) -> String {
        """
        tell application id "\(bundleId)"
        repeat with w in windows
        set tabIndex to 0
        repeat with t in tabs of w
        set tabIndex to tabIndex + 1
        set tabURL to URL of t
        if tabURL is not missing value then
        if tabURL starts with "\(prefix)" then
        set active tab index of w to tabIndex
        set index of w to 1
        activate
        return true
        end if
        end if
        end repeat
        end repeat
        end tell
        return false
        """
    }

    private func safariScript(bundleId: String, prefix: String) -> String {
        """
        tell application id "\(bundleId)"
        repeat with w in windows
        repeat with t in tabs of w
        set tabURL to URL of t
        if tabURL is not missing value then
        if tabURL starts with "\(prefix)" then
        set current tab of w to t
        set index of w to 1
        activate
        return true
        end if
        end if
        end repeat
        end repeat
        end tell
        return false
        """
    }

    private func runOsascript(_ source: String) -> String? {
        let process = Process()
        process.executableURL = URL(fileURLWithPath: "/usr/bin/osascript")
        process.arguments = ["-e", source]
        let output = Pipe()
        process.standardOutput = output
        process.standardError = FileHandle.nullDevice
        do { try process.run() } catch { return nil }
        let data = output.fileHandleForReading.readDataToEndOfFile()
        process.waitUntilExit()
        guard process.terminationStatus == 0 else { return nil }
        return String(data: data, encoding: .utf8)?.trimmingCharacters(in: .whitespacesAndNewlines)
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
    static func main() {
        let app = NSApplication.shared
        let delegate = AppDelegate()
        app.delegate = delegate
        app.setActivationPolicy(.regular)
        app.run()
    }
}
