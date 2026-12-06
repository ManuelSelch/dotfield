import { batchFile, type ExportSelection } from '@/match-history/domain/match-log';

interface SharePlatform {
  canShare?: (data: ShareData) => boolean;
  share?: (data: ShareData) => Promise<void>;
  download: (file: File) => void;
}
export async function shareLogs(
  selection: ExportSelection,
  platform: SharePlatform,
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  if (!selection.matches.length) throw new Error('No matches to export');
  const file = new File(
    [JSON.stringify(batchFile(selection))],
    `dotfield-matches-${new Date().toISOString().replaceAll(':', '-')}.json`,
    { type: 'application/json' },
  );
  if (platform.share && platform.canShare?.({ files: [file] }))
    try {
      await platform.share({ files: [file] });
      return 'shared';
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return 'cancelled';
      throw error;
    }

  platform.download(file);
  return 'downloaded';
}
export function browserSharePlatform(): SharePlatform {
  return {
    canShare: navigator.canShare?.bind(navigator),
    share: navigator.share?.bind(navigator),
    download(file) {
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = file.name;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
    },
  };
}
