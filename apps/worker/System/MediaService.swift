import Foundation

/// Now Playing через приватний MediaRemote: той самий шлях, що й медіаклавіші та Пункт керування.
/// Читання стану з macOS 15.4 закрите для звичайних процесів, а команди плеєру — ні, тому тут лише команди.
enum MediaService {
    private typealias SendCommand = @convention(c) (Int32, CFDictionary?) -> Bool

    /// `MRMediaRemoteCommand`: 0 play, 1 pause, 2 toggle. Pause нічого не запускає, коли нічого не грає.
    private static let pauseCommand: Int32 = 1

    private static let send: SendCommand? = {
        let path = "/System/Library/PrivateFrameworks/MediaRemote.framework/MediaRemote"
        guard let handle = dlopen(path, RTLD_LAZY), let symbol = dlsym(handle, "MRMediaRemoteSendCommand") else { return nil }
        return unsafeBitCast(symbol, to: SendCommand.self)
    }()

    /// nil — команду віддано (або нікому віддавати: нічого не грає); інакше причина.
    static func pause() -> String? {
        guard let send else { return "MediaRemote is unavailable" }
        _ = send(pauseCommand, nil)
        return nil
    }
}
