import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useCtx } from './IncidentLayout';
import { useOp, useOpPeriods } from '../lib/hooks';
import { FORMS, formLabel } from '../forms';
import { editorName, setEditorName, useFormLock } from '../lib/locks';
import { fmtTime } from '../components/ui';

export function FormsPage() {
  const { incident, op: currentOp } = useCtx();
  const { form = '201' } = useParams();
  const nav = useNavigate();
  const periods = useOpPeriods(incident.id);
  const [opId, setOpId] = useState(currentOp.id);
  const { op, update } = useOp(incident, opId);
  const F = FORMS.find((f) => f.num === form) ?? FORMS[0];
  const lock = useFormLock(incident.id, incident.code, `${opId}:${F.num}`);
  const [name, setName] = useState(editorName());
  const [askName, setAskName] = useState(!editorName());
  if (!op) return null;
  const readOnly = !!op.finalizedAt || !!lock.heldBy;
  return (
    <div>
      <div className="row no-print toolbar">
        <div className="subtabs">{FORMS.map((f) => (
          <button key={f.num} className={f.num === F.num ? 'on' : ''} onClick={() => nav(`/i/${incident.id}/forms/${f.num}`)} title={f.title}>{formLabel(f)}</button>
        ))}</div>
        <select value={opId} onChange={(e) => setOpId(e.target.value)}>
          {periods.map((p) => <option key={p.id} value={p.id}>Op period {p.number}{p.id === currentOp.id ? ' (current)' : ` (${p.status})`}</option>)}
        </select>
        <button onClick={() => window.print()}>Print this form</button>
        <Link className="button" to={`/i/${incident.id}/print?op=${op.id}`} target="_blank">IAP: attach, approve, PDF</Link>
      </div>
      {op.id !== currentOp.id && <p className="notice no-print">You are viewing a past operational period. Edits are still allowed.</p>}
      {op.finalizedAt && <p className="notice locked-note">Approved by {op.finalizedBy} and locked. Unlock it from the IAP page to make changes.</p>}
      {!op.finalizedAt && <div className="no-print form-lock-bar">
        {lock.heldBy ? <p className="notice locked-note">
          <b>{lock.heldBy.name} is editing this form</b> (since {fmtTime(lock.heldBy.since)}). It is read-only for you until they close it or switch away.{' '}
          <button onClick={() => { if (confirm(`Take over editing from ${lock.heldBy!.name}? Only do this if they have left the form open by mistake.`)) lock.takeOver(); }}>Take over</button>
        </p>
        : lock.unlocked ? <p className="notice">Offline: this form can't be locked, so someone else may be editing it too. Your changes are saved on this device and merge when you reconnect; if two people change the same field, the later edit wins.</p>
        : lock.mine ? <p className="muted small-print">You are editing this form. Others see it read-only until you close it or switch away.</p>
        : null}
        {askName && !lock.heldBy && <label className="small-print">Your name (shown to others when you edit a form) <input value={name} onChange={(e) => setName(e.target.value)} onBlur={() => { setEditorName(name); if (name.trim()) setAskName(false); }} placeholder="e.g. J. Smith" /></label>}
      </div>}
      <fieldset className="lock" disabled={readOnly} onFocus={readOnly ? undefined : lock.onFocus} onInput={lock.onActivity}><F.Component incident={incident} op={op} update={update} /></fieldset>
    </div>
  );
}
