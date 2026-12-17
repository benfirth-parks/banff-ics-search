import { useEffect } from 'react';
import { NavLink, Outlet, useOutletContext, useParams, Link } from 'react-router-dom';
import type { Incident, OpPeriod } from '../db/types';
import { useIncident, useOp } from '../lib/hooks';
import { startSync, stopSync } from '../lib/sync';
import { SyncBadge } from '../components/SyncBadge';
import { ShareIncidentButton } from '../components/ShareIncident';
import { displayName, fmt } from '../components/ui';
import { purgeDate, reopenIncident } from '../lib/retention';
import { PhoneIcon } from '../components/icons';

export interface Ctx { incident: Incident; op: OpPeriod; update: (c: Partial<OpPeriod>) => void }
export const useCtx = () => useOutletContext<Ctx>();

export function useIncidentSync(incident?: Incident) {
  useEffect(() => {
    if (!incident) return;
    startSync(incident.id, incident.code);
    return () => stopSync();
  }, [incident?.id, incident?.code]);
}

export function IncidentLayout() {
  const { incidentId } = useParams();
  const incident = useIncident(incidentId);
  const { op, update } = useOp(incident);
  useIncidentSync(incident);
  const avc = incident?.type === 'avalanche-control';
  if (!incident || !op) return <div className="pad">Loading… <Link to="/">Home</Link></div>;
  return (
    <div className="layout">
      <div className="appbar no-print">
        {incident.exercise && <div className="exercise-strip">EXERCISE · TRAINING DATA ONLY</div>}
        {incident.closedAt && <div className="closed-strip">
          <b>Incident closed {fmt(incident.closedAt)}.</b> All of its data is deleted from this device on {fmt(purgeDate(incident.closedAt).toISOString())}. Download the IAP PDFs from Op periods before then.
          <button onClick={() => reopenIncident(incident)}>Reopen</button>
        </div>}
        <header className="topbar">
          <Link to="/" className="brand" title="All incidents"><img src="/icon.svg" alt="" /><span>ICS</span></Link>
          <div className="inc">
            <span className="inc-name" title={incident.name}>{displayName(incident.name, incident.exercise)}</span>
            <span className="inc-meta">Code <code>{incident.code}</code> · Op period {op.number} · ends {fmt(op.end)}</span>
          </div>
          <ShareIncidentButton incident={incident} label="QR" />
          <SyncBadge incident={incident} />
        </header>
        <nav className="tabs" aria-label="Incident sections">
          <NavLink end to="">Overview</NavLink>
          {incident.type === 'large-rescue' && <NavLink to="rescue">Rescue</NavLink>}
          {incident.type === 'avalanche' && <NavLink to="avalanche">Avalanche rescue</NavLink>}
          {avc && <NavLink to="avcontrol">Avalanche control</NavLink>}
          <NavLink to="forms">ICS forms</NavLink>
          <NavLink to="teams">Teams</NavLink>
          {!avc && <NavLink to="map">Search map</NavLink>}
          {!avc && <NavLink to="clues">Clues</NavLink>}
          {!avc && incident.type !== 'avalanche' && <NavLink to="subject">Subject</NavLink>}
          <NavLink to="periods">Op periods</NavLink>
          <NavLink to="reference">Reference</NavLink>
          <NavLink to="field" className="tab-field"><PhoneIcon /> Field view</NavLink>
        </nav>
      </div>
      <main className="pad"><Outlet context={{ incident, op, update } satisfies Ctx} /></main>
    </div>
  );
}
