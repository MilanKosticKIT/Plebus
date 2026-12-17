import PlebusKit
import SpriteKit
import UIKit

/// The browser's painted art (`Plebus.app/assets/*.webp`) cut into cells, cached. Cells come from
/// the core (`ArtCatalog`, `ArtCell`): no atlas layout is duplicated here.
@MainActor
final class ArtStore {
    static let shared = ArtStore()

    var catalog: ArtCatalog?
    private var atlases: [String: UIImage] = [:]
    private var textures: [String: SKTexture] = [:]
    private var cells: [ArtCell: UIImage] = [:]
    private var cellTextures: [ArtCell: SKTexture] = [:]
    private var icons: [String: UIImage] = [:]

    /// Memory warning (#102): drops the decoded images; they are made again on demand. The
    /// textures stay: nodes on screen hold them anyway, and dropping them would only duplicate.
    func dropCaches() {
        atlases.removeAll()
        cells.removeAll()
        icons.removeAll()
    }

    /// One atlas file, e.g. `medieval-buildings.webp`; nil when missing.
    func atlas(_ file: String) -> UIImage? {
        if let image = atlases[file] { return image }
        guard let url = Bundle.main.url(forResource: file, withExtension: nil, subdirectory: "assets"),
              let image = UIImage(contentsOfFile: url.path) else { return nil }
        atlases[file] = image
        return image
    }

    /// Cell size in pixels of an atlas (192 unless the catalog says otherwise).
    func cellSize(_ file: String) -> Int {
        catalog?.atlases[file]?.cell ?? catalog?.cell ?? 192
    }

    /// One cell as an image, `inset` pixels trimmed on every side.
    func image(_ cell: ArtCell, inset: Int = 0) -> UIImage? {
        if inset == 0, let image = cells[cell] { return image }
        guard let atlas = atlas(cell.file), let cg = atlas.cgImage else { return nil }
        let size = cellSize(cell.file)
        let rect = CGRect(x: cell.col * size + inset, y: cell.row * size + inset, width: size - 2 * inset, height: size - 2 * inset)
        guard let cropped = cg.cropping(to: rect) else { return nil }
        let image = UIImage(cgImage: cropped)
        if inset == 0 { cells[cell] = image }
        return image
    }

    /// One cell as a SpriteKit texture, cut from the atlas texture so sprites batch.
    func texture(_ cell: ArtCell) -> SKTexture? {
        if let t = cellTextures[cell] { return t }
        guard let atlasTexture = atlasTexture(cell.file), let atlasImage = atlas(cell.file) else { return nil }
        let size = CGFloat(cellSize(cell.file))
        let w = atlasImage.size.width * atlasImage.scale
        let h = atlasImage.size.height * atlasImage.scale
        // SpriteKit's texture rects are unit coordinates with the origin at the bottom left.
        let rect = CGRect(x: CGFloat(cell.col) * size / w, y: 1 - CGFloat(cell.row + 1) * size / h, width: size / w, height: size / h)
        let t = SKTexture(rect: rect, in: atlasTexture)
        cellTextures[cell] = t
        return t
    }

    func atlasTexture(_ file: String) -> SKTexture? {
        if let t = textures[file] { return t }
        guard let image = atlas(file) else { return nil }
        let t = SKTexture(image: image)
        textures[file] = t
        return t
    }

    /// The building's picture at a level (atlas.ts buildingCell).
    func buildingCell(_ type: String, level: Int) -> ArtCell? {
        guard let art = catalog?.buildings[type] else { return nil }
        return ArtCell(file: art.file, col: max(0, min(art.stages - 1, level - 1)), row: art.row)
    }

    func building(_ type: String, level: Int) -> UIImage? {
        buildingCell(type, level: level).flatMap { image($0) }
    }

    /// A good's icon at `points` size: painted goods cut from their atlas (inset like
    /// atlasSvg), vector goods from the asset catalog (`good-wood` …).
    func good(_ resource: String, points: CGFloat) -> UIImage? {
        let key = "\(resource)@\(points)"
        if let icon = icons[key] { return icon }
        var source: UIImage?
        switch catalog?.goods[resource] {
        case .atlas(let cell, let inset): source = image(cell, inset: inset)
        case .svg: source = UIImage(named: "good-\(resource)")
        case nil: source = UIImage(named: "good-\(resource)")
        }
        guard let source else { return nil }
        let icon = Self.scaled(source, to: points)
        icons[key] = icon
        return icon
    }

    func people(points: CGFloat) -> UIImage? {
        let key = "people@\(points)"
        if let icon = icons[key] { return icon }
        guard let source = UIImage(named: "good-people") else { return nil }
        let icon = Self.scaled(source, to: points)
        icons[key] = icon
        return icon
    }

    func buildingIcon(_ type: String, level: Int, points: CGFloat) -> UIImage? {
        let key = "b:\(type):\(level)@\(points)"
        if let icon = icons[key] { return icon }
        guard let source = building(type, level: level) else { return nil }
        let icon = Self.scaled(source, to: points)
        icons[key] = icon
        return icon
    }

    static func scaled(_ image: UIImage, to points: CGFloat) -> UIImage {
        let size = CGSize(width: points, height: points)
        return UIGraphicsImageRenderer(size: size).image { _ in
            image.draw(in: CGRect(origin: .zero, size: size))
        }.withRenderingMode(.alwaysOriginal)
    }
}
