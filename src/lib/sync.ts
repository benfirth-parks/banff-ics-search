// Local-first sync through the app's own Netlify function (/api/sync, backed
// by Netlify Blobs). All edits land in IndexedDB first, so everything works
// offline; whenever the device is online, changed rows are pushed and other
// devices' changes pulled. Conflicts merge per field: the newest edit wins.
import type { Table } from 'dexie';
import { db } from '../db/db';
import { SYNC_TABLES, type BaseRecord, type TableName } from '../db/types';
import { mergeRecords, type Rec } from './merge';
import { downloadMissing, uploadPending } from './files';

const API = '/api/sync';

export type Lock = { device: string; name: string; since: string; until: number };
export type SyncState = { status: 'offline' | 'syncing' | 'synced' | 'error'; lastSync?: string; pending: number; error?: string; locks: Record<string, Lock> };
let state: SyncState = { status: 'offline', pending: 0, locks: {} };
const listeners = new Set<(s: SyncState) => void>();
const emit = (s: Partial<SyncState>) => { state = { ...state, ...s }; listeners.forEach((l) => l(state)); };
export const subscribeSync = (l: (s: SyncState) => void) => { listeners.add(l); l(state); return () => { listeners.delete(l); }; };
export const getSyncState = () => state;
export const setLocks = (locks: Record<string, Lock>) => emit({ locks });

export async function api<T>(body: Record<string, unknown>): Promise<T> {
  const r = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const ct = r.headers.get('content-type') ?? '';
  if (r.status === 401 || r.status === 302) throw new Error('Parks sign-in needed: reload the app and sign in at the portal, then sync resumes');
  if (!ct.includes('json')) throw new Error(`Sync server unavailable (${r.status})`);
  const data = await r.json();
  if (!r.ok) throw new Error(data.error ?? `HTTP ${r.status}`);
  return data as T;
}

const tbl = (t: TableName) => db[t] as unknown as Table<BaseRecord, string>;

async function countPending(incidentId: string) {
  let n = 0;
  for (const t of SYNC_TABLES) n += await tbl(t).where('dirty').equals(1).filter((r) => r.incidentId === incidentId || r.id === incidentId).count();
  return n;
}

/** Look up an incident by shared code on the server. Returns its id or null. */
export async function joinRemote(code: string): Promise<string | null> {
  const r = await api<{ incidentId: string | null }>({ op: 'join', code });
  return r.incidentId;
}

let running: Promise<void> | null = null;
export function syncNow(incidentId: string, code: string): Promise<void> {
  if (!running) running = doSync(incidentId, code).finally(() => { running = null; });
  return running;
}

async function doSync(incidentId: string, code: string) {
  if (!navigator.onLine) { emit({ status: 'offline', pending: await countPending(incidentId) }); return; }
  emit({ status: 'syncing' });
  try {
    // Files first, so a record never reaches others before its file does.
    await uploadPending(incidentId, code);
    // Push, in chunks that stay well under the function's 6 MB body limit.
    const rows: { tbl: TableName; data: BaseRecord }[] = [];
    for (const t of SYNC_TABLES) {
      const dirty = await tbl(t).where('dirty').equals(1).filter((r) => r.incidentId === incidentId || r.id === incidentId).toArray();
      for (const r of dirty) {
        // Device-only fields (an attachment's bytes) never go in the record.
        const { dirty: _d, data: _b, uploaded: _u, ...data } = r as BaseRecord & { data?: unknown; uploaded?: unknown };
        rows.push({ tbl: t, data: data as BaseRecord });
      }
    }
    let chunk: typeof rows = []; let bytes = 0;
    const flush = async () => {
      if (!chunk.length) return;
      await api({ op: 'push', code, incidentId, rows: chunk });
      for (const r of chunk) {
        // Clear dirty only if not edited again since we read it.
        const cur = await tbl(r.tbl).get(r.data.id);
        if (cur && cur.updatedAt === r.data.updatedAt) await tbl(r.tbl).update(r.data.id, { dirty: 0 } as never);
      }
      chunk = []; bytes = 0;
    };
    for (const r of rows) {
      const n = JSON.stringify(r).length;
      if (bytes + n > 2_000_000) await flush();
      chunk.push(r); bytes += n;
    }
    await flush();

    // Pull
    // Bump the version when a table starts syncing, so each device pulls the
    // whole incident once and picks up rows it skipped before it knew the table.
    const cursorKey = `cursor3:${incidentId}`;
    let since = Number((await db.meta.get(cursorKey))?.value ?? 0);
    for (;;) {
      const r = await api<{ rows: { tbl: TableName; data: BaseRecord }[]; cursor: number; more: boolean; locks: Record<string, Lock> }>({ op: 'pull', code, since });
      for (const row of r.rows) {
        if (!SYNC_TABLES.includes(row.tbl)) continue;
        const local = await tbl(row.tbl).get(row.data.id);
        const keep = row.tbl === 'attachments' && local ? { data: (local as { data?: Blob }).data, uploaded: (local as { uploaded?: 0 | 1 }).uploaded } : {};
        if (local?.dirty) await tbl(row.tbl).put({ ...(mergeRecords(local as unknown as Rec, row.data as unknown as Rec) as unknown as BaseRecord), dirty: 1 });
        else await tbl(row.tbl).put({ ...row.data, ...keep, dirty: 0 } as BaseRecord);
      }
      since = r.cursor;
      await db.meta.put({ key: cursorKey, value: String(since) });
      emit({ locks: r.locks });
      if (!r.more) break;
    }
    await downloadMissing(incidentId, code);
    emit({ status: 'synced', lastSync: new Date().toISOString(), pending: await countPending(incidentId), error: undefined });
  } catch (e) {
    emit({ status: 'error', error: (e as Error).message, pending: await countPending(incidentId) });
  }
}

let timer: number | undefined;
let runFn: (() => void) | undefined;
export function startSync(incidentId: string, code: string) {
  stopSync();
  runFn = () => void syncNow(incidentId, code);
  runFn();
  timer = window.setInterval(runFn, 10_000);
  window.addEventListener('online', runFn);
}
export function stopSync() {
  if (timer) window.clearInterval(timer);
  if (runFn) window.removeEventListener('online', runFn);
  runFn = undefined;
}
/** Sync right away (e.g. after a lock changes hands), if an incident is open. */
export const kickSync = () => runFn?.();
