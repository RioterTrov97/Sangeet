import { removeGroupDownload, type GroupInfo } from '../downloads/manager';
import { showNotice } from '../util/notice';

/** "Remove download" of a playlist or album: songs another download still needs stay, and the user is told. */
export function removeCollectionDownload(group: GroupInfo | undefined, tracks: { id: string }[] = []): void {
  if (!group) return;
  const kept = removeGroupDownload(group, tracks);
  if (kept) showNotice(`${kept} song${kept === 1 ? '' : 's'} kept for your other downloads`);
}
