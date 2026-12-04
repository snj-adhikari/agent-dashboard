import type { Mode } from './fsm';

export type IslandEvent = 'ask' | 'approval' | 'done' | 'error' | 'click' | 'hotkey' | 'hover';

export interface IslandState { mode: Mode; attention: boolean }

export interface IslandEffects {
  focus: boolean;
  raise: boolean;
  moveCursor: boolean;
  switchDesktop: boolean;
  expandOnHover: boolean;
}

export const NO_EFFECTS: IslandEffects = { focus: false, raise: false, moveCursor: false, switchDesktop: false, expandOnHover: false };

export function nextIslandState(state: IslandState, event: IslandEvent): IslandState & { effects: IslandEffects } {
  if (event === 'click' || event === 'hotkey') {
    return { mode: 'home', attention: false, effects: { ...NO_EFFECTS, focus: event === 'hotkey' } };
  }
  if (event === 'hover') return { ...state, effects: NO_EFFECTS };
  return { mode: state.mode === 'hidden' ? 'compact' : state.mode, attention: true, effects: NO_EFFECTS };
}
