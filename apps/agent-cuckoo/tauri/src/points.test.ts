import { describe, expect, it } from 'vitest';
import { poolPill, pointsFor } from './points';
import type { DemeritsSnapshot } from './types';

const snap: DemeritsSnapshot = { ok: true, source: 'x', agents: [{ agent: 'Eon', rank: 1, balance: 12, week: -3, xp: 0, level: 1, biased: false }], pool: { balance: 40, week: 5 }, events: [] };

describe('points', () => {
  it('joins by codename case-insensitively', () => {
    expect(pointsFor({ codename: 'eon', name: 'a' }, snap)).toEqual({ text: '12 pts', title: 'eon: 12 points, -3 this week' });
  });
  it('no badge without codename, match or data', () => {
    expect(pointsFor({ codename: null, name: 'a' }, snap)).toBeNull();
    expect(pointsFor({ codename: 'zed', name: 'a' }, snap)).toBeNull();
    expect(pointsFor({ codename: 'eon', name: 'a' }, { ok: false, error: 'x' })).toBeNull();
    expect(pointsFor({ codename: 'eon', name: 'a' }, null)).toBeNull();
  });
  it('formats the pool pill', () => {
    expect(poolPill(snap)).toEqual({ text: '40 pts', title: 'Team points this week: +5' });
    expect(poolPill({ ok: false, error: 'x' })).toBeNull();
  });
});
