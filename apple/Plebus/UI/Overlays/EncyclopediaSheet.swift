import PlebusKit
import SwiftUI
import UIKit
import WebKit

/// The encyclopedia (browser `openHelp` / `closeHelp`): the static manual site in a web view,
/// full height in a sheet. The app keeps one web view, so the page and its scroll position
/// survive closing; a new `help.url` loads only when it changes.
struct EncyclopediaSheet: View {
    let model: AppModel
    let help: HelpView
    /// The page could not load (no connection, e.g. while playing offline, #108).
    @State private var failed = false

    var body: some View {
        NavigationStack {
            ManualWebView(url: help.url, failed: $failed)
                .ignoresSafeArea(edges: .bottom)
                .background(Color.plebusBg)
                .overlay {
                    if failed {
                        // ART-FALLBACK: SF Symbol "wifi.slash" over the core's failText (art/areas/apple-app.md).
                        ContentUnavailableView {
                            Label {
                                Text(verbatim: help.failText)
                            } icon: {
                                Image(systemName: "wifi.slash")
                            }
                        }
                        .background(Color.plebusBg)
                        .accessibilityIdentifier("help.failed")
                    }
                }
                .accessibilityIdentifier("help")
                .navigationTitle(Text(verbatim: help.title))
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .topBarLeading) {
                        Button {
                            if let url = WebViewHolder.shared.webView.url ?? URL(string: help.url) {
                                UIApplication.shared.open(url)
                            }
                        } label: {
                            Image(systemName: "safari")
                        }
                        .accessibilityLabel(Text(verbatim: help.external))
                    }
                    ToolbarItem(placement: .topBarTrailing) {
                        SheetCloseButton(model: model, button: help.close)
                    }
                }
        }
        .presentationDetents([.large])
    }
}

/// Owns the app's one encyclopedia web view and the URL it last loaded.
@MainActor
private final class WebViewHolder {
    static let shared = WebViewHolder()
    let webView: WKWebView
    var loaded: String?

    init() {
        let view = WKWebView(frame: .zero, configuration: WKWebViewConfiguration())
        // Dark while the page loads, like the game.
        view.isOpaque = false
        view.backgroundColor = UIColor(red: 11 / 255, green: 18 / 255, blue: 32 / 255, alpha: 1)
        view.scrollView.backgroundColor = view.backgroundColor
        view.allowsBackForwardNavigationGestures = true
        webView = view
    }
}

/// Shows the shared web view and loads `url` whenever it differs from the last one loaded.
private struct ManualWebView: UIViewRepresentable {
    let url: String
    @Binding var failed: Bool

    func makeCoordinator() -> Coordinator {
        Coordinator(failed: $failed)
    }

    func makeUIView(context: Context) -> WKWebView {
        let view = WebViewHolder.shared.webView
        view.navigationDelegate = context.coordinator
        return view
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {
        let holder = WebViewHolder.shared
        guard holder.loaded != url, let target = URL(string: url) else { return }
        holder.loaded = url
        uiView.load(URLRequest(url: target))
    }

    /// Tells the sheet when a page fails to load; a failed page is loaded again next time.
    final class Coordinator: NSObject, WKNavigationDelegate {
        let failed: Binding<Bool>

        init(failed: Binding<Bool>) {
            self.failed = failed
        }

        func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
            failed.wrappedValue = false
        }

        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            fail()
        }

        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            fail()
        }

        private func fail() {
            failed.wrappedValue = true
            MainActor.assumeIsolated { WebViewHolder.shared.loaded = nil }
        }
    }
}
