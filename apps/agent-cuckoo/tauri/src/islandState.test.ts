import { describe, expect, it } from 'vitest';
import { nextIslandState, NO_EFFECTS, type IslandEvent } from './islandState';

describe('island attention', () => {
  for (const ev of ['ask', 'approval', 'done', 'error'] as IslandEvent[]) {
    it(`${ev} while collapsed only sets the indicator`, () => {
      const n = nextIslandState({ mode: 'compact', attention: false }, ev);
      expect(n).toEqual({ mode: 'compact', attention: true, effects: NO_EFFECTS });
      expect(Object.values(n.effects).every((v) => v === false)).toBe(true);
    });
    it(`${ev} never expands from home or hidden beyond compact`, () => {
      expect(nextIslandState({ mode: 'hidden', attention: false }, ev).mode).toBe('compact');
      expect(nextIslandState({ mode: 'home', attention: false }, ev).mode).toBe('home');
    });
  }

  it('user click expands and clears the indicator', () => {
    expect(nextIslandState({ mode: 'compact', attention: true }, 'click')).toEqual({ mode: 'home', attention: false, effects: NO_EFFECTS });
  });

  it('hotkey expands and may take focus', () => {
    const n = nextIslandState({ mode: 'compact', attention: true }, 'hotkey');
    expect([n.mode, n.effects.focus]).toEqual(['home', true]);
  });
});
