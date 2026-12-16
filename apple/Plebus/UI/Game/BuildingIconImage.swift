import PlebusKit
import SwiftUI

/// A building picture at a level from the atlas, square at `size` points.
struct BuildingIconImage: View {
    let building: String
    let level: Int
    let size: CGFloat

    var body: some View {
        if let image = ArtStore.shared.buildingIcon(building, level: level, points: size) {
            Image(uiImage: image)
                .resizable()
                .frame(width: size, height: size)
                .accessibilityHidden(true)
        } else {
            // ART-FALLBACK: SF Symbol house until the building atlas is loaded.
            Image(systemName: "house.fill")
                .font(.system(size: size * 0.6))
                .foregroundStyle(Color.plebusMuted)
                .frame(width: size, height: size)
                .accessibilityHidden(true)
        }
    }
}
