// The desktop widgets: a see-through window for each one, and a small record in the menu bar.
//
// The app (app/server.js) keeps the list of widgets and draws them; this program puts its pages on
// the desktop and tells it what was moved, changed or removed. It quits when the app does.
import AppKit
import WebKit

// MARK: Pure parts

/// Server-sent events, put together from pieces of any size.
struct Events {
    private var buffer = Data(), name = "", data: [String] = []

    mutating func take(_ more: Data) -> [(name: String, data: String)] {
        var events: [(String, String)] = [], from = buffer.startIndex
        buffer.append(more)
        while let end = buffer[from...].firstIndex(of: 10) {
            var line = String(decoding: buffer[from..<end], as: UTF8.self)
            if line.unicodeScalars.last == "\r" { line.unicodeScalars.removeLast() }
            from = end + 1
            if line.isEmpty {
                if !data.isEmpty { events.append((name, data.joined(separator: "\n"))) }
                (name, data) = ("", [])
            } else if let colon = line.firstIndex(of: ":"), colon != line.startIndex {
                let value = line[line.index(after: colon)...], text = String(value.first == " " ? value.dropFirst() : value)
                if line[..<colon] == "event" { name = text } else if line[..<colon] == "data" { data.append(text) }
            }
        }
        buffer = Data(buffer[from...])
        return events
    }
}

/// A look is an address query, such as theme=dynamic&mode=dark.
struct Look {
    var query: String

    private var parts: [URLQueryItem] { URLComponents(string: "?" + query)?.queryItems ?? [] }

    subscript(name: String) -> String? { parts.first { $0.name == name }?.value }

    /// The same look with one option changed, added, or taken out with nil.
    func with(_ name: String, _ value: String?) -> String {
        var all = parts, address = URLComponents()
        let at = all.firstIndex { $0.name == name } ?? all.count
        all.removeAll { $0.name == name }
        if let value { all.insert(URLQueryItem(name: name, value: value), at: min(at, all.count)) }
        address.queryItems = all
        return address.percentEncodedQuery ?? ""
    }
}

/// Moves a window back that cannot be reached, or with `whole` one that is not fully on a screen.
func reachable(_ frame: CGRect, on screens: [CGRect], whole: Bool = false) -> CGRect {
    /// How much of the window a screen shows, or how far away it is as a negative number.
    func share(_ screen: CGRect) -> CGFloat {
        let part = screen.intersection(frame)
        return part.isEmpty ? -hypot(screen.midX - frame.midX, screen.midY - frame.midY) : part.width * part.height
    }
    guard let screen = screens.max(by: { share($0) < share($1) }) else { return frame }
    let x = whole ? frame.width : min(40, frame.width), y = whole ? frame.height : min(40, frame.height)
    // The top left corner matters most when a widget is larger than the screen.
    return CGRect(x: max(min(frame.minX, screen.maxX - x), screen.minX + x - frame.width),
                  y: min(max(frame.minY, screen.minY + y - frame.height), screen.maxY - y), width: frame.width, height: frame.height)
}

/// The first free place from the top right corner, going down and then to the left.
func freePlace(for size: CGSize, in area: CGRect, beside taken: [CGRect]) -> CGRect {
    let room = area.insetBy(dx: 20, dy: 20), gap: CGFloat = 16
    var rights = taken.map { $0.minX - gap }, tops = taken.map { $0.minY - gap }
    rights.append(room.maxX)
    tops.append(room.maxY)
    for right in rights.sorted(by: >) {
        for top in tops.sorted(by: >) {
            let place = CGRect(x: right - size.width, y: top - size.height, width: size.width, height: size.height)
            if room.contains(place) && !taken.contains(where: { $0.insetBy(dx: 1 - gap, dy: 1 - gap).intersects(place) }) { return place }
        }
    }
    let step = CGFloat(taken.count % 10) * 28
    return CGRect(x: room.maxX - size.width - step, y: room.maxY - size.height - step, width: size.width, height: size.height)
}

// MARK: The app

/// The connection to the app. Everything arrives on the main queue.
final class Server: NSObject, URLSessionDataDelegate {
    static let patience = 20.0
    let home: URL
    var event: (String, Data) -> Void = { _, _ in }, connected: () -> Void = {}, gone: () -> Void = {}
    private var session: URLSession!, events = Events(), tries = 0, lost: Double? = ProcessInfo.processInfo.systemUptime

    init(port: Int) {
        home = URL(string: "http://127.0.0.1:\(port)/")!
        super.init()
        session = URLSession(configuration: .ephemeral, delegate: self, delegateQueue: .main)
    }

    func at(_ path: String) -> URL { URL(string: path, relativeTo: home)!.absoluteURL }

    func listen() {
        events = Events()
        session.dataTask(with: URLRequest(url: at("api/listen"), timeoutInterval: 7 * 86_400)).resume()
    }

    func get(_ path: String, _ done: @escaping (Data) -> Void) {
        session.dataTask(with: at(path)) { data, response, _ in
            if let data, (response as? HTTPURLResponse)?.statusCode == 200 { done(data) }
        }.resume()
    }

    func post(_ path: String, _ body: [String: Any], failed: @escaping () -> Void = {}) {
        var request = URLRequest(url: at(path), timeoutInterval: 5)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try? JSONSerialization.data(withJSONObject: body)
        session.dataTask(with: request) { _, response, error in
            let code = (response as? HTTPURLResponse)?.statusCode ?? 0
            if (200..<300).contains(code) { return }
            NSLog("Spindle: %@: %@", path, error?.localizedDescription ?? "answered \(code)")
            failed()
        }.resume()
    }

    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive response: URLResponse, completionHandler: @escaping (URLSession.ResponseDisposition) -> Void) {
        guard (response as? HTTPURLResponse)?.statusCode == 200 else { return completionHandler(.cancel) }
        (tries, lost) = (0, nil)
        completionHandler(.allow)
        connected()
    }

    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
        for (name, data) in events.take(data) { event(name, Data(data.utf8)) }
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        let now = ProcessInfo.processInfo.systemUptime // does not count sleep
        lost = lost ?? now
        if now - lost! > Self.patience { return gone() }
        tries += 1
        DispatchQueue.main.asyncAfter(deadline: .now() + min(0.25 * pow(2, Double(tries)), 4)) { [self] in listen() }
    }
}

// MARK: A widget

/// One widget on the desktop. Its page says how big it is, and fills whatever width it gets.
final class Widget: NSPanel, WKNavigationDelegate, WKScriptMessageHandler {
    let web: WKWebView
    private let id: Any, server: Server
    private(set) var look = Look(query: ""), scale: CGFloat = 1, front = false
    private var corner: CGPoint? // top left, counted from the top left of the main screen
    private var natural: CGSize?
    private var press: NSEvent?, grip: CGPoint?, change: DispatchWorkItem?

    var menuWanted: (Widget) -> NSMenu = { _ in NSMenu() }, opened: () -> Void = {}, taken: () -> [CGRect] = { [] }

    init(id: Any, server: Server) {
        (self.id, self.server) = (id, server)
        let settings = WKWebViewConfiguration(), size = CGRect(x: 0, y: 0, width: 600, height: 400)
        // Pages that share a store also share six connections, and each page keeps one open.
        settings.websiteDataStore = .nonPersistent()
        web = WKWebView(frame: size, configuration: settings)
        super.init(contentRect: size, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
        isOpaque = false
        backgroundColor = .clear
        hasShadow = false
        isReleasedWhenClosed = false
        hidesOnDeactivate = false
        animationBehavior = .none
        collectionBehavior = [.canJoinAllSpaces, .stationary, .ignoresCycle, .fullScreenNone]
        settings.userContentController.add(self, name: "size")
        web.setValue(false, forKey: "drawsBackground")
        web.underPageBackgroundColor = .clear
        web.navigationDelegate = self
        web.unregisterDraggedTypes()
        contentView = web
        // Out of sight until the page has said its size.
        alphaValue = 0
        ignoresMouseEvents = true
    }

    override var canBecomeKey: Bool { false }
    /// AppKit would keep windows below the menu bar; that is up to `reachable`.
    override func constrainFrameRect(_ frame: NSRect, to screen: NSScreen?) -> NSRect { frame }

    /// Takes what the app says about this widget.
    func update(_ item: [String: Any]) {
        if let query = item["look"] as? String, query != look.query || web.url == nil {
            look.query = query
            title = "Spindle \(look["theme"] ?? "")"
            load()
        }
        front = item["front"] as? Bool ?? false
        level = front ? .floating : NSWindow.Level(Int(CGWindowLevelForKey(.desktopIconWindow)) + 1)
        guard grip == nil, change == nil else { return } // it is being moved or resized right now
        let scale = min(max(item["scale"] as? CGFloat ?? 1, 0.875), 3), resized = scale != self.scale && natural != nil
        self.scale = scale
        if let x = item["x"] as? CGFloat, let y = item["y"] as? CGFloat { corner = CGPoint(x: x, y: y) }
        arrange(whole: resized)
    }

    func load() {
        var address = URLComponents(url: server.at("widget/"), resolvingAgainstBaseURL: false)!
        address.percentEncodedQuery = URLComponents(string: "?" + look.query)?.percentEncodedQuery
        web.load(URLRequest(url: address.url!, cachePolicy: .reloadIgnoringLocalCacheData))
        orderFrontRegardless()
    }

    /// Puts the window where it belongs. With `whole`, a widget that grew is brought back onto the screen.
    func arrange(whole: Bool = false) {
        guard let natural, let main = NSScreen.screens.first else { return }
        let size = CGSize(width: (natural.width * scale).rounded(.up), height: (natural.height * scale).rounded(.up))
        if let corner {
            let wanted = CGRect(x: corner.x, y: main.frame.maxY - corner.y - size.height, width: size.width, height: size.height)
            setFrame(reachable(wanted, on: NSScreen.screens.map(\.visibleFrame), whole: whole), display: true)
            if whole && frame != wanted { settle() }
        } else {
            setFrame(freePlace(for: size, in: main.visibleFrame, beside: taken()), display: true)
            settle()
        }
        guard ignoresMouseEvents else { return }
        ignoresMouseEvents = false
        NSAnimationContext.runAnimationGroup { $0.duration = 0.3; animator().alphaValue = 1 }
    }

    /// Remembers where the window is now.
    private func settle() {
        let place = CGPoint(x: frame.minX.rounded(), y: ((NSScreen.screens.first?.frame.maxY ?? 0) - frame.maxY).rounded())
        corner = place
        send(["x": Int(place.x), "y": Int(place.y)])
    }

    func send(_ changes: [String: Any]) { server.post("api/desk", changes.merging(["id": id]) { new, _ in new }) }

    func remove() {
        web.stopLoading()
        web.configuration.userContentController.removeAllScriptMessageHandlers()
        ignoresMouseEvents = true
        NSAnimationContext.runAnimationGroup({ $0.duration = 0.2; animator().alphaValue = 0 }, completionHandler: { [self] in
            contentView = nil
            close()
        })
    }

    // MARK: Mouse

    override func sendEvent(_ event: NSEvent) {
        switch event.type {
        case .leftMouseDown where event.modifierFlags.contains(.control), .rightMouseDown:
            let menu = menuWanted(self)
            menu.allowsContextMenuPlugIns = false
            NSMenu.popUpContextMenu(menu, with: event, for: web)
        case .leftMouseDown:
            press = event
        case .leftMouseDragged:
            guard let press else { return }
            let mouse = event.cgEvent?.unflippedLocation ?? NSEvent.mouseLocation
            if grip == nil {
                let start = convertPoint(toScreen: press.locationInWindow)
                guard hypot(mouse.x - start.x, mouse.y - start.y) >= 4 else { return }
                grip = press.locationInWindow
            }
            setFrameOrigin(CGPoint(x: mouse.x - grip!.x, y: mouse.y - grip!.y))
        case .leftMouseUp:
            defer { (press, grip) = (nil, nil) }
            if grip != nil {
                setFrame(reachable(frame, on: NSScreen.screens.map(\.visibleFrame)), display: true)
                settle()
            } else if press?.clickCount == 2 {
                opened()
            }
        case .rightMouseUp, .rightMouseDragged: break
        case .magnify:
            resize(by: 1 + event.magnification)
        case .scrollWheel:
            // Only with a key held, or scrolling past would change widgets by accident.
            guard !event.modifierFlags.isDisjoint(with: [.option, .command]) else { return }
            resize(by: 1 + event.scrollingDeltaY / (event.hasPreciseScrollingDeltas ? 300 : 20))
        default: super.sendEvent(event)
        }
    }

    private func resize(by factor: CGFloat) {
        guard natural != nil, factor > 0 else { return }
        scale = min(max(scale * factor, 0.875), 3) // smaller, and Spotify's logo would be under the 21 points its rules ask for
        arrange()
        change?.cancel()
        change = DispatchWorkItem { [self] in
            change = nil
            send(["scale": (scale * 100).rounded() / 100])
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.4, execute: change!)
    }

    // MARK: Page

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, let body = message.body as? [String: Any], let w = body["w"] as? CGFloat, let h = body["h"] as? CGFloat,
              (8...6000).contains(w), (8...6000).contains(h), natural != CGSize(width: w, height: h) else { return }
        let grew = natural != nil
        natural = CGSize(width: w, height: h)
        if grip == nil { arrange(whole: grew) }
    }

    /// Only the app's own pages.
    func webView(_ view: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let url = action.request.url, home = server.home
        decisionHandler(url?.scheme == home.scheme && url?.host == home.host && url?.port == home.port ? .allow : .cancel)
    }

    func webView(_ view: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        guard (error as NSError).code != NSURLErrorCancelled else { return }
        DispatchQueue.main.asyncAfter(deadline: .now() + 2) { [weak self] in if self?.contentView != nil { self?.load() } }
    }

    func webViewWebContentProcessDidTerminate(_ view: WKWebView) { load() }
}

// MARK: Menus

final class Item: NSMenuItem {
    private let act: (() -> Void)?

    /// Without something to do, it is a line of grey text.
    init(_ title: String, on: Bool = false, _ act: (() -> Void)? = nil) {
        self.act = act
        super.init(title: title, action: act == nil ? nil : #selector(run), keyEquivalent: "")
        target = self
        state = on ? .on : .off
    }

    convenience init(_ title: String, _ items: [NSMenuItem]) {
        self.init(title)
        submenu = NSMenu()
        submenu!.items = items
    }

    required init(coder: NSCoder) { fatalError() }
    @objc private func run() { act?() }
}

// MARK: The program

final class Desk: NSObject, NSApplicationDelegate, NSMenuDelegate {
    struct Theme: Decodable { let id, name: String; let group: String? }
    struct Now: Decodable { let state: String; let title, artist: String? }

    let server: Server, ears: Ears
    private(set) var widgets: [String: Widget] = [:], icon: NSStatusItem?
    private var themes: [Theme] = [], now = Now(state: "off", title: nil, artist: nil), linked = false

    private var moving: Bool {
        get { UserDefaults.standard.bool(forKey: "moveWithTheMusic") }
        set { UserDefaults.standard.set(newValue, forKey: "moveWithTheMusic") }
    }

    init(port: Int) {
        server = Server(port: port)
        ears = Ears(server.at("api/sound"))
    }

    func applicationDidFinishLaunching(_ note: Notification) {
        icon = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        icon!.button?.image = Self.record
        icon!.button?.toolTip = "Spindle"
        icon!.menu = NSMenu()
        icon!.menu!.delegate = self

        server.event = { [unowned self] name, data in heard(name, data) }
        server.gone = { NSApp.terminate(nil) }
        server.connected = { [unowned self] in
            if linked { widgets.values.forEach { $0.load() } } // the app was restarted
            linked = true
            server.get("api/themes") { [self] in themes = (try? JSONDecoder().decode([Theme].self, from: $0)) ?? themes }
        }
        server.listen()
        NotificationCenter.default.addObserver(forName: NSApplication.didChangeScreenParametersNotification, object: nil, queue: .main) { [unowned self] _ in
            widgets.values.forEach { $0.arrange() }
        }
        #if CHECK
        check(self)
        #endif
    }

    private func heard(_ event: String, _ data: Data) {
        switch event {
        case "desk":
            if let list = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] { show(list) }
        case "now":
            guard let now = try? JSONDecoder().decode(Now.self, from: data) else { return }
            self.now = now
            listen()
        case "bye": NSApp.terminate(nil)
        default: break
        }
    }

    private func show(_ list: [[String: Any]]) {
        let items = list.compactMap { item in item["id"].map { (id: $0, key: "\($0)", item) } }, keys = Set(items.map(\.key))
        for (key, widget) in widgets where !keys.contains(key) {
            widget.remove()
            widgets[key] = nil
        }
        for (id, key, item) in items {
            if widgets[key] == nil {
                let widget = Widget(id: id, server: server)
                widget.menuWanted = { [unowned self] in menu(for: $0) }
                widget.opened = { [unowned self] in openGallery() }
                widget.taken = { [unowned self, unowned widget] in widgets.values.filter { $0 !== widget && !$0.ignoresMouseEvents }.map(\.frame) }
                widgets[key] = widget
            }
            widgets[key]!.update(item)
        }
    }

    private func listen() { ears.listen(moving && Ears.possible, playing: now.state == "playing") }

    private func openGallery() { NSWorkspace.shared.open(server.home) }

    /// Stops the whole app, which then says "bye". If nobody answers, only this is left to quit.
    private func quit() {
        server.post("api/quit", [:]) { NSApp.terminate(nil) }
        DispatchQueue.main.asyncAfter(deadline: .now() + 2) { NSApp.terminate(nil) }
    }

    // MARK: Menus

    func menu(for widget: Widget) -> NSMenu {
        let menu = NSMenu(), look = widget.look, mode = look["mode"] ?? "dark", bare = look["background_color"] == "none"
        func set(_ name: String, _ value: String?) -> () -> Void { { widget.send(["look": look.with(name, value)]) } }
        let sizes: [(String, CGFloat)] = [("Small", 0.875), ("Regular", 1), ("Large", 1.4), ("Huge", 2)]
        menu.items = [
            Item("Theme", themeItems(current: look["theme"]) { set("theme", $0)() }),
            Item("Size", sizes.map { name, scale in Item(name, on: abs(widget.scale - scale) < 0.01) { widget.send(["scale": scale]) } }),
            .separator(),
            Item("Dark", on: mode == "dark", set("mode", "dark")),
            Item("Light", on: mode == "light", set("mode", "light")),
            Item("No background", on: bare, set("background_color", bare ? nil : "none")),
            .separator(),
            Item("Keep on top", on: widget.front) { widget.send(["front": !widget.front]) },
            Item("Remove") { widget.send(["gone": true]) },
        ]
        return menu
    }

    private func themeItems(current: String? = nil, _ choose: @escaping (String) -> Void) -> [NSMenuItem] {
        var groups: [String] = []
        for theme in themes where !groups.contains(theme.group ?? "Other") { groups.append(theme.group ?? "Other") }
        if groups.isEmpty { return [Item("Not loaded yet")] }
        return groups.map { group in
            let members = themes.filter { ($0.group ?? "Other") == group }
            let item = Item(group, members.map { theme in Item(theme.name, on: theme.id == current) { choose(theme.id) } })
            item.state = members.contains { $0.id == current } ? .on : .off
            return item
        }
    }

    /// The menu of the record in the menu bar, made anew each time it opens.
    func menuNeedsUpdate(_ menu: NSMenu) {
        func short(_ text: String) -> String { text.count > 44 ? text.prefix(43) + "…" : text }
        let title = now.title ?? "", known = now.state != "off" && !title.isEmpty
        var items: [NSMenuItem] = [Item(known ? short(title) : "Nothing is playing")]
        if known, let artist = now.artist, !artist.isEmpty { items.append(Item(short(artist))) }
        let more: [NSMenuItem] = [
            .separator(),
            Item("Add a widget", themeItems { [self] in server.post("api/desk", ["look": "theme=\($0)"]) }),
            Item("Open Spindle") { [self] in openGallery() },
            .separator(),
        ]
        items += more
        items += moveItems
        items += [.separator(), Item("Quit Spindle") { [self] in quit() }]
        menu.items = items
    }

    private var moveItems: [NSMenuItem] {
        guard Ears.possible else { return [Item("Move with the music (needs macOS 14.2)")] }
        let move = Item("Move with the music", on: moving) { [self] in
            moving.toggle()
            listen()
        }
        let advice = Item("") { NSWorkspace.shared.open(URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_AudioCapture")!) }
        advice.isHidden = true
        guard moving else { return [move] }
        listen() // it may have been allowed since
        ears.trouble { trouble in
            switch trouble {
            case .refused: advice.title = "Spindle may not hear the music. Open System Settings…"
            case .silent: advice.title = "No sound arrives. Check System Settings…"
            case .failed(let code): advice.title = "macOS did not share the sound (\(code)). Open System Settings…"
            case nil: return
            }
            advice.isHidden = false
        }
        return [move, advice]
    }

    /// A small record: a disc with a shine on two sides, and a label with a hole.
    private static let record: NSImage = {
        let image = NSImage(size: NSSize(width: 18, height: 18), flipped: false) { box in
            let middle = CGPoint(x: box.midX, y: box.midY)
            func disc(_ radius: CGFloat) { NSBezierPath(ovalIn: CGRect(x: middle.x - radius, y: middle.y - radius, width: radius * 2, height: radius * 2)).fill() }
            NSColor.black.set()
            disc(7.75)
            NSGraphicsContext.current?.compositingOperation = .destinationOut
            disc(3)
            for from in [25.0, 205] {
                let shine = NSBezierPath()
                shine.appendArc(withCenter: middle, radius: 5.4, startAngle: from, endAngle: from + 50)
                shine.lineWidth = 1.1
                shine.lineCapStyle = .round
                shine.stroke()
            }
            NSGraphicsContext.current?.compositingOperation = .sourceOver
            disc(1.4)
            return true
        }
        image.isTemplate = true
        return image
    }()
}

@main
enum Spindle {
    static func main() {
        let words = CommandLine.arguments
        if words.contains("--self-test") { exit(selfTest() ? 0 : 1) }
        let port = words.firstIndex(of: "--port").flatMap { $0 + 1 < words.count ? Int(words[$0 + 1]) : nil } ?? 7833
        standAlone()
        guard onlyOne(port) else { return }
        let app = NSApplication.shared, desk = Desk(port: port)
        app.setActivationPolicy(.accessory)
        app.delegate = desk
        withExtendedLifetime(desk) { app.run() }
    }

    /// macOS asks for permissions in the name of the program that started this one, such as node or
    /// a terminal. Start over, in the same process, as a program that answers for itself.
    private static func standAlone() {
        typealias Responsible = @convention(c) (pid_t) -> pid_t
        typealias Disclaim = @convention(c) (UnsafeMutablePointer<posix_spawnattr_t?>, Int32) -> Int32
        let anywhere = UnsafeMutableRawPointer(bitPattern: -2) // RTLD_DEFAULT
        guard getenv("SPINDLE_ALONE") == nil, let path = Bundle.main.executablePath,
              let responsible = dlsym(anywhere, "responsibility_get_pid_responsible_for_pid"), let disclaim = dlsym(anywhere, "responsibility_spawnattrs_setdisclaim"),
              unsafeBitCast(responsible, to: Responsible.self)(getpid()) != getpid() else { return }
        setenv("SPINDLE_ALONE", "1", 1)
        var how: posix_spawnattr_t?
        posix_spawnattr_init(&how)
        posix_spawnattr_setflags(&how, Int16(POSIX_SPAWN_SETEXEC))
        _ = unsafeBitCast(disclaim, to: Disclaim.self)(&how, 1)
        posix_spawn(nil, path, nil, &how, CommandLine.unsafeArgv, environ) // only returns if it failed
    }

    /// A second one waits a moment, in case the first is just quitting.
    private static func onlyOne(_ port: Int) -> Bool {
        let file = open(NSTemporaryDirectory() + "spindle-\(port).lock", O_CREAT | O_RDWR | O_CLOEXEC, 0o600)
        guard file >= 0 else { return true }
        for _ in 0..<30 {
            if flock(file, LOCK_EX | LOCK_NB) == 0 { return true }
            usleep(100_000)
        }
        return false
    }

    /// Spindle --self-test
    private static func selfTest() -> Bool {
        var good = true
        func expect(_ what: String, _ right: Bool) {
            print(right ? "ok  " : "FAIL", what)
            good = good && right
        }
        let bands = Bands()
        func tone(_ hertz: Double, _ size: Double = 0.1, rate: Double = 48_000) -> [Double] {
            bands.levels((0..<Bands.size).map { Float(size * sin(2 * .pi * hertz * Double($0) / rate)) }, rate: rate)
        }
        func loudest(_ levels: [Double]) -> Int { levels.indices.max { levels[$0] < levels[$1] }! }
        expect("1 kHz lands in band 8, \(Int(Bands.edges[8])) to \(Int(Bands.edges[9])) Hz", loudest(tone(1000)) == 8)
        expect("and at 44.1 kHz too", loudest(tone(1000, rate: 44_100)) == 8)
        expect("the middle of each band lands in it", (0..<Bands.count).allSatisfy { loudest(tone((Bands.edges[$0] * Bands.edges[$0 + 1]).squareRoot())) == $0 })
        expect("full loudness is 1", tone(1000, 1)[8] == 1)
        expect("−40 dB is a half", abs(tone(1000, 0.01)[8] - 0.5) < 0.01)
        expect("−80 dB is 0", tone(1000, 0.0001)[8] == 0)
        expect("silence is 0", tone(1000, 0).allSatisfy { $0 == 0 })
        expect("a tone stays out of far bands", tone(1000)[2] == 0 && tone(1000)[14] == 0)
        expect("bands above a low sample rate are 0", tone(1000, rate: 16_000)[15] == 0)

        var events = Events(), got: [(name: String, data: String)] = []
        for byte in Data(": hi\n\nevent: now\r\ndata: {\"title\":\"Café ☕️\"}\r\n\r\nevent:bye\ndata: a\ndata: b\n\ndata: half".utf8) { got += events.take(Data([byte])) }
        expect("events survive being cut anywhere", got.map(\.name) == ["now", "bye"] && got.map(\.data) == ["{\"title\":\"Café ☕️\"}", "a\nb"])

        let look = Look(query: "theme=vinyl&mode=dark&background_color=%23abc")
        expect("a theme changes and the rest stays", Look(query: look.with("theme", "neon"))["background_color"] == "#abc" && look.with("theme", "neon").hasPrefix("theme=neon&mode=dark&"))
        expect("an option is added and removed", look.with("border_color", "fff").hasSuffix("&border_color=fff") && Look(query: look.with("mode", nil))["mode"] == nil)
        expect("an empty look can be changed", Look(query: "").with("theme", "card") == "theme=card")

        let screen = CGRect(x: 0, y: 0, width: 1000, height: 800), second = screen.offsetBy(dx: 1000, dy: 0)
        let near = CGRect(x: 100, y: 100, width: 200, height: 100), lost = near.offsetBy(dx: 1500, dy: 0)
        expect("a window in sight stays", reachable(near, on: [screen]) == near && reachable(lost, on: [screen, second]) == lost)
        expect("a window on a missing screen comes back", reachable(lost, on: [screen]).minX == 960)
        expect("a window that grew is whole again", screen.contains(reachable(near.offsetBy(dx: 850, dy: -150), on: [screen], whole: true)))
        expect("one larger than the screen shows its top left", reachable(CGRect(x: 50, y: 50, width: 2000, height: 1000), on: [screen], whole: true).origin == CGPoint(x: 0, y: -200))
        var taken: [CGRect] = []
        for _ in 0..<12 { taken.append(freePlace(for: near.size, in: screen, beside: taken)) }
        expect("new widgets do not overlap", taken.allSatisfy { a in screen.contains(a) && taken.filter { $0.intersects(a) }.count == 1 })
        expect("the first is at the top right", taken[0].maxX == 980 && taken[0].maxY == 780)
        return good
    }
}
