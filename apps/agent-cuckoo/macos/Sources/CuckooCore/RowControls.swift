/** Which controls an expanded Sessions / Main agents row shows, and why any are disabled. */
public struct RowControls: Equatable {
    public enum Action: String, CaseIterable { case reply, `continue`, approve, deny, stop }

    public let actions: [Action]
    /** `row.readOnly` or `row.answerInTerminal`; nil when every shown action is usable. */
    public let reason: String?
    /** The pending approval's real options; shown instead of Approve/Deny. */
    public let options: [ApprovalOption]
    public let optionsEnabled: Bool
    private let disabled: Set<Action>

    public func enabled(_ a: Action) -> Bool { actions.contains(a) && !disabled.contains(a) }

    /** Approve/Deny (or the approval's own option buttons) only while the agent has a pending approval or ask; git commit/push must be answered in the terminal. */
    public static func of(_ agent: Agent, pending: Approval?) -> RowControls {
        let options = pending?.optionButtons ?? []
        let actions: [Action] = pending == nil ? [.reply, .continue, .stop]
            : options.isEmpty ? [.reply, .continue, .approve, .deny, .stop] : [.reply, .continue, .stop]
        if !agent.canSend { return RowControls(actions: actions, reason: "row.readOnly", options: options, optionsEnabled: false, disabled: Set(actions)) }
        if pending?.isCommitOrPush == true {
            return RowControls(actions: actions, reason: "row.answerInTerminal", options: [], optionsEnabled: false, disabled: [.approve, .deny])
        }
        return RowControls(actions: actions, reason: nil, options: options, optionsEnabled: true, disabled: [])
    }
}
