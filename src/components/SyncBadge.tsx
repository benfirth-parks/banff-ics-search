import { useSyncState } from '../lib/hooks';
import { fmtTime } from './ui';

export function SyncBadge() {
  const s = useSyncState();
  const label = {
    offline: 'Offline, will sync', syncing: 'Syncing…', synced: `Synced ${fmtTime(s.lastSync)}`, error: 'Sync error',
  }[s.status];
  return (
    <span className={'sync ' + s.status} title={s.error ?? ''}>
      ● {label}{s.pending > 0 ? ` · ${s.pending} pending` : ''}
    </span>
  );
}
