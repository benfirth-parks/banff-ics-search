import { useState } from 'react';
import { FormFrame } from '../components/ui';
import { orgPositions, defaultTeamLead, POSITIONS, type Position } from '../data/positions';
import { opLabel, useTable } from '../lib/hooks';
import { patch } from '../db/db';
import type { OrgSlot, Team } from '../db/types';
import type { FormProps } from './common';

type Drag = { kind: 'pos' | 'team'; key: string };

export function Ics207({ incident, op, update }: FormProps) {
  const teams = useTable('teams', incident.id, op.id);
  const [sel, setSel] = useState<Drag | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const locked = !!op.finalizedAt;
  const all = orgPositions(op.org);
  const byKey = new Map(all.map((p) => [p.key, p]));
  const filled = all.filter((p) => Boolean(op.org[p.key]?.name));
  const filledKeys = new Set(filled.map((p) => p.key));
  // Vacant positions are left off; anyone under one moves up to the nearest filled position above it.
  const filledAbove = (key: string | undefined, seen = new Set<string>()): string | undefined => {
    while (key && !seen.has(key)) {
      if (filledKeys.has(key)) return key;
      seen.add(key);
      key = byKey.get(key)?.parent;
    }
    return undefined;
  };
  const boss = new Map<string, string | undefined>(filled.map((p) => [p.key, filledAbove(p.parent, new Set([p.key]))]));
  const teamBoss = (t: Team) => filledAbove(t.reportsTo || defaultTeamLead(op.org));
  const roots = filled.filter((p) => !boss.get(p.key));
  const orphanTeams = teams.filter((t) => !teamBoss(t));

  const isUnder = (key: string, maybeBoss: string) => {
    for (let k: string | undefined = key, i = 0; k && i < 50; k = boss.get(k), i++) if (k === maybeBoss) return true;
    return false;
  };
  const setSlot = (key: string, c: Partial<OrgSlot>) => update({ org: { ...op.org, [key]: { ...op.org[key]!, ...c } } });
  /** Move the dragged box (and everything under it) to report to `target`. */
  const drop = (target: string) => {
    const d = sel; setSel(null); setOver(null);
    if (!d || locked) return;
    if (d.kind === 'team') { void patch<Team>('teams', d.key, { reportsTo: target }); return; }
    if (d.key === target || d.key === 'ic' || isUnder(target, d.key)) return;
    setSlot(d.key, { reportsTo: target });
  };
  const relabel = (p: Position) => {
    if (locked) return;
    const std = POSITIONS.find((x) => x.key === p.key);
    const v = prompt('Box title', p.title);
    if (v === null) return;
    setSlot(p.key, { title: v.trim() === std?.title ? undefined : v.trim() || undefined });
  };
  const resetLayout = () => {
    const org = Object.fromEntries(Object.entries(op.org).map(([k, v]) => [k, k.startsWith('x-') ? v : { ...v, reportsTo: undefined, title: undefined }]));
    update({ org });
    teams.filter((t) => t.reportsTo).forEach((t) => void patch<Team>('teams', t.id, { reportsTo: undefined }));
  };

  const dragProps = (d: Drag, target?: string) => locked ? {} : {
    draggable: true,
    onDragStart: (e: React.DragEvent) => { setSel(d); e.dataTransfer.setData('text/plain', d.key); e.dataTransfer.effectAllowed = 'move'; },
    onDragEnd: () => setOver(null),
    ...(target ? {
      onDragOver: (e: React.DragEvent) => { e.preventDefault(); setOver(target); },
      onDragLeave: () => setOver((o) => (o === target ? null : o)),
      onDrop: (e: React.DragEvent) => { e.preventDefault(); drop(target); },
    } : {}),
    // Tap to pick up, tap another box to drop (works on phones, where drag and drop does not).
    onClick: () => { if (!sel) setSel(d); else if (target && !(sel.kind === d.kind && sel.key === d.key)) drop(target); else setSel(null); },
  };
  const cls = (base: string, d: Drag, target?: string) =>
    base + (sel?.kind === d.kind && sel.key === d.key ? ' picked' : '') + (target && over === target ? ' drop' : '') + (sel && target && !(sel.kind === d.kind && sel.key === d.key) ? ' target' : '');

  const teamNode = (t: Team) => {
    const d: Drag = { kind: 'team', key: t.id };
    return (
      <li key={t.id}><div className={cls('org-node team', d)} {...dragProps(d)}>
        <div className="org-title">Strike team: {t.name} ({t.type})</div>
        <div className="org-name">{t.leader || 'Leader not set'}</div>
        {t.leaderCallSign && <div className="org-cs">{t.leaderCallSign}</div>}
      </div></li>
    );
  };
  const node = (p: Position): JSX.Element => {
    const kids = filled.filter((c) => boss.get(c.key) === p.key);
    const tms = teams.filter((t) => teamBoss(t) === p.key);
    const d: Drag = { kind: 'pos', key: p.key };
    return (
      <li key={p.key}>
        <div className={cls('org-node', d, p.key)} {...dragProps(d, p.key)}>
          <div className="org-title" onDoubleClick={(e) => { e.stopPropagation(); relabel(p); }}>{p.title}</div>
          <div className="org-name">{op.org[p.key]?.name}</div>
          {op.org[p.key]?.callSign && <div className="org-cs">{op.org[p.key]!.callSign}</div>}
        </div>
        {(kids.length > 0 || tms.length > 0) && <ul>{kids.map(node)}{tms.map(teamNode)}</ul>}
      </li>
    );
  };
  return (
    <FormFrame num="207" title="Incident Organization Chart" incidentName={incident.name} opLabel={opLabel(op)}>
      <div className="no-print row">
        <span className="muted">{locked ? 'This IAP is approved and locked.' : sel
          ? 'Now tap the box it should report to (or tap it again to cancel).'
          : 'Drag a box onto the box it reports to (or tap one, then tap its new boss). Double-click a title to rename it. Fill names on the ICS 203.'}</span>
        {!locked && <button onClick={resetLayout}>Reset layout</button>}
      </div>
      {roots.length + orphanTeams.length === 0
        ? <p className="muted">No positions filled yet. Fill them on the ICS 203.</p>
        : <div className="org-chart"><ul>{roots.map(node)}{orphanTeams.map(teamNode)}</ul></div>}
    </FormFrame>
  );
}
