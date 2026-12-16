import PlebusKit
import SwiftUI

/// A native segmented picker for a core `SegmentGroup`: choosing a segment sends that option's
/// action to the core; the selection shown is always the core's.
struct CoreSegmentedPicker: View {
    let model: AppModel
    let group: SegmentGroup
    /// Accessibility identifier prefix, e.g. "newgame" → "newgame.size".
    let idPrefix: String

    var body: some View {
        let selection = Binding<Int>(
            get: { group.options.firstIndex(where: { $0.selected }) ?? 0 },
            set: { index in
                if index >= 0 && index < group.options.count { model.send(group.options[index].action) }
            })
        Picker(group.label, selection: selection) {
            ForEach(Array(group.options.enumerated()), id: \.offset) { index, option in
                Text(option.label)
                    .accessibilityIdentifier(option.action.actionId)
                    .tag(index)
            }
        }
        .pickerStyle(.segmented)
        .labelsHidden()
        .accessibilityIdentifier("\(idPrefix).\(group.key)")
    }
}
