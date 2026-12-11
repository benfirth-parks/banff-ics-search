// IAP output: attachments, IC sign-off lock, combined PDF, close-out and 14-day purge.
import { PDFDocument } from 'pdf-lib';
import { toCanvas } from 'html-to-image';
import { db, uid, nowIso, patch } from '../db/db';
import type { Attachment, Incident, OpPeriod } from '../db/types';

export const RETENTION_DAYS = 14;
export const purgeDate = (closedAt: string) => new Date(new Date(closedAt).getTime() + RETENTION_DAYS * 86400_000);
export const iapTitle = (op: OpPeriod) => `Incident Action Plan - Operational Period ${op.number}`;

export async function addAttachment(op: OpPeriod, kind: Attachment['kind'], file: File) {
  if (kind === 'cover') {
    const old = await db.attachments.where('opPeriodId').equals(op.id).filter((a) => a.kind === 'cover').primaryKeys();
    await db.attachments.bulkDelete(old);
  }
  await db.attachments.add({
    id: uid(), incidentId: op.incidentId, opPeriodId: op.id, kind, name: file.name, mime: file.type || 'application/octet-stream',
    data: file, caption: file.name.replace(/\.[^.]+$/, ''), addedAt: nowIso(),
  });
}

/** IC approves the IAP: records who and when, and locks the period's forms. */
export async function finalizeIap(op: OpPeriod, icName: string) {
  await patch<OpPeriod>('opPeriods', op.id, { finalizedAt: nowIso(), finalizedBy: icName, approvedBy: icName });
}
export async function unlockIap(op: OpPeriod) {
  await patch<OpPeriod>('opPeriods', op.id, { finalizedAt: undefined, finalizedBy: undefined });
}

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

const PAGE_W = 612, PAGE_H = 792, MARGIN = 24; // US letter, points

/** Render DOM pages to images and append them, slicing tall pages across several PDF pages. */
async function addDomPage(pdf: PDFDocument, el: HTMLElement) {
  const canvas = await toCanvas(el, {
    pixelRatio: 2, backgroundColor: '#ffffff',
    filter: (n) => !(n instanceof HTMLElement && n.classList.contains('no-print')),
  });
  const w = PAGE_W - 2 * MARGIN, h = PAGE_H - 2 * MARGIN;
  const scale = w / canvas.width;
  const sliceH = Math.floor(h / scale);
  for (let y = 0; y < canvas.height; y += sliceH) {
    const part = document.createElement('canvas');
    part.width = canvas.width; part.height = Math.min(sliceH, canvas.height - y);
    part.getContext('2d')!.drawImage(canvas, 0, y, canvas.width, part.height, 0, 0, canvas.width, part.height);
    const img = await pdf.embedJpg(part.toDataURL('image/jpeg', 0.88));
    const page = pdf.addPage([PAGE_W, PAGE_H]);
    page.drawImage(img, { x: MARGIN, y: PAGE_H - MARGIN - part.height * scale, width: w, height: part.height * scale });
  }
}

/**
 * Build one PDF: cover and forms (from the on-screen IAP), then uploaded map PDFs,
 * then map, photo and sketch pages. `root` is the IAP page element.
 */
export async function buildIapPdf(root: HTMLElement, op: OpPeriod): Promise<Blob> {
  document.body.classList.add('pdf-mode');
  try {
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    const pdf = await PDFDocument.create();
    pdf.setTitle(iapTitle(op));
    const pages = (sel: string) => Array.from(root.querySelectorAll<HTMLElement>(sel));
    for (const el of pages('.iap-page[data-part="main"]')) await addDomPage(pdf, el);
    const atts = await db.attachments.where('opPeriodId').equals(op.id).sortBy('addedAt');
    for (const a of atts.filter((x) => x.mime === 'application/pdf')) {
      try {
        const src = await PDFDocument.load(await a.data.arrayBuffer(), { ignoreEncryption: true });
        for (const p of await pdf.copyPages(src, src.getPageIndices())) pdf.addPage(p);
      } catch { /* unreadable PDF: skipped, listed on the cover */ }
    }
    for (const el of pages('.iap-page[data-part="images"]')) await addDomPage(pdf, el);
    return new Blob([await pdf.save()], { type: 'application/pdf' });
  } finally {
    document.body.classList.remove('pdf-mode');
  }
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
