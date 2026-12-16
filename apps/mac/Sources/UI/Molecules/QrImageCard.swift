// TEMP umbra shim — target: Umbra/Molecules/QrImageCard
// TEMP app shim — target: Umbra `QrCard(value, imageUrl:)` (swift-umbra-lib). TODO(cleanup): upstream it to the lib
// and delete this file; `QrNode` then calls the lib's card.
import SwiftUI

/// `QrCard` with a picture from the QR service. The 184 pt image has 7 pt of white padding per side
/// (198 pt total). A click opens a 374 pt square with 9 pt of padding per side in a sheet with «Закрити».
/// The lib draws `value` locally while the image loads or if it fails.
struct QrImageCard: View {
    let value: String
    let imageUrl: URL
    var caption: String? = "Натисни, щоб збільшити"
    var size: CGFloat = 184
    @State private var zoomed = false
    @State private var hovering = false
    @Environment(\.umbra) private var theme

    var body: some View {
        VStack(spacing: 8) {
            Button { zoomed = true } label: {
                QrPicture(value: value, imageUrl: imageUrl, padding: 7).frame(width: size + 14, height: size + 14)
            }
            .buttonStyle(.plain)
            .fixedSize()
            .scaleEffect(hovering ? 1.03 : 1)
            .animation(Motion.ease, value: hovering)
            .onHover { inside in
                hovering = inside
                if inside { NSCursor.pointingHand.push() } else { NSCursor.pop() }
            }
            .accessibilityLabel("Збільшити QR-код")
            if let caption {
                Text(caption).font(Font.xs).foregroundStyle(theme.palette.fg3).multilineTextAlignment(.center)
            }
        }
        .padding(18)
        .frame(maxWidth: .infinity, alignment: .center)
        .sheet(isPresented: $zoomed) {
            VStack(alignment: .leading, spacing: 16) {
                Text("QR-код").font(.system(size: 15, weight: .semibold)).foregroundStyle(theme.palette.fg)
                QrPicture(value: value, imageUrl: imageUrl, padding: 9).frame(width: 374, height: 374)
                HStack {
                    Spacer()
                    Button("Закрити") { zoomed = false }.buttonStyle(.umbra()).keyboardShortcut(.cancelAction)
                }
            }
            .padding(22)
            .background(theme.palette.surface1)
            .environment(\.umbra, theme)
        }
    }
}

/// The service's PNG on a white rounded square, or the local drawing until / unless it loads.
private struct QrPicture: View {
    let value: String
    let imageUrl: URL
    let padding: CGFloat

    var body: some View {
        AsyncImage(url: imageUrl) { phase in
            if let image = phase.image {
                image.resizable().interpolation(.none).scaledToFit()
                    .padding(padding)
                    .background(Color.white, in: RoundedRectangle(cornerRadius: 8, style: .continuous))
            } else {
                QrCode(value, padding: padding)
            }
        }
    }
}
