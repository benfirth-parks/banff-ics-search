import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, live } from '../db/db';
import { createIncident, deleteIncidentLocal, unsyncedCount } from '../lib/ops';
import { joinByCode } from '../lib/join';
import { ShareIncidentButton } from '../components/ShareIncident';
import { loadExercise, SCENARIOS } from '../data/scenario';
import { fmt, displayName } from '../components/ui';
import { PhoneIcon } from '../components/icons';
import type { IncidentType } from '../db/types';
import { AVC_SCENARIO, loadAvControlExercise } from '../modules/avcontrol/scenario';
import { RESCUE_SCENARIOS, loadRescueExercise } from '../modules/rescue/scenario';
import { AVY_SCENARIOS, loadAvalancheExercise } from '../avalanche/scenario';

const TYPE_LABEL: Record<string, string> = {
  'missing-person': 'Missing person search', 'avalanche-control': 'Avalanche control', 'large-rescue': 'Large rescue', avalanche: 'Large avalanche',
};

export function Home() {
  const nav = useNavigate();
  const incidents = live(useLiveQuery(() => db.incidents.orderBy('updatedAt').reverse().toArray()));
  const [code, setCode] = useState('');
  const [role, setRole] = useState<'command' | 'field'>('command');
  const [msg, setMsg] = useState('');
  const [form, setForm] = useState({ name: '', number: '', location: '', icName: '', type: 'missing-person' as IncidentType });
  const [scenario, setScenario] = useState('random');
  const go = (id: string) => nav(role === 'field' ? `/i/${id}/field` : `/i/${id}`);

  const join = async () => {
    if (!code.trim()) return;
    setMsg('Looking up code…');
    try { go(await joinByCode(code)); } catch (e) { setMsg((e as Error).message); }
  };

  return (
    <div className="home">
      <header className="home-head">
        <img src="/icon.svg" alt="" />
        <div>
          <h1>Banff ICS</h1>
          <p>ICS forms, operational periods, handovers and field check-ins for Visitor Safety incidents.</p>
          <div className="home-types"><span>Missing person search</span><span>Large rescue</span><span>Large avalanche</span><span>Avalanche control</span></div>
        </div>
      </header>
      {incidents.length > 0 && (
        <section className="card">
          <h2>Incidents on this device</h2>
          <ul className="incident-list">{incidents.map((i) => (
            <li key={i.id}>
              <div className="il-main">
                <div className="il-name">{i.exercise && <span className="tag">Exercise</span>} {displayName(i.name, i.exercise)}</div>
                <div className="il-meta">{TYPE_LABEL[i.type ?? 'missing-person'] ?? i.type} · Code <code>{i.code}</code> · Started {fmt(i.startedAt)}</div>
              </div>
              <div className="il-actions">
                <div className="il-open">
                  <Link className="button primary-link" to={`/i/${i.id}`}>Command post</Link>
                  <Link className="button" to={`/i/${i.id}/field`}><PhoneIcon /> Field</Link>
                </div>
                <ShareIncidentButton incident={i} className="button il-qr" label="QR code" />
                <button className="link danger il-del" onClick={async () => {
                  const n = await unsyncedCount(i.id);
                  const warn = n ? `\n\nWARNING: ${n} change${n === 1 ? ' has' : 's have'} not synced yet and will be lost.` : '';
                  if (confirm(`Delete "${displayName(i.name, i.exercise)}" from this device?\n\nThis only removes it here. Other devices and the shared copy keep it; join again with code ${i.code} to get it back.${warn}`)) await deleteIncidentLocal(i.id);
                }}>Delete from this device</button>
              </div>
            </li>
          ))}</ul>
        </section>
      )}
      <div className="home-grid">
        <section className="card">
          <h2>Join an incident</h2>
          <label className="field"><span>Incident code</span><input value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. ELK-4821-K7PQ" onKeyDown={(e) => e.key === 'Enter' && join()} /></label>
          <div className="segmented" role="radiogroup" aria-label="Join as">
            <label><input type="radio" name="role" checked={role === 'command'} onChange={() => setRole('command')} /> Command post</label>
            <label><input type="radio" name="role" checked={role === 'field'} onChange={() => setRole('field')} /> Field team (phone)</label>
          </div>
          <button className="primary" disabled={!code.trim()} onClick={join}>Join incident</button>
          {msg && <p className="muted">{msg}</p>}
        </section>
        <section className="card">
          <h2>Start a new incident</h2>
          <label className="field"><span>Incident type</span>
            <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as IncidentType })}>
              <option value="missing-person">Missing person search</option>
              <option value="avalanche-control">Avalanche control</option>
              <option value="large-rescue">Large rescue mission</option>
              <option value="avalanche">Large avalanche (multiple burials)</option>
            </select></label>
          <label className="field"><span>Incident name</span><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Overdue hiker, Lake Agnes" /></label>
          <label className="field"><span>Incident number</span><input value={form.number} onChange={(e) => setForm({ ...form, number: e.target.value })} /></label>
          <label className="field"><span>Location</span><input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} /></label>
          <label className="field"><span>Incident Commander</span><input value={form.icName} onChange={(e) => setForm({ ...form, icName: e.target.value })} /></label>
          <button className="primary" disabled={!form.name} onClick={async () => { const i = await createIncident(form); nav(`/i/${i.id}`); }}>Create incident</button>
          <hr />
          <label className="field"><span>Tabletop exercise (fictional, training only)</span>
            <select value={scenario} onChange={(e) => setScenario(e.target.value)}>
              <option value="random">Random scenario</option>
              <optgroup label="Missing person search">
                {SCENARIOS.map((s, i) => <option key={s.key} value={s.key}>{i + 1}. {s.title}</option>)}
              </optgroup>
              <optgroup label="Avalanche control">
                <option value={AVC_SCENARIO.key}>{AVC_SCENARIO.title}</option>
              </optgroup>
              <optgroup label="Large rescue mission">
                {RESCUE_SCENARIOS.map((s) => <option key={s.key} value={s.key}>{s.title}</option>)}
              </optgroup>
              <optgroup label="Large avalanche">
                {AVY_SCENARIOS.map((s) => <option key={s.key} value={s.key}>{s.title}</option>)}
              </optgroup>
            </select></label>
          <button onClick={async () => {
            const key = scenario === 'random' ? SCENARIOS[Math.floor(Math.random() * SCENARIOS.length)]!.key : scenario;
            if (RESCUE_SCENARIOS.some((r) => r.key === key)) { const i = await loadRescueExercise(); return nav(`/i/${i.id}/rescue`); }
            if (AVY_SCENARIOS.some((s) => s.key === key)) { const i = await loadAvalancheExercise(); return nav(`/i/${i.id}/avalanche`); }
            const i = key === AVC_SCENARIO.key ? await loadAvControlExercise() : await loadExercise(key); nav(`/i/${i.id}`);
          }}>Load tabletop exercise</button>
        </section>
      </div>
      <p className="muted center"><Link to="/reference">Reference data and templates</Link> · Incidents are shared between devices by their code · Training data only</p>
    </div>
  );
}
