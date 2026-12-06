import { test as base } from '@playwright/test';

import { HistoryDriver } from './driver/history-driver';

const test = base.extend<{ history: HistoryDriver }>({
  history: async ({ page }, provide) => {
    await provide(new HistoryDriver(page));
  },
});
test.use({ viewport: { width: 390, height: 844 } });
test('automatic local history batches logs, confirms Sent, reloads and deletes explicitly', async ({
  history,
}) => {
  await history.openHome();
  await history.finishOrdinaryMatch();
  await history.finishOrdinaryMatch();
  await history.openHistory();
  await history.shouldShowMatches(2);
  await history.exportAll();
  await history.shouldExportMatches(2);
  await history.shouldShowMatches(2);
  await history.markSent();
  await history.shouldShowMatches(0);
  await history.showSent();
  await history.shouldShowMatches(2);
  await history.reloadHistory();
  await history.shouldShowMatches(0);
  await history.showSent();
  await history.shouldShowMatches(2);
  await history.cancelDeletion();
  await history.shouldRetainHistoryOnDevice(2);
  await history.deleteAll();
  await history.shouldRetainHistoryOnDevice(0);
});
test('canceled native sharing leaves unsent logs visible', async ({ history }) => {
  await history.openHome();
  await history.finishOrdinaryMatch();
  await history.openHistory();
  await history.cancelNativeSharing();
  await history.shouldShowMatches(1);
});
for (const result of ['victory', 'defeat'] as const)
  test(`post-${result} note is saved automatically and retained in History`, async ({
    history,
  }) => {
    await history.openResult(result);
    await history.writeResultNote('Bridge was the turning point');
    await history.goHome();
    await history.openHistory();
    await history.shouldShowNote('Bridge was the turning point');
    await history.reloadHistory();
    await history.shouldShowNote('Bridge was the turning point');
    await history.exportAll();
    await history.shouldExportMatches(1);
  });
