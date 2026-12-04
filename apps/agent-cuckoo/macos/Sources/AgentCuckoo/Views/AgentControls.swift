import CuckooCore
import SwiftUI

/** Which agent row is expanded (one at a time) and which Main agents replies are unfolded. */
@MainActor
final class RowState: ObservableObject {
    static let shared = RowState()
    @Published private var row = ExpandedRow()
    @Published var replies = CardExpansion()
    private var expandedAt: Date?

    var expanded: String? { row.id }

    func msSinceExpanded(_ id: String) -> Int? {
        guard row.id == id, let at = expandedAt else { return nil }
        return Int(Date().timeIntervalSince(at) * 1000)
    }

    func toggle(_ id: String, reduceMotion: Bool) {
        withAnimation(Motion.current(reduceMotion: reduceMotion).open.animation) {
            row.toggle(id)
            expandedAt = row.id == nil ? nil : Date()
        }
    }

    func islandChanged(to mode: IslandMode) { row.islandChanged(to: mode); if row.id == nil { expandedAt = nil } }

    func tabChanged() { row.tabChanged(); expandedAt = nil }

    func toggleReply(_ id: String, reduceMotion: Bool) {
        withAnimation(Motion.current(reduceMotion: reduceMotion).open.animation) { replies.toggle(id) }
    }

    func prune(agents: [Agent], replies live: [Reply]) {
        row.prune(keeping: Set(agents.map(\.id)))
        if row.id == nil { expandedAt = nil }
        replies.prune(keeping: Set(live.flatMap { ["row:\($0.id)", "reply:\($0.id)"] }))
    }
}

extension Store {
    func pending(for a: Agent) -> Approval? { queue.items.first { $0.agentId == a.id } }
    func latestReply(for a: Agent) -> Reply? { replies.first { $0.agentId == a.id } }

    func controls(for a: Agent) -> AgentControls {
        AgentControls(agent: a, pending: pending(for: a), latest: latestReply(for: a),
                      say: { [weak self] in await self?.say($0, to: [a], trigger: $1) },
                      answer: { [weak self] in await self?.answer($0, $1) },
                      pick: { [weak self] in await self?.answer($0, option: $1) },
                      stop: { [weak self] in await self?.stop(a) })
    }
}

/** Expanded Sessions / Main agents row: prompt box, Continue, Approve/Deny, Stop and the agent's latest reply. */
struct AgentControls: View {
    let agent: Agent
    let pending: Approval?
    let latest: Reply?
    let say: (String, SendTrigger) async -> Void
    let answer: (Approval, Decision) async -> Void
    let pick: (Approval, ApprovalOption) async -> Void
    let stop: () async -> Void
    @State private var text = ""
    @State private var busy = false
    @State private var settled = false

    var body: some View {
        let c = RowControls.of(agent, pending: pending)
        VStack(alignment: .leading, spacing: 6) {
            if c.actions.contains(.reply) {
                HStack {
                    TextField(t("row.reply"), text: $text).textFieldStyle(.roundedBorder)
                        .onSubmit {
                            guard !busy, !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return }
                            run { await say(text, .typed); text = "" }
                        }
                        .disabled(!c.enabled(.reply))
                    Button { run { await say(text, .typed); text = "" } } label: { Image(systemName: "paperplane.fill") }
                        .disabled(busy || !settled || !c.enabled(.reply) || text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                        .accessibilityLabel(t("common.send"))
                }
            }
            HStack(spacing: 6) {
                action(c, .continue, "row.continue") { await say("continue", .continue) }
                if let p = pending {
                    action(c, .approve, "row.approve") { await answer(p, .allow) }
                    action(c, .deny, "row.deny") { await answer(p, .deny) }
                    ForEach(c.options, id: \.key) { o in
                        Button(o.label) { run { await pick(p, o) } }.disabled(busy || !settled || !c.optionsEnabled)
                    }
                }
                action(c, .stop, "row.stop") { await stop() }
            }
            if let reason = c.reason {
                Text(t(reason)).font(.system(size: 10)).foregroundColor(.orange)
            }
            if let r = latest {
                Text(t("row.latestReply")).font(.system(size: 10, weight: .semibold)).foregroundColor(.gray)
                FoldText(id: "row:\(r.id)", text: r.text, charsPerLine: 80)
            }
        }
        .padding(8)
        .background(RoundedRectangle(cornerRadius: 8).fill(Color.white.opacity(0.06)))
        .task { try? await Task.sleep(nanoseconds: 600_000_000); settled = true }
    }

    @ViewBuilder
    private func action(_ c: RowControls, _ a: RowControls.Action, _ key: String, _ go: @escaping () async -> Void) -> some View {
        if c.actions.contains(a) {
            Button(t(key)) { run(go) }.disabled(busy || !settled || !c.enabled(a))
        }
    }

    private func run(_ go: @escaping () async -> Void) {
        busy = true
        Task { await go(); busy = false }
    }
}

/** Reply text folded to three lines with a chevron when long; state lives in `RowState.replies`. */
struct FoldText: View {
    let id: String
    let text: String
    let charsPerLine: Int
    var font: Font = .system(size: 11)
    @ObservedObject private var rows = RowState.shared
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        let folds = CardExpansion.needsChevron(text, charsPerLine: charsPerLine)
        let open = rows.replies.isExpanded(id)
        HStack(alignment: .top, spacing: 4) {
            Text(text).font(font).textSelection(.enabled)
                .lineLimit(folds && !open ? CardExpansion.collapsedLines : nil)
                .fixedSize(horizontal: false, vertical: true)
            if folds {
                Spacer(minLength: 0)
                Button { rows.toggleReply(id, reduceMotion: reduceMotion) } label: {
                    Image(systemName: open ? "chevron.up" : "chevron.down").font(.system(size: 9, weight: .bold))
                        .frame(width: 16, height: 16)
                        .background(Circle().fill(Color.white.opacity(0.07)))
                }
                .buttonStyle(.plain)
                .help(t(open ? "card.collapse" : "card.expand"))
                .accessibilityLabel(t(open ? "card.collapse" : "card.expand"))
            }
        }
    }
}
