import PlebusKit
import SwiftUI

/// The browser's `#load` as a native list of saves (or the empty / loading text); Back in the
/// toolbar.
struct LoadScreen: View {
    let model: AppModel
    let load: LoadView

    var body: some View {
        NavigationStack {
            List {
                if load.saves.isEmpty {
                    Section {
                        HStack(spacing: 10) {
                            if load.loading { ProgressView() }
                            Text(load.empty)
                                .foregroundStyle(.secondary)
                        }
                    }
                } else {
                    Section {
                        ForEach(load.saves) { save in
                            EntryRow(model: model, button: save.load, title: [.text(save.name, bold: false, tone: nil)], date: save.date, meta: save.meta)
                        }
                    }
                }
            }
            .scrollContentBackground(.hidden)
            .background(Color.plebusBg)
            .navigationTitle(load.title)
            .navigationBarTitleDisplayMode(.large)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    BackToolbarButton(model: model, button: load.back)
                }
            }
        }
    }
}
