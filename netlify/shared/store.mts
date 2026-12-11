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
