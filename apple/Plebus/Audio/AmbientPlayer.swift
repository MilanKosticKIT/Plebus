import AVFoundation
import Foundation

/// The ambient track (#37, port of client/src/sound.ts): loops while the sound is on and the app
/// is active, fades in and out over 1.5 s to volume 0.35. The `.ambient` audio session respects
/// the silent switch and mixes with other apps' audio (a podcast keeps playing).
@MainActor
final class AmbientPlayer {
    static let shared = AmbientPlayer()

    /// sound.ts VOLUME and FADE_MS.
    static let volume: Float = 0.35
    static let fadeSeconds = 1.5
    static let file = "audio/ambient-where-sunlight-meets-the-sea.mp3"

    /// Made on first use, so nothing is loaded for players who never switch the sound on.
    private var player: AVAudioPlayer?
    private var playing = false
    private var stopWork: DispatchWorkItem?

    /// Plays when both are true, else fades out and pauses.
    func update(soundOn: Bool, active: Bool) {
        let want = soundOn && active
        guard want != playing else { return }
        playing = want
        if want { start() } else { stop() }
    }

    private func track() -> AVAudioPlayer? {
        if let player { return player }
        // Inside the bundle through the assets folder reference (project.yml).
        guard let url = Bundle.main.url(forResource: Self.file, withExtension: nil, subdirectory: "assets") else {
            Log.ui.error("ambient track missing from the bundle: \(Self.file, privacy: .public)")
            return nil
        }
        do {
            try AVAudioSession.sharedInstance().setCategory(.ambient)
            let p = try AVAudioPlayer(contentsOf: url)
            p.numberOfLoops = -1
            p.volume = 0
            p.prepareToPlay()
            player = p
            return p
        } catch {
            Log.ui.error("ambient track: \(String(describing: error), privacy: .public)")
            return nil
        }
    }

    private func start() {
        stopWork?.cancel()
        stopWork = nil
        guard let p = track() else { return }
        try? AVAudioSession.sharedInstance().setActive(true)
        if !p.isPlaying { p.play() }
        p.setVolume(Self.volume, fadeDuration: Self.fadeSeconds)
    }

    private func stop() {
        guard let p = player, p.isPlaying else { return }
        p.setVolume(0, fadeDuration: Self.fadeSeconds)
        // Pause once faded out, unless the sound came back meanwhile.
        let work = DispatchWorkItem { [weak self] in
            guard let self, !self.playing else { return }
            p.pause()
        }
        stopWork = work
        DispatchQueue.main.asyncAfter(deadline: .now() + Self.fadeSeconds, execute: work)
    }
}
