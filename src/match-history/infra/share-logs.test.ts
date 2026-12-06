import { describe, expect, it, vi } from 'vitest';

import { shareLogs } from './share-logs';

const selection = { matches: [{ matchId: 'one' }], revisions: [] } as unknown as Parameters<
  typeof shareLogs
>[0];
describe('explicit local export', () => {
  it('uses native file sharing and never downloads after cancellation', async () => {
    const download = vi.fn();
    const share = vi
      .fn()
      .mockRejectedValue(Object.assign(new Error('Canceled'), { name: 'AbortError' }));

    expect(await shareLogs(selection, { canShare: () => true, share, download })).toBe('cancelled');
    expect(download).not.toHaveBeenCalled();
  });
  it('downloads one JSON batch when file sharing is unsupported', async () => {
    const download = vi.fn();

    expect(await shareLogs(selection, { download })).toBe('downloaded');
    const file = download.mock.calls[0][0] as File;
    const value = JSON.parse(await file.text());
    expect(value.format).toBe('dotfield.matches');
    expect(value.matches[0].matchId).toBe('one');
  });
  it('reports real sharing failures instead of pretending success', async () => {
    const download = vi.fn();

    await expect(
      shareLogs(selection, {
        canShare: () => true,
        share: () => Promise.reject(new Error('failed')),
        download,
      }),
    ).rejects.toThrow('failed');
    expect(download).not.toHaveBeenCalled();
  });
});
