// Renders the PNG icons from the SVG sources.
//
// Usage: swift scripts/render-icons.swift
// Run from the repository root.
import AppKit

func render(_ svg: String, size: Int, to path: String) {
	guard let image = NSImage(contentsOfFile: svg) else {
		fatalError("Cannot load \(svg)")
	}

	let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: size, pixelsHigh: size, bitsPerSample: 8,
		samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
	NSGraphicsContext.saveGraphicsState()
	NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
	NSGraphicsContext.current?.imageInterpolation = .high
	image.draw(in: NSRect(x: 0, y: 0, width: size, height: size))
	NSGraphicsContext.restoreGraphicsState()

	try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: path))
}

let icon = "assets/icon.svg"

// extension icons, shown in Safari's settings
for size in [48, 96, 128, 256, 512] {
	render(icon, size: size, to: "extension/images/icon-\(size).png")
}

// macOS app icon
let appIcons = "xcode/Postfix Admin Alias/Postfix Admin Alias/Assets.xcassets/AppIcon.appiconset"

for size in [16, 32, 128, 256, 512] {
	render(icon, size: size, to: "\(appIcons)/mac-icon-\(size)@1x.png")
	render(icon, size: size * 2, to: "\(appIcons)/mac-icon-\(size)@2x.png")
}

// shown in the app window
render(icon, size: 256, to: "xcode/Postfix Admin Alias/Postfix Admin Alias/Resources/Icon.png")
