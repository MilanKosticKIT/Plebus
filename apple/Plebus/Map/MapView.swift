import SpriteKit
import SwiftUI
import UIKit

/// The game map: fills its frame, shows `MapScene`, forwards taps and long presses to the model.
/// The scene observes `model.scene`, `model.terrain`, `model.camera` and `model.localZoom` itself.
struct MapView: View {
    let model: AppModel
    /// The core's accessibility label of the map.
    let label: String

    var body: some View {
        MapSpriteView(model: model, label: label)
            .ignoresSafeArea()
    }
}

/// The SKView around the scene. A UIKit view (not SwiftUI's SpriteView) so the gesture
/// recognisers and the accessibility value for the UI tests sit on the view itself.
private struct MapSpriteView: UIViewRepresentable {
    let model: AppModel
    let label: String

    func makeUIView(context: Context) -> SKView {
        let view = SKView()
        view.preferredFramesPerSecond = 120
        view.ignoresSiblingOrder = true
        view.shouldCullNonVisibleNodes = true
        view.isMultipleTouchEnabled = true
        view.backgroundColor = UIColor(css: "#0b1220")
        // UI tests (task 16): the map is one element "map" whose value is
        // "zoom 0.750 cx 64.0 cy 40.0" (zoom, camera centre in cells), and it takes taps.
        view.isAccessibilityElement = true
        view.accessibilityIdentifier = "map"
        view.accessibilityLabel = label
        view.accessibilityTraits = .allowsDirectInteraction
        view.presentScene(MapScene(model: model))
        return view
    }

    func updateUIView(_ uiView: SKView, context: Context) {
        uiView.accessibilityLabel = label
    }
}
