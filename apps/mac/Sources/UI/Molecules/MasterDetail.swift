// TEMP umbra shim — target: Umbra/Molecules/MasterDetail
// TEMP app shim — target: Umbra `MasterDetail(rows:selection:detail:)` (swift-umbra-lib). TODO(cleanup):
// upstream it to the lib with the next batch, then delete this file.
import SwiftUI

/// Port of the web shim `ui-shim/MasterDetail.tsx`: the list on the left, the selected row's detail
/// on the right. Narrow windows put the detail under the list.
struct MasterDetail<Detail: View>: View {
    struct Row: Identifiable, Hashable {
        var id: String
        var label: String
        var hint: String?
        var value: String?
        var chip: String?
        var danger = false
    }

    let rows: [Row]
    @Binding var selection: String?
    let empty: String
    let detailEmpty: String
    @ViewBuilder let detail: () -> Detail
    @Environment(\.umbra) private var theme

    var body: some View {
        // `.u-md-body`: list and detail side by side (list ≈ 2/5), a line between them; narrow: stacked.
        ViewThatFits(in: .horizontal) {
            HStack(alignment: .top, spacing: 0) {
                list.frame(width: 300)
                Rectangle().fill(theme.palette.line).frame(width: 1)
                side
            }
            VStack(alignment: .leading, spacing: 0) {
                list
                Rectangle().fill(theme.palette.line).frame(height: 1)
                side
            }
        }
        .foregroundStyle(theme.palette.fg)
    }

    private var list: some View {
        let p = theme.palette
        return ScrollView {
            LazyVStack(alignment: .leading, spacing: 0) {
                if rows.isEmpty {
                    Text(empty).font(Umbra.Font.sm).foregroundStyle(p.fg3)
                        .padding(.horizontal, 14).padding(.vertical, 12)
                        .frame(maxWidth: .infinity, alignment: .topLeading)
                }
                ForEach(rows) { row in
                    Button { selection = row.id } label: {
                        VStack(alignment: .leading, spacing: 2) {
                            HStack(spacing: 6) {
                                Text(row.label).font(Umbra.Font.sm).lineLimit(1)
                                    .foregroundStyle(row.danger ? p.danger : p.fg)
                                Spacer(minLength: 0)
                                if let chip = row.chip { Chip(chip) }
                            }
                            HStack(spacing: 6) {
                                if let hint = row.hint { Text(hint).lineLimit(1) }
                                Spacer(minLength: 0)
                                if let value = row.value { Text(value).lineLimit(1) }
                            }
                            .font(Umbra.Font.xs).foregroundStyle(p.fg3)
                        }
                        .padding(.horizontal, 14).padding(.vertical, 8)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(selection == row.id ? p.surface2 : .clear)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    Rectangle().fill(p.line).frame(height: 1)
                }
            }
        }
        .frame(minHeight: 320, maxHeight: 520)
    }

    @ViewBuilder private var side: some View {
        let p = theme.palette
        VStack(alignment: .leading, spacing: 0) {
            if selection != nil, rows.contains(where: { $0.id == selection }) {
                ScrollView { detail().padding(8).frame(maxWidth: .infinity, alignment: .topLeading) }
            } else {
                Text(detailEmpty).font(Umbra.Font.sm).foregroundStyle(p.fg3)
                    .padding(.horizontal, 14).padding(.vertical, 12)
            }
        }
        .frame(maxWidth: .infinity, minHeight: 320, maxHeight: 520, alignment: .topLeading)
    }
}
