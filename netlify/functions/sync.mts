// Shared incident store for Banff ICS, on Netlify Blobs (no outside database).
// Anyone holding an incident's shared code can read and write it, the same
// access model the app has always used. Devices stay offline-first: they push
// their changed records and pull everyone else's whenever they are online.
//
// Blobs (store "ics-sync", strong consistency):
//   code/<CODE>      -> { incidentId }
//   inc/<incidentId> -> { seq, recs: { "<table>/<id>": { t, d, s } } }
//   locks/<incidentId> -> { "<form key>": Lock }
// Every write is a compare-and-swap on the blob's etag, retried on conflict.
import type { Config } from '@netlify/functions';
import { mergeRecords, type Rec } from '../../src/lib/merge.ts';
import { codeEntry, purgeIfExpired, resolve, store, tooManyMisses } from '../shared/store.mts';

type Entry = { t: string; d: Rec; s: number };
type IncDoc = { seq: number; recs: Record<string, Entry> };
export type Lock = { device: string; name: string; since: string; until: number };
type Locks = Record<string, Lock>;

const LEASE_MS = 45_000;
const PULL_BYTES = 3_500_000;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const norm = (c: unknown) => String(c ?? '').trim().toUpperCase();

/** Read-modify-write a JSON blob with optimistic concurrency. */
async function update<T>(key: string, empty: T, fn: (cur: T) => T | null): Promise<T> {
  const s = store();
  for (let i = 0; i < 8; i++) {
    const got = await s.getWithMetadata(key, { type: 'json' });
    const cur = (got?.data as T | undefined) ?? structuredClone(empty);
    const next = fn(cur);
    if (next === null) return cur;
    const res = got ? await s.setJSON(key, next, { onlyIfMatch: got.etag! }) : await s.setJSON(key, next, { onlyIfNew: true });
    if (res.modified) return next;
    await new Promise((r) => setTimeout(r, 40 + Math.random() * 120));
  }
  throw new Error('busy, try again');
}

const TOO_MANY = () => json({ error: 'Too many unknown codes from this connection. Check the code and try again in an hour' }, 429);
const GONE = () => json({ error: 'This incident was closed more than 14 days ago and has been deleted' }, 410);

const activeLocks = (l: Locks | null) => {
  const now = Date.now(); const out: Locks = {};
  for (const [k, v] of Object.entries(l ?? {})) if (v.until > now) out[k] = v;
  return out;
};

export default async (req: Request) => {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  let b: Record<string, unknown>;
  try { b = JSON.parse(await req.text()); } catch { return json({ error: 'bad json' }, 400); }
  const code = norm(b.code);
  if (!code) return json({ error: 'code required' }, 400);
  const s = store();

  try {
    switch (b.op) {
      case 'join': {
        const id = await resolve(code);
        if (!id && await tooManyMisses(req)) return TOO_MANY();
        return json({ incidentId: id });
      }

      case 'push': {
        const incidentId = String(b.incidentId ?? '');
        if ((await codeEntry(code))?.purged) return GONE();
        let owner = await resolve(code);
        if (!owner && incidentId) {
          // First push of a new incident registers its code.
          const res = await s.setJSON(`code/${code}`, { incidentId }, { onlyIfNew: true });
          owner = res.modified ? incidentId : await resolve(code);
        }
        if (!owner || owner !== incidentId) return json({ error: 'That code belongs to another incident' }, 409);
        const rows = (b.rows ?? []) as { tbl: string; data: Rec }[];
        if (await purgeIfExpired(owner)) return GONE();
        const doc = await update<IncDoc>(`inc/${owner}`, { seq: 0, recs: {} }, (cur) => {
          const seq = cur.seq + 1;
          for (const r of rows) {
            if (!r?.tbl || !r.data?.id) continue;
            const k = `${r.tbl}/${r.data.id}`;
            const merged = mergeRecords(cur.recs[k]?.d, r.data);
            cur.recs[k] = { t: r.tbl, d: merged, s: seq };
          }
          cur.seq = seq;
          return cur;
        });
        return json({ ok: true, seq: doc.seq });
      }

      case 'pull': {
        if ((await codeEntry(code))?.purged) return GONE();
        const id = await resolve(code);
        if (!id) return (await tooManyMisses(req)) ? TOO_MANY() : json({ rows: [], cursor: 0, more: false, locks: {} });
        const since = Number(b.since ?? 0);
        const [doc, locks] = await Promise.all([
          s.get(`inc/${id}`, { type: 'json' }) as Promise<IncDoc | null>,
          s.get(`locks/${id}`, { type: 'json' }) as Promise<Locks | null>,
        ]);
        if (await purgeIfExpired(id, doc as never)) return GONE();
        const all = Object.values(doc?.recs ?? {}).filter((e) => e.s > since).sort((x, y) => x.s - y.s);
        const rows: { tbl: string; data: Rec }[] = [];
        let bytes = 0, cursor = since, more = false;
        for (let i = 0; i < all.length; i++) {
          const e = all[i];
          // Only stop between push batches so no record of a batch is skipped.
          if (bytes > PULL_BYTES && e.s !== cursor) { more = true; break; }
          rows.push({ tbl: e.t, data: e.d });
          bytes += JSON.stringify(e.d).length;
          cursor = e.s;
        }
        if (!more) cursor = Math.max(cursor, doc?.seq ?? 0);
        return json({ rows, cursor, more, locks: activeLocks(locks) });
      }

      case 'locks': {
        const id = await resolve(code);
        return json({ locks: id ? activeLocks(await s.get(`locks/${id}`, { type: 'json' }) as Locks | null) : {} });
      }

      case 'lock':
      case 'unlock': {
        const id = await resolve(code);
        if (!id) return json({ error: 'Incident not on the server yet' }, 404);
        const key = String(b.key ?? ''); const device = String(b.device ?? '');
        if (!key || !device) return json({ error: 'key and device required' }, 400);
        let result: { ok: boolean; lock?: Lock } = { ok: true };
        const locks = await update<Locks>(`locks/${id}`, {}, (cur) => {
          const live = activeLocks(cur);
          const held = live[key];
          if (b.op === 'unlock') {
            if (!held || held.device !== device) { result = { ok: true }; return null; }
            delete live[key]; result = { ok: true }; return live;
          }
          if (held && held.device !== device && !b.force) { result = { ok: false, lock: held }; return null; }
          const lock: Lock = { device, name: String(b.name ?? '').slice(0, 60) || 'Someone', since: held?.device === device ? held.since : new Date().toISOString(), until: Date.now() + LEASE_MS };
          // One form at a time per device: drop any other lock this device holds.
          for (const [k, v] of Object.entries(live)) if (v.device === device && k !== key) delete live[k];
          live[key] = lock; result = { ok: true, lock }; return live;
        });
        return json({ ...result, locks: activeLocks(locks) });
      }

      default:
        return json({ error: 'unknown op' }, 400);
    }
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
};

export const config: Config = { path: '/api/sync' };
