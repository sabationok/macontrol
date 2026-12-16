// TEMP umbra shim — target: Umbra/Molecules/MasterDetail
// TEMP app shim — target: Umbra `MasterDetail(rows:selection:toolbar:detail:)` (swift-umbra-lib). TODO(cleanup):
// upstream it to the lib with the next batch, then delete this file.
import SwiftUI

/// Port of the web shim `ui-shim/MasterDetail.tsx`: a toolbar on top, the list on the left, the selected row's detail
/// on the right. Narrow windows put the detail under the list.
struct MasterDetail<Toolbar: View, Detail: View>: View {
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
    @ViewBuilder let toolbar: () -> Toolbar
    @ViewBuilder let detail: () -> Detail
    @Environment(\.umbra) private var theme

    var body: some View {
        let p = theme.palette
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 8) { toolbar() }
            ViewThatFits(in: .horizontal) {
                HStack(alignment: .top, spacing: 12) {
                    list.frame(width: 300)
                    side
                }
                VStack(alignment: .leading, spacing: 12) {
                    list
                    side
                }
            }
        }
        .foregroundStyle(p.fg)
    }

    private var list: some View {
        let p = theme.palette
        return ScrollView {
            LazyVStack(alignment: .leading, spacing: 2) {
                if rows.isEmpty {
                    Text(empty).font(Umbra.Font.sm).foregroundStyle(p.fg3).padding(10)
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
                        .padding(.horizontal, 10).padding(.vertical, 6)
                        .background(selection == row.id ? p.surface2 : .clear,
                                    in: RoundedRectangle(cornerRadius: Radius.sm, style: .continuous))
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                }
            }
        }
        .frame(minHeight: 240, maxHeight: 520)
    }

    @ViewBuilder private var side: some View {
        let p = theme.palette
        VStack(alignment: .leading) {
            if selection != nil, rows.contains(where: { $0.id == selection }) {
                ScrollView { detail().frame(maxWidth: .infinity, alignment: .leading) }
            } else {
                Text(detailEmpty).font(Umbra.Font.sm).foregroundStyle(p.fg3)
            }
        }
        .frame(maxWidth: .infinity, minHeight: 240, maxHeight: 520, alignment: .topLeading)
    }
}
