import { useSyncState } from '../lib/hooks';
import { fmtTime } from './ui';
import type { Incident } from '../db/types';
import { regenerateCode } from '../lib/ops';

export function SyncBadge({ incident }: { incident?: Incident }) {
  const s = useSyncState();
  const clash = s.status === 'error' && /another incident/i.test(s.error ?? '');
  const label = clash ? 'Code clash' : {
    offline: 'Offline, will sync', syncing: 'Syncing…', synced: `Synced ${fmtTime(s.lastSync)}`, error: 'Sync error',
  }[s.status];
  const short = clash ? 'Code clash' : { offline: 'Offline', syncing: 'Syncing…', synced: 'Synced', error: 'Sync error' }[s.status];
  const pending = s.pending > 0 ? ` · ${s.pending} pending` : '';
  return (
    <span className={'sync ' + s.status} title={s.error ?? ''}>
      <span className="sync-long">● {label}{pending}</span><span className="sync-short">● {short}{s.pending > 0 ? ` · ${s.pending}` : ''}</span>
      {clash && incident && <button type="button" className="sync-fix" onClick={async () => {
        if (confirm(`Another incident already uses code ${incident.code}, so this one cannot sync. Give it a new code? Anyone who needs to join will need the new code.`)) {
          const c = await regenerateCode(incident); alert(`New code: ${c}`);
        }
      }}>New code</button>}
    </span>
  );
}
