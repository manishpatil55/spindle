// Compiled in by CHECK=1 build.sh <folder>. Presses, drags and resizes the first widget from the
// inside, without touching the real mouse, and prints what came of it. Run it against server.mjs.
import AppKit
import WebKit

func check(_ desk: Desk) {
    let words = ProcessInfo.processInfo.environment["SPINDLE_CHECK"]?.split(separator: " ").map(String.init) ?? []
    if let at = words.firstIndex(of: "tone") { desk.ears.pretend(Double(words[at + 1])!) }
    guard words.contains("mouse") else { return }
    Task { @MainActor in
        func pause(_ seconds: Double) async { try? await Task.sleep(nanoseconds: UInt64(seconds * 1e9)) }
        await pause(3)
        guard let one = desk.widgets.values.first else { return print("no widget") }
        // Widgets keep out of full screen spaces. "over" lets this one in, to be seen from there.
        if words.contains("over") {
            one.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
            one.level = .floating
            one.orderFrontRegardless()
            await pause(1)
        }
        @MainActor func ask(_ script: String) async -> Any { ((try? await one.web.evaluateJavaScript(script)) ?? nil) ?? "nothing" }
        @MainActor func mouse(_ type: NSEvent.EventType, _ x: CGFloat, _ y: CGFloat, clicks: Int = 1) {
            one.sendEvent(NSEvent.mouseEvent(with: type, location: CGPoint(x: x, y: y), modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: one.windowNumber, context: nil, eventNumber: 0, clickCount: clicks, pressure: 1)!)
        }
        print("active:", NSApp.isActive, "visible:", one.occlusionState.contains(.visible), "see-through:", !one.isOpaque, "level:", one.level.rawValue, "frame:", one.frame, "page:", await ask("document.visibilityState"))
        var opened = 0
        one.opened = { opened += 1 }
        mouse(.leftMouseDown, 110, 150)
        mouse(.leftMouseUp, 110, 150)
        mouse(.leftMouseDown, 110, 150, clicks: 2)
        mouse(.leftMouseUp, 110, 150, clicks: 2)
        print("opened by a click and a double-click:", opened)

        let start = one.frame
        mouse(.leftMouseDown, 110, 150)
        mouse(.leftMouseDragged, 108, 150)
        print("moved by a 2 point drag:", one.frame != start)
        for _ in 0..<10 { mouse(.leftMouseDragged, 98, 144) }
        mouse(.leftMouseUp, 110, 150)
        await pause(0.5)
        print("moved by a drag:", one.frame.minX - start.minX, one.frame.minY - start.minY)

        let wheel = CGEvent(scrollWheelEvent2Source: nil, units: .line, wheelCount: 1, wheel1: 4, wheel2: 0, wheel3: 0)!
        one.sendEvent(NSEvent(cgEvent: wheel)!)
        print("width after scrolling:", one.frame.width, terminator: " ")
        wheel.flags = .maskAlternate
        one.sendEvent(NSEvent(cgEvent: wheel)!)
        await pause(0.8)
        print("and with option held:", one.frame.width, "scale:", one.scale)

        print("page process:", one.web.value(forKey: "_webProcessIdentifier") ?? "unknown")
        fflush(stdout)
        let frames = await ask("frames") as? Int ?? 0
        await pause(2)
        print("frames in two seconds:", (await ask("frames") as? Int ?? 0) - frames)

        @MainActor func list(_ menu: NSMenu, _ indent: String = "  ") {
            for item in menu.items where !item.isHidden {
                print(indent + (item.isSeparatorItem ? "---" : (item.state == .on ? "✓ " : "") + item.title + (item.action == nil && item.submenu == nil ? " (grey)" : "")))
                if let inner = item.submenu { list(inner, indent + "    ") }
            }
        }
        print("widget menu:")
        list(desk.menu(for: one))
        print("menu bar:")
        desk.menuNeedsUpdate(desk.icon!.menu!)
        list(desk.icon!.menu!)
        if let folder = ProcessInfo.processInfo.environment["SPINDLE_PICTURES"] {
            func save(_ picture: NSBitmapImageRep?, _ name: String) { try? picture?.representation(using: .png, properties: [:])?.write(to: URL(fileURLWithPath: folder + "/" + name)) }
            let icon = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: 180, pixelsHigh: 180, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
            NSGraphicsContext.saveGraphicsState()
            NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: icon)
            desk.icon!.button!.image!.draw(in: NSRect(x: 0, y: 0, width: 180, height: 180))
            NSGraphicsContext.restoreGraphicsState()
            save(icon, "icon.png")
            if let data = (try? await one.web.takeSnapshot(configuration: nil))?.tiffRepresentation, let picture = NSBitmapImageRep(data: data) {
                print("corner alpha:", picture.colorAt(x: 0, y: 0)?.alphaComponent ?? -1, "pixels:", picture.pixelsWide, picture.pixelsHigh)
                save(picture, "widget.png")
            }
        }
        fflush(stdout)
    }
}
