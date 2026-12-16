extension UiPageLayout {
    func dataRequests() -> [DataRequest] {
        var requests: [DataRequest] = []
        var visited: Set<String> = []
        func visit(_ id: String, filters: [String: JSONValue]) {
            guard visited.insert(id).inserted, let row = nodes[id], case .object(let props) = row.node else { return }
            if let request = DataRequest(node: props, filters: filters) { requests.append(request) }
            let childFilters = DataRequest.childFilters(of: props, inheriting: filters)
            for child in row.children { visit(child, filters: childFilters) }
        }
        visit(root, filters: [:])
        return requests
    }
}
