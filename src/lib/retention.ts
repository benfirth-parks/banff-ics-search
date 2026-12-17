// Incident close-out and the 14-day purge (kept apart from iap.ts so the app
// shell doesn't load the PDF libraries just to run the purge at start-up).
import { db, nowIso, patch } from '../db/db';
import type { Incident } from '../db/types';

export const RETENTION_DAYS = 14;
export const purgeDate = (closedAt: string) => new Date(new Date(closedAt).getTime() + RETENTION_DAYS * 86400_000);

export async function closeIncident(incident: Incident) {
  await patch<Incident>('incidents', incident.id, { closedAt: nowIso() });
}
export async function reopenIncident(incident: Incident) {
  await patch<Incident>('incidents', incident.id, { closedAt: undefined });
}

/** Delete every record of incidents closed more than RETENTION_DAYS ago. Runs at app start. */
export async function purgeExpiredIncidents() {
  const now = Date.now();
  const expired = (await db.incidents.toArray()).filter((i) => i.closedAt && purgeDate(i.closedAt).getTime() <= now);
  for (const inc of expired) {
    for (const t of db.tables) {
      if (t.name === 'incidents') continue;
      if (t.schema.indexes.some((ix) => ix.name === 'incidentId')) await t.where('incidentId').equals(inc.id).delete();
    }
    await db.incidents.delete(inc.id);
  }
  return expired.length;
}
