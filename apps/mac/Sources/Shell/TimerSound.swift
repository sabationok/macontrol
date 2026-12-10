import AVFoundation

/// Port of `web/src/shell/timer-sound.ts`: the timer's tick, rendered once into PCM buffers (filtered noise bursts and
/// sine pings with an exponential decay) and played by one `AVAudioEngine`. No files, no permissions.
@MainActor
final class TimerSound {
    static let shared = TimerSound()

    private let engine = AVAudioEngine()
    private let player = AVAudioPlayerNode()
    private let format = AVAudioFormat(standardFormatWithSampleRate: 44_100, channels: 1)!
    private var buffers: [TimerSoundKind: AVAudioPCMBuffer] = [:]

    private init() {
        engine.attach(player)
        engine.connect(player, to: engine.mainMixerNode, format: format)
    }

    func play(_ kind: TimerSoundKind, volume: Double) {
        guard kind != .off, let buffer = buffer(kind) else { return }
        if !engine.isRunning {
            do { try engine.start() } catch { return }
        }
        player.volume = Float(max(0, min(1, volume)))
        player.scheduleBuffer(buffer, at: nil, options: .interrupts)
        if !player.isPlaying { player.play() }
    }

    private func buffer(_ kind: TimerSoundKind) -> AVAudioPCMBuffer? {
        if let cached = buffers[kind] { return cached }
        let rate = format.sampleRate
        var out = [Float](repeating: 0, count: Int(rate * 0.3))
        switch kind {
        case .tick:
            burst(&out, rate, at: 0, freq: 3800, q: 6, decay: 0.028, gain: 0.9)
            tone(&out, rate, at: 0, freq: 1900, decay: 0.03, gain: 0.12)
        case .clack:
            // The flap lets go, then lands 0.19 s later, like the card animation.
            // Soft: a faint rustle on release and a dull short knock, no bright top.
            burst(&out, rate, at: 0, freq: 1500, q: 1.5, decay: 0.015, gain: 0.12)
            burst(&out, rate, at: 0.19, freq: 700, q: 0.9, decay: 0.035, gain: 0.4, lowpass: true)
            burst(&out, rate, at: 0.19, freq: 1100, q: 1.4, decay: 0.02, gain: 0.12)
        case .soft:
            tone(&out, rate, at: 0, freq: 880, decay: 0.09, gain: 0.22)
            tone(&out, rate, at: 0, freq: 1320, decay: 0.05, gain: 0.06)
        case .off:
            return nil
        }
        guard let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(out.count)) else { return nil }
        buffer.frameLength = AVAudioFrameCount(out.count)
        for i in out.indices { buffer.floatChannelData![0][i] = max(-1, min(1, out[i])) }
        buffers[kind] = buffer
        return buffer
    }

    /// Envelope like the web's gain ramps: 2–4 ms linear attack, then exponential fall to 0.0001 over `decay`.
    private func envelope(_ t: Double, attack: Double, decay: Double) -> Float {
        if t < attack { return Float(t / attack) }
        return Float(pow(0.0001, (t - attack) / max(decay - attack, 0.001)))
    }

    /// White noise through an RBJ biquad (band-pass or low-pass), as the web's BiquadFilterNode.
    private func burst(_ out: inout [Float], _ rate: Double, at start: Double, freq: Double, q: Double, decay: Double,
                       gain: Float, lowpass: Bool = false) {
        let w = 2 * Double.pi * freq / rate, alpha = sin(w) / (2 * q), c = cos(w)
        let a0 = 1 + alpha
        let (b0, b1, b2) = lowpass ? ((1 - c) / 2, 1 - c, (1 - c) / 2) : (alpha, 0, -alpha)
        let (a1, a2) = (-2 * c, 1 - alpha)
        var x1 = 0.0, x2 = 0.0, y1 = 0.0, y2 = 0.0
        let first = Int(start * rate), count = Int((decay + 0.02) * rate)
        for n in 0..<count where first + n < out.count {
            let x = Double.random(in: -1...1)
            let y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0
            x2 = x1; x1 = x; y2 = y1; y1 = y
            out[first + n] += Float(y) * gain * envelope(Double(n) / rate, attack: 0.002, decay: decay)
        }
    }

    private func tone(_ out: inout [Float], _ rate: Double, at start: Double, freq: Double, decay: Double, gain: Float) {
        let first = Int(start * rate), count = Int((decay + 0.02) * rate)
        for n in 0..<count where first + n < out.count {
            let t = Double(n) / rate
            out[first + n] += Float(sin(2 * Double.pi * freq * t)) * gain * envelope(t, attack: 0.004, decay: decay)
        }
    }
}
