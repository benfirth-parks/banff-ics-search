// IAP output: attachments, IC sign-off lock, combined PDF, close-out and 14-day purge.
import { PDFDocument } from 'pdf-lib';
import { toCanvas } from 'html-to-image';
import { db, uid, nowIso, patch, save, softDelete } from '../db/db';
import type { Attachment, Incident, OpPeriod } from '../db/types';

export const RETENTION_DAYS = 14;
export const purgeDate = (closedAt: string) => new Date(new Date(closedAt).getTime() + RETENTION_DAYS * 86400_000);
export const iapTitle = (op: OpPeriod) => `Incident Action Plan - Operational Period ${op.number}`;

export async function addAttachment(op: OpPeriod, kind: Attachment['kind'], file: File) {
  if (kind === 'cover') {
    const old = await db.attachments.where('opPeriodId').equals(op.id).filter((a) => a.kind === 'cover' && !a.deleted).primaryKeys();
    for (const id of old) await softDelete('attachments', id);
  }
  const id = uid();
  await save<Attachment>('attachments', {
    id, fileId: id, incidentId: op.incidentId, opPeriodId: op.id, kind, name: file.name, mime: file.type || 'application/octet-stream',
    data: file, size: file.size, caption: file.name.replace(/\.[^.]+$/, ''), addedAt: nowIso(), updatedAt: '',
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
/**
 * Inputs never wrap, so long text in narrow table columns (the 205's assignment
 * and remarks, for example) was cut off in the PDF. For the capture, each text
 * field is swapped for a plain element holding its value, which wraps. Returns
 * a function that puts the fields back.
 */
function fieldsToText(root: HTMLElement): () => void {
  const swaps: [HTMLElement, HTMLElement][] = [];
  const fields = root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
    'input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=hidden]), textarea, select');
  for (const f of Array.from(fields)) {
    if (f.closest('.no-print') || f.offsetParent === null) continue;
    const span = document.createElement('div');
    span.className = 'pdf-val' + (f instanceof HTMLTextAreaElement ? ' multi' : '');
    span.textContent = f instanceof HTMLSelectElement ? (f.selectedOptions[0]?.text ?? '') : f.value;
    f.after(span); f.style.display = 'none';
    swaps.push([f, span]);
  }
  return () => { for (const [f, span] of swaps) { span.remove(); f.style.display = ''; } };
}

export async function buildIapPdf(root: HTMLElement, op: OpPeriod): Promise<Blob> {
  document.body.classList.add('pdf-mode');
  const restore = fieldsToText(root);
  try {
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    const pdf = await PDFDocument.create();
    pdf.setTitle(iapTitle(op));
    const pages = (sel: string) => Array.from(root.querySelectorAll<HTMLElement>(sel));
    for (const el of pages('.iap-page[data-part="main"]')) await addDomPage(pdf, el);
    const atts = (await db.attachments.where('opPeriodId').equals(op.id).sortBy('addedAt')).filter((a) => !a.deleted && a.data);
    for (const a of atts.filter((x) => x.mime === 'application/pdf')) {
      try {
        const src = await PDFDocument.load(await a.data!.arrayBuffer(), { ignoreEncryption: true });
        for (const p of await pdf.copyPages(src, src.getPageIndices())) pdf.addPage(p);
      } catch { /* unreadable PDF: skipped, listed on the cover */ }
    }
    for (const el of pages('.iap-page[data-part="images"]')) await addDomPage(pdf, el);
    return new Blob([await pdf.save()], { type: 'application/pdf' });
  } finally {
    restore();
    document.body.classList.remove('pdf-mode');
  }
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
