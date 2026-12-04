import { t } from './i18n';
import type { Agent, DemeritsSnapshot } from './types';
import { h } from './views/cards';

let snapshot: DemeritsSnapshot | null = null;
export const setPoints = (s: DemeritsSnapshot | null): void => void (snapshot = s);
export const currentPoints = (): DemeritsSnapshot | null => snapshot;

const signed = (n: number): string => (n > 0 ? `+${n}` : `${n}`);

export interface PointsBadge { text: string; title: string }

/** Badge for an agent by codename (case-insensitive); null without a codename, a snapshot or a match. */
export function pointsFor(agent: { codename: string | null; name: string }, s: DemeritsSnapshot | null = snapshot): PointsBadge | null {
  const code = (agent.codename ?? '').toLowerCase();
  if (!s?.ok || !code) return null;
  const row = s.agents.find((r) => r.agent.toLowerCase() === code);
  if (!row) return null;
  return { text: t('points.agent', { points: row.balance }), title: t('points.agentTitle', { name: agent.codename ?? agent.name, points: row.balance, week: signed(row.week) }) };
}

export function poolPill(s: DemeritsSnapshot | null = snapshot): PointsBadge | null {
  if (!s?.ok) return null;
  return { text: t('points.pill', { points: s.pool.balance }), title: t('points.title', { week: signed(s.pool.week) }) };
}

export function pointsTag(a: Agent): HTMLElement | false {
  const p = pointsFor(a);
  return !!p && h('span', { class: 'tag points', title: p.title }, p.text);
}
