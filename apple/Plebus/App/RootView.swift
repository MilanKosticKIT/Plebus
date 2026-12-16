import SwiftUI

/// Skeleton (task 01): a dark screen with the name and version. Task 04 replaces it.
struct RootView: View {
    var body: some View {
        ZStack {
            Color.plebusBg.ignoresSafeArea()
            VStack(spacing: 8) {
                Text("Plebus").font(.largeTitle.bold()).foregroundStyle(Color.plebusText)
                Text(Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "")
                    .foregroundStyle(Color.plebusMuted)
            }
        }
    }
}
