/** The one expanded Sessions / Main agents row; transient, so it never outlives the island or the tab it was opened on. */
public struct ExpandedRow: Equatable {
    public private(set) var id: String?

    public init(_ id: String? = nil) { self.id = id }

    public mutating func toggle(_ row: String) { id = id == row ? nil : row }

    public mutating func islandChanged(to mode: IslandMode) { if mode != .home { id = nil } }

    public mutating func tabChanged() { id = nil }

    public mutating func prune(keeping live: Set<String>) { if let e = id, !live.contains(e) { id = nil } }
}
