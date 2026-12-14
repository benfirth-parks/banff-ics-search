import { db } from '../db/db';
import { joinRemote, syncNow } from './sync';

export type JoinRole = 'command' | 'field';

/** Link another device can open (or scan as a QR code) to join an incident by its code. */
export const joinLink = (code: string, role: JoinRole) =>
  `${location.origin}/#/join/${encodeURIComponent(code)}${role === 'field' ? '?as=field' : ''}`;

export const incidentPath = (id: string, role: JoinRole) => (role === 'field' ? `/i/${id}/field` : `/i/${id}`);

/** Find the incident locally, or pull it from the shared copy by code. Returns its id, or throws a readable message. */
export async function joinByCode(raw: string): Promise<string> {
  const c = raw.trim().toUpperCase();
  const local = await db.incidents.where('code').equals(c).first();
  if (local) return local.id;
  if (!navigator.onLine) throw new Error('You are offline. Join once while online; after that the incident works offline.');
  let id: string | null;
  try { id = await joinRemote(c); } catch (e) { throw new Error('Could not join: ' + (e as Error).message); }
  if (!id) throw new Error('No incident found with that code.');
  await db.meta.put({ key: `code:${id}`, value: c });
  await syncNow(id, c);
  return id;
}
