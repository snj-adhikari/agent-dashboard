import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Approval } from '../types';

const answerOption = vi.fn();
vi.mock('../api', () => ({ answerOption: (...a: unknown[]) => answerOption(...a), errorText: (e: { error?: string }) => e.error ?? 'err', approve: vi.fn() }));

const { sendOption, isSending } = await import('./cards');
const a: Approval = { id: 'p1', agentId: 'x', tool: 'Bash', command: 'npm test', options: [{ key: '2', label: 'Yes' }], receivedAt: 1, screenHash: 'h1' };
const kit = { render: vi.fn(), flash: vi.fn() } as never;

beforeEach(() => vi.clearAllMocks());

describe('sendOption', () => {
  it('posts exactly id, option key and screenHash', async () => {
    answerOption.mockResolvedValue({ ok: true });
    expect(await sendOption(a, '2', kit)).toBe(true);
    expect(answerOption).toHaveBeenCalledWith('p1', '2', 'h1');
  });

  it('blocks a second send while one is in flight', async () => {
    let done!: () => void;
    answerOption.mockReturnValue(new Promise<void>((r) => (done = r)));
    const first = sendOption(a, '2', kit);
    expect(isSending('p1')).toBe(true);
    expect(await sendOption(a, '2', kit)).toBe(false);
    done();
    await first;
    expect(answerOption).toHaveBeenCalledTimes(1);
    expect(isSending('p1')).toBe(false);
  });

  it('stale removes the card with the prompt-changed flash; other errors keep it', async () => {
    answerOption.mockRejectedValueOnce({ error: 'stale' });
    expect(await sendOption(a, '2', kit)).toBe(true);
    answerOption.mockRejectedValueOnce({ error: 'grant_in_terminal' });
    expect(await sendOption(a, '2', kit)).toBe(false);
    expect((kit as { flash: ReturnType<typeof vi.fn> }).flash).toHaveBeenNthCalledWith(1, 'stale');
  });
});
