// Patient summary table, shared by the Rescue tab and the Overview card (kept
// out of RescuePage so the Overview doesn't pull the whole rescue module in).
import type { Patient } from './types';
import { Status } from '../../components/ui';

export const triageClass = (t: string) => 'triage t-' + t.toLowerCase();

export function PatientBoard({ patients }: { patients: Patient[] }) {
  return (
    <div className="table-wrap"><table className="grid compact"><thead><tr><th>Pt</th><th>Triage</th><th>Status</th><th>Location</th><th>Evac</th><th>Destination</th></tr></thead>
      <tbody>{patients.map((p) => (
        <tr key={p.id}><td><b>{p.label}</b> {p.name}</td><td><span className={triageClass(p.triage)}>{p.triage}</span></td><td><Status s={p.status} /></td>
          <td>{p.location}</td><td>{p.evacMethod}</td><td>{p.destination}</td></tr>
      ))}</tbody></table></div>
  );
}

