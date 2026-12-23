// 이 맥에 설치된 앱 아이콘, SF Symbols, 배경화면을 PNG와 JPEG로 저장합니다. apple-local.sh가 부릅니다.
import AppKit

let out = URL(fileURLWithPath: CommandLine.arguments[1])
func write(_ image: NSImage, _ size: NSSize, _ path: String, _ type: NSBitmapImageRep.FileType = .png) {
    let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: Int(size.width), pixelsHigh: Int(size.height), bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    NSGraphicsContext.saveGraphicsState(); NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
    image.draw(in: NSRect(origin: .zero, size: size)); NSGraphicsContext.restoreGraphicsState()
    try! rep.representation(using: type, properties: [.compressionFactor: 0.85])!.write(to: out.appendingPathComponent(path))
}
let apps = ["Finder": "/System/Library/CoreServices/Finder.app", "Safari": "/Applications/Safari.app", "Terminal": "/System/Applications/Utilities/Terminal.app", "Arduino IDE": "/Applications/Arduino IDE.app"]
let system = ["Apps", "Messages", "Mail", "Maps", "Photos", "FaceTime", "Phone", "Calendar", "Contacts", "Reminders", "Notes", "TV", "Music", "App Store", "iPhone Mirroring", "System Settings"]
var dock: [String] = []
for name in ["Finder", "Safari"] + system + ["Arduino IDE", "Terminal"] {
    let path = apps[name] ?? "/System/Applications/\(name).app"
    guard FileManager.default.fileExists(atPath: path) else { print("없음", path); continue }
    write(NSWorkspace.shared.icon(forFile: path), NSSize(width: 256, height: 256), "icons/\(name).png"); dock.append(name)
}
if let trash = NSImage(named: NSImage.trashEmptyName) { write(trash, NSSize(width: 256, height: 256), "icons/Trash.png"); dock.append("Trash") }

for (name, symbol) in ["apple": "apple.logo", "wifi": "wifi", "search": "magnifyingglass", "control": "switch.2"] {
    let config = NSImage.SymbolConfiguration(pointSize: 60, weight: .semibold).applying(.init(paletteColors: [.white]))
    if let image = NSImage(systemSymbolName: symbol, accessibilityDescription: nil)?.withSymbolConfiguration(config) { write(image, image.size, "symbols/\(name).png") }
}
let pictures = "/System/Library/Desktop Pictures"
let names = (try? FileManager.default.contentsOfDirectory(atPath: pictures)) ?? []
let choice = names.filter { $0.hasSuffix(".heic") }.sorted { a, b in (a.contains("Tahoe") ? 0 : 1, a) < (b.contains("Tahoe") ? 0 : 1, b) }.first
let current = NSScreen.main.flatMap { NSWorkspace.shared.desktopImageURL(for: $0) }.flatMap { NSImage(contentsOf: $0) } // 지금 쓰는 배경화면이 먼저입니다
if let image = current ?? choice.flatMap({ NSImage(contentsOfFile: "\(pictures)/\($0)") }) {
    let r = max(3200 / image.size.width, 1800 / image.size.height), w = image.size.width * r, h = image.size.height * r
    let fit = NSImage(size: NSSize(width: 3200, height: 1800)); fit.lockFocus(); image.draw(in: NSRect(x: (3200 - w) / 2, y: (1800 - h) / 2, width: w, height: h)); fit.unlockFocus()
    write(fit, NSSize(width: 3200, height: 1800), "wallpaper.jpg", .jpeg); print("배경화면", current != nil ? "지금 쓰는 배경화면" : choice ?? "")
}
try! JSONEncoder().encode(["dock": dock]).write(to: out.appendingPathComponent("manifest.json"))
