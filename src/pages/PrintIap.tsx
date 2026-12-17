import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { useIncident, useOp } from '../lib/hooks';
import { FORMS, formLabel } from '../forms';
import { db, live, patch, softDelete } from '../db/db';
import { MAX_BYTES } from '../lib/files';
import type { Attachment } from '../db/types';
import { addAttachment, buildIapPdf, downloadBlob, finalizeIap, iapTitle, unlockIap } from '../lib/iap';
import { fmt } from '../components/ui';
import { useIncidentSync } from './IncidentLayout';

const KINDS: { value: Attachment['kind']; label: string }[] = [
  { value: 'map', label: 'Map (CalTopo PDF or image)' }, { value: 'photo', label: 'Photo' },
  { value: 'sketch', label: 'Sketch' }, { value: 'cover', label: 'Cover photo' },
];

/** The Incident Action Plan for one op period: attachments, IC approval, and one combined PDF. */
export function PrintIap() {
  const { incidentId } = useParams();
  const [q] = useSearchParams();
  const incident = useIncident(incidentId);
  const { op, update } = useOp(incident, q.get('op') ?? undefined);
  useIncidentSync(incident);
  const atts = live(useLiveQuery(() => (op ? db.attachments.where('opPeriodId').equals(op.id).sortBy('addedAt') : []), [op?.id]));
  const urls = useMemo(() => new Map(atts.filter((a) => a.data).map((a) => [a.id, URL.createObjectURL(a.data!)])), [atts]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);
  const root = useRef<HTMLDivElement>(null);
  const [kind, setKind] = useState<Attachment['kind']>('map');
  const [busy, setBusy] = useState('');
  const [approver, setApprover] = useState('');
  const [pdf, setPdf] = useState<File | null>(null);

  if (!incident || !op) return <div className="pad">Loading…</div>;
  const forms = FORMS.filter((f) => f.iap && op.iapComponents.includes(f.num));
  const locked = !!op.finalizedAt;
  const cover = atts.find((a) => a.kind === 'cover' && a.data);
  const pdfMaps = atts.filter((a) => a.kind !== 'cover' && a.data && a.mime === 'application/pdf');
  const images = atts.filter((a) => a.kind !== 'cover' && a.data && a.mime.startsWith('image/'));
  const fileName = `${iapTitle(op)}.pdf`;
  const ic = op.org.ic?.name ?? '';

  async function makePdf() {
    setBusy('Building PDF…');
    try {
      const blob = await buildIapPdf(root.current!, op!);
      const file = new File([blob], fileName, { type: 'application/pdf' });
      setPdf(file);
      downloadBlob(blob, fileName);
    } catch (e) {
      alert(`Could not build the PDF: ${(e as Error).message}`);
    } finally { setBusy(''); }
  }
  const canShare = !!pdf && typeof navigator.canShare === 'function' && navigator.canShare({ files: [pdf] });

  return (
    <div className="print-iap">
      <div className="no-print pad iap-tools">
        <div className="row">
          <button className="primary" disabled={!!busy} onClick={makePdf}>{busy || 'Download IAP PDF'}</button>
          {canShare && <button onClick={() => navigator.share({ files: [pdf!], title: fileName }).catch(() => {})}>Share / email PDF</button>}
          <button onClick={() => window.print()}>Print</button>
          <span className="muted">Includes the components ticked on ICS 202, then maps, photos and sketches. Print here leaves out uploaded PDF maps; the PDF download has them.</span>
        </div>

        <section className={'card iap-approval' + (locked ? ' ok' : '')}>
          {locked ? <>
            <b>Approved by {op.finalizedBy} (Incident Commander), {fmt(op.finalizedAt)}.</b> This IAP is locked.
            <button onClick={() => { if (confirm('Unlock this IAP for changes? The IC will need to approve it again.')) void unlockIap(op); }}>Unlock</button>
          </> : <>
            <b>IC approval</b>
            <input placeholder="Incident Commander name" value={approver || ic} onChange={(e) => setApprover(e.target.value)} />
            <button className="primary" disabled={!(approver || ic).trim()} onClick={() => finalizeIap(op, (approver || ic).trim())}>Approve and lock IAP</button>
            <span className="muted">Locking makes this period's forms read-only.</span>
          </>}
        </section>

        <section className="card">
          <h3>Maps, photos and sketches</h3>
          {!locked && <div className="row">
            <select value={kind} onChange={(e) => setKind(e.target.value as Attachment['kind'])}>{KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}</select>
            <input type="file" multiple accept="application/pdf,image/*" onChange={async (e) => {
              for (const f of Array.from(e.target.files ?? [])) { try { await addAttachment(op, kind, f); } catch (err) { alert((err as Error).message); } }
              e.target.value = '';
            }} />
          </div>}
          {atts.length === 0 ? <p className="muted">Nothing attached yet. Export the incident map from CalTopo as a PDF and add it here.</p> : (
            <div className="table-wrap"><table className="grid"><thead><tr><th>Type</th><th>File</th><th>Caption</th><th></th></tr></thead><tbody>
              {atts.map((a) => <tr key={a.id}>
                <td>{KINDS.find((k) => k.value === a.kind)?.label.split(' (')[0]}</td>
                <td>{a.data ? <a href={urls.get(a.id)} target="_blank" rel="noreferrer">{a.name}</a>
                  : <>{a.name} <span className="muted small-print">{a.shared ? '(downloading…)' : (a.size ?? 0) > MAX_BYTES ? '(too large to share: only on the device that added it)' : '(waiting for the device that added it to sync)'}</span></>}
                  {a.data && !a.shared && a.data.size > MAX_BYTES && <span className="muted small-print"> (over 5.5 MB: not shared with other devices)</span>}</td>
                <td><input disabled={locked} defaultValue={a.caption} onBlur={(e) => patch<Attachment>('attachments', a.id, { caption: e.target.value })} /></td>
                <td>{!locked && <button className="danger" onClick={() => softDelete('attachments', a.id)}>Remove</button>}</td>
              </tr>)}
            </tbody></table></div>
          )}
        </section>
      </div>

      <div ref={root}>
        <section className="form-sheet cover iap-page" data-part="main">
          <h1>{iapTitle(op)}</h1>
          <h2>{incident.name} {incident.number && `· ${incident.number}`}</h2>
          <p>{new Date(op.start).toLocaleString('en-CA', { hour12: false })} to {new Date(op.end).toLocaleString('en-CA', { hour12: false })}</p>
          {cover && <img className="cover-photo" src={urls.get(cover.id)} alt={cover.caption} />}
          <p>Contents: {[...forms.map(formLabel), ...pdfMaps.map((a) => a.caption || a.name), ...images.map((a) => a.caption || a.name)].join(', ')}</p>
          <p>{op.finalizedAt ? `Approved by Incident Commander ${op.finalizedBy}, ${fmt(op.finalizedAt)}` : 'DRAFT: not yet approved by the Incident Commander'}</p>
          {incident.exercise && <p><b>EXERCISE · TRAINING DATA ONLY</b></p>}
        </section>
        <fieldset className="lock" disabled={locked}>
          {forms.map((F) => <div key={F.num} className="page-break iap-page" data-part="main"><F.Component incident={incident} op={op} update={update} /></div>)}
        </fieldset>
        {images.map((a) => (
          <section key={a.id} className="form-sheet page-break iap-page iap-image" data-part="images">
            <h3>{a.caption || a.name}</h3>
            <img src={urls.get(a.id)} alt={a.caption} />
          </section>
        ))}
      </div>
    </div>
  );
}
