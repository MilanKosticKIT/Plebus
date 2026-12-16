import CoreGraphics
import PlebusKit
import SwiftUI

/// The new-game map preview (preview.ts): one pixel per cell in the core's terrain colours,
/// scaled up without smoothing. On the phone the map fills the 8:5 frame (`toScale = false`).
/// The image is made once per `preview.key`.
struct MapPreviewImage: View {
    let preview: MapPreview
    let colors: [String: String]
    /// Accessibility label from the core.
    let label: String
    @State private var image: CGImage?
    @State private var imageKey = ""

    var body: some View {
        ZStack {
            Color.plebusBg
            if let image {
                Image(decorative: image, scale: 1)
                    .resizable()
                    .interpolation(.none)
            }
        }
        .aspectRatio(8.0 / 5.0, contentMode: .fit)
        .onAppear { update() }
        .onChange(of: preview.key) { update() }
        .accessibilityElement()
        .accessibilityLabel(Text(verbatim: label))
        .accessibilityIdentifier("newgame.preview")
    }

    private func update() {
        guard imageKey != preview.key || image == nil else { return }
        imageKey = preview.key
        image = MapPreviewImage.render(preview, colors: colors)
    }

    /// RGBA bytes, one pixel per tile character, unknown codes black.
    static func render(_ preview: MapPreview, colors: [String: String]) -> CGImage? {
        let width = preview.width
        let height = preview.height
        guard width > 0, height > 0 else { return nil }
        var palette: [UInt8: (UInt8, UInt8, UInt8)] = [:]
        for (code, css) in colors {
            guard let byte = code.utf8.first else { continue }
            palette[byte] = rgb(css)
        }
        var bytes = [UInt8](repeating: 0, count: width * height * 4)
        var index = 0
        for byte in preview.tiles.utf8 {
            if index >= width * height { break }
            let color = palette[byte] ?? (0, 0, 0)
            bytes[index * 4] = color.0
            bytes[index * 4 + 1] = color.1
            bytes[index * 4 + 2] = color.2
            bytes[index * 4 + 3] = 255
            index += 1
        }
        guard let provider = CGDataProvider(data: Data(bytes) as CFData) else { return nil }
        return CGImage(
            width: width,
            height: height,
            bitsPerComponent: 8,
            bitsPerPixel: 32,
            bytesPerRow: width * 4,
            space: CGColorSpaceCreateDeviceRGB(),
            bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.noneSkipLast.rawValue),
            provider: provider,
            decode: nil,
            shouldInterpolate: false,
            intent: .defaultIntent)
    }

    /// "#rrggbb" → bytes.
    private static func rgb(_ css: String) -> (UInt8, UInt8, UInt8) {
        var text = css
        if text.hasPrefix("#") { text.removeFirst() }
        let value = UInt32(text, radix: 16) ?? 0
        return (UInt8((value >> 16) & 0xff), UInt8((value >> 8) & 0xff), UInt8(value & 0xff))
    }
}
