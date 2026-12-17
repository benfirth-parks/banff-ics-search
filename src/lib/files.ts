// IAP maps, photos and cover photos travel between devices as files next to
// the incident's records: the attachment record syncs like any other row
// (without its bytes), and the file is uploaded once to /api/file and fetched
// by every other device that doesn't have it yet. Files over MAX_BYTES stay
// on the device that added them (the function's request limit is 6 MB).
import { db, patch } from '../db/db';
import type { Attachment } from '../db/types';

export const MAX_BYTES = 5_500_000;
/** Same allow-list as netlify/functions/file.mts. */
export const ALLOWED_MIME = /^(image\/(png|jpe?g|gif|webp|heic|heif|avif)|application\/pdf)$/;
const url = (code: string, fileId: string) => `/api/file?code=${encodeURIComponent(code)}&id=${encodeURIComponent(fileId)}`;

/** Upload files this device added and hasn't shared yet. */
export async function uploadPending(incidentId: string, code: string) {
  const todo = await db.attachments.where('incidentId').equals(incidentId).filter((a) => !a.deleted && !!a.data && !a.uploaded).toArray();
  for (const a of todo) {
    if (a.data!.size > MAX_BYTES) continue;
    if (!a.shared) {
      const r = await fetch(url(code, a.fileId), { method: 'PUT', body: a.data, headers: { 'content-type': a.mime } });
      // Refused for what it is (type or size): keep it on this device and carry on.
      if (r.status === 415 || r.status === 413) { await db.attachments.update(a.id, { uploaded: 1 }); continue; }
      if (!r.ok) throw new Error(`Upload failed (${r.status})`);
      await patch<Attachment>('attachments', a.id, { shared: true });
    }
    await db.attachments.update(a.id, { uploaded: 1 });
  }
}

/** Fetch shared files this device doesn't have. */
export async function downloadMissing(incidentId: string, code: string) {
  const todo = await db.attachments.where('incidentId').equals(incidentId).filter((a) => !a.deleted && !a.data && !!a.shared).toArray();
  const got = new Map<string, Blob>();
  for (const a of todo) {
    let blob = got.get(a.fileId);
    if (!blob) {
      const r = await fetch(url(code, a.fileId));
      if (!r.ok) continue;
      blob = new Blob([await r.arrayBuffer()], { type: a.mime });
      got.set(a.fileId, blob);
    }
    await db.attachments.update(a.id, { data: blob, uploaded: 1 });
  }
}
