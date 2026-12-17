// Shared helpers for the incident store functions (not itself a function).
import { getStore } from '@netlify/blobs';

/** Same as the app's RETENTION_DAYS: closed incidents are deleted 14 days after closing. */
export const RETENTION_MS = 14 * 86400_000;

export const store = () => getStore({ name: 'ics-sync', consistency: 'strong' });

type CodeMap = { incidentId: string; purged?: string };
export async function codeEntry(code: string): Promise<CodeMap | null> {
  return (await store().get(`code/${code}`, { type: 'json' })) as CodeMap | null;
}
/** Incident id for a code, or null if unknown or deleted. */
export async function resolve(code: string): Promise<string | null> {
  const m = await codeEntry(code);
  return m && !m.purged ? m.incidentId : null;
}

/** Count a failed code lookup from this address; true once it has had too many this hour.
 *  Codes have ~90 billion combinations, so 30 misses an hour makes guessing hopeless. */
export const MISS_LIMIT = 30;
export async function tooManyMisses(req: Request): Promise<boolean> {
  const ip = req.headers.get('x-nf-client-connection-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
  const key = `rl/${Math.floor(Date.now() / 3600_000)}/${ip}`;
  const s = store();
  const n = Number((await s.get(key, { type: 'text' })) ?? 0) + 1;
  await s.set(key, String(n));
  return n > MISS_LIMIT;
}
/** Drop rate-limit counters from earlier hours. */
export async function purgeOldCounters() {
  const hour = String(Math.floor(Date.now() / 3600_000));
  const { blobs } = await store().list({ prefix: 'rl/' });
  for (const b of blobs) if (b.key.split('/')[1] !== hour) await store().delete(b.key);
}

type IncDoc = { recs: Record<string, { d: { closedAt?: string; code?: string } }> };
export const incidentInfo = (doc: IncDoc | null, incidentId: string) => doc?.recs[`incidents/${incidentId}`]?.d;
export const isExpired = (closedAt?: string) => !!closedAt && Date.parse(closedAt) + RETENTION_MS <= Date.now();

/** Delete everything held for an incident. The code is kept as a marker so devices can't re-upload it. */
export async function purgeIncident(incidentId: string, code?: string) {
  const s = store();
  const { blobs } = await s.list({ prefix: `file/${incidentId}/` });
  for (const b of blobs) await s.delete(b.key);
  await s.delete(`locks/${incidentId}`);
  await s.delete(`inc/${incidentId}`);
  if (code) await s.setJSON(`code/${code}`, { incidentId, purged: new Date().toISOString() });
}

/** Purge the incident if it was closed more than 14 days ago. Returns true if it was. */
export async function purgeIfExpired(incidentId: string, doc?: IncDoc | null): Promise<boolean> {
  const d = doc === undefined ? (await store().get(`inc/${incidentId}`, { type: 'json' })) as IncDoc | null : doc;
  const info = incidentInfo(d, incidentId);
  if (!isExpired(info?.closedAt)) return false;
  await purgeIncident(incidentId, info?.code ? String(info.code).toUpperCase() : undefined);
  return true;
}
