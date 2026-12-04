import Foundation

public struct DemeritsAgent: Codable, Equatable {
    public var agent: String
    public var balance: Int
    public var week: Int
    public init(agent: String, balance: Int, week: Int) { self.agent = agent; self.balance = balance; self.week = week }
}

public struct DemeritsPool: Codable, Equatable {
    public var balance: Int
    public var week: Int
    public init(balance: Int, week: Int) { self.balance = balance; self.week = week }
}

public struct DemeritsSnapshot: Codable, Equatable {
    public var ok: Bool
    public var agents: [DemeritsAgent]
    public var pool: DemeritsPool?

    enum CodingKeys: String, CodingKey { case ok, agents, pool }

    public init(ok: Bool = true, agents: [DemeritsAgent] = [], pool: DemeritsPool? = nil) {
        self.ok = ok; self.agents = agents; self.pool = pool
    }

    public init(from d: Decoder) throws {
        let c = try d.container(keyedBy: CodingKeys.self)
        ok = try c.decode(Bool.self, forKey: .ok)
        agents = try c.decodeIfPresent([DemeritsAgent].self, forKey: .agents) ?? []
        pool = try c.decodeIfPresent(DemeritsPool.self, forKey: .pool)
    }
}

public struct PointsBadge: Equatable {
    public let text: String
    public let title: String
}

public enum Points {
    public static func signed(_ n: Int) -> String { n > 0 ? "+\(n)" : "\(n)" }

    public static func `for`(agent: Agent, snapshot: DemeritsSnapshot?) -> PointsBadge? {
        let code = (agent.codename ?? "").lowercased()
        guard let s = snapshot, s.ok, !code.isEmpty, let row = s.agents.first(where: { $0.agent.lowercased() == code }) else { return nil }
        return PointsBadge(text: t("points.agent", ["points": "\(row.balance)"]),
                           title: t("points.agentTitle", ["name": agent.codename ?? agent.name, "points": "\(row.balance)", "week": signed(row.week)]))
    }

    public static func pool(_ snapshot: DemeritsSnapshot?) -> PointsBadge? {
        guard let s = snapshot, s.ok, let p = s.pool else { return nil }
        return PointsBadge(text: t("points.pill", ["points": "\(p.balance)"]), title: t("points.title", ["week": signed(p.week)]))
    }
}
