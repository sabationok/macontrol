import SwiftUI

/// `QrNode`: the code at 160 pt in a card; a click opens it enlarged in a dialog. With `imageUrl` the picture comes
/// from the QR service; without it, or while / when the image does not load, the MaControl-style code is drawn here.
struct QrNode: View {
    let value: String
    var imageUrl: URL? = nil
    var body: some View {
        if let imageUrl { QrImageCard(value: value, imageUrl: imageUrl) } else { QrCard(value) }
    }
}
