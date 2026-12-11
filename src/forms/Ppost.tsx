import { Link } from 'react-router-dom';
import { FormFrame, Box, Text, Check, StringList } from '../components/ui';
import { opLabel, useTable } from '../lib/hooks';
import { db, patch, save, uid } from '../db/db';
import type { Assignment, PlanObjective, Strategy, Tactic } from '../db/types';
import { newAssignment } from './Ics204';
import type { FormProps } from './common';

export const PRIORITIES = ['Life safety', 'Incident stabilization', 'Property / environment conservation'];
const CATEGORIES = ['Investigation', 'Containment', 'Search', 'Rescue', 'Safety', 'Other'];
const SMART = [['S', 'Specific'], ['M', 'Measurable'], ['A', 'Action oriented'], ['R', 'Realistic'], ['T', 'Time sensitive']] as const;

/** Suggested wording; people choose or type their own. */
const OBJECTIVE_HINTS: Record<string, string[]> = {
  Investigation: ['Complete the reporting party and family interviews by 0900.', 'Obtain the subject\'s medications and medical history through RCMP and family by 1000.', 'Check trailhead registers, vehicles and phone records by 1200.'],
  Containment: ['Staff all trailheads and key junctions out of the search area by 0800.', 'Set track traps and sign at exits by 1000.'],
  Search: ['Search all high-probability segments to POD 70% by 1700.', 'Complete hasty searches of trails and attractants by 1200.', 'Complete FLIR searches of high-probability areas at first light.'],
  Rescue: ['Package and evacuate the subject to definitive care by 1600.'],
  Safety: ['All teams out of avalanche terrain and back at the ICP by 1700.'],
  Other: [],
};
const STRATEGY_HINTS: Record<string, string[]> = {
  Investigation: ['Interview the reporting party and family', 'Contact RCMP for records and phone data', 'Check trailhead registers and vehicles', 'Review social media and trip plans'],
  Containment: ['Staff trailheads and junctions', 'Track traps and road blocks', 'Attraction: sound sweeps, lights at night'],
  Search: ['Hasty search of trails and attractants', 'Dog teams in high-probability areas', 'Aerial FLIR search (heli, RCMP or drone)', 'Grid search of high-probability segments', 'Boat search of lakeshore', 'Tracker to the last known point'],
  Rescue: ['Heli sling (HFRS) extraction', 'Ground carry-out', 'Technical rope rescue'],
  Safety: ['Avalanche hazard assessment before entry', 'Wildlife monitoring'],
  Other: [],
};

/** Objectives already typed on the 202 become the first planning objectives, so nothing is lost. */
function fromExisting(lines: string[]): PlanObjective[] {
  return lines.filter((l) => l.trim()).map((l) => {
    const m = /^(\w+):\s*(.*)$/.exec(l);
    const cat = m && CATEGORIES.includes(m[1]!) ? m[1]! : 'Other';
    return { id: uid(), category: cat, text: cat === 'Other' ? l : m![2]!, smart: [], strategies: [] };
  });
}

export function objectiveLines(plan: PlanObjective[]) {
  return plan.filter((o) => o.text.trim()).map((o) => (o.category && o.category !== 'Other' ? `${o.category}: ${o.text}` : o.text));
}

/** Guided planning (PPOST): Priorities, Problems, Objectives, Strategies, Tactics. Objectives fill the 202; tactics create 204s. */
export function Ppost({ incident, op, update }: FormProps) {
  const teams = useTable('teams', incident.id, op.id);
  const assignments = useTable('assignments', incident.id, op.id);
  const plan = op.plan ?? [];
  const setPlan = (p: PlanObjective[]) => update({ plan: p, objectives: objectiveLines(p) });
  const setObj = (i: number, c: Partial<PlanObjective>) => setPlan(plan.map((o, j) => (j === i ? { ...o, ...c } : o)));
  const setStrat = (i: number, si: number, c: Partial<Strategy>) =>
    setObj(i, { strategies: plan[i]!.strategies.map((s, j) => (j === si ? { ...s, ...c } : s)) });
  const setTac = (i: number, si: number, ti: number, c: Partial<Tactic>) =>
    setStrat(i, si, { tactics: plan[i]!.strategies[si]!.tactics.map((t, j) => (j === ti ? { ...t, ...c } : t)) });
  const pri = op.priorities ?? [];

  async function to204(p: PlanObjective[], i: number, si: number, ti: number): Promise<PlanObjective[]> {
    const o = p[i]!, s = o.strategies[si]!, t = s.tactics[ti]!;
    const work = [`Objective ${i + 1}${o.category ? ` (${o.category})` : ''}: ${o.text}`, `Strategy: ${s.text}`, `Tactic: ${t.task}`, t.who && !t.teamId ? `Resource: ${t.who}` : '']
      .filter(Boolean).join('\n');
    const existing = t.assignmentId ? await db.assignments.get(t.assignmentId) : undefined;
    if (existing && !existing.deleted) {
      await patch<Assignment>('assignments', existing.id, { work, teamId: t.teamId, segment: t.segment || existing.segment });
      return p;
    }
    const next = Math.max(0, ...assignments.map((a) => Number(a.number) || 0), ...(await db.assignments.where('opPeriodId').equals(op.id).toArray()).map((a) => Number(a.number) || 0)) + 1;
    const a = { ...newAssignment(incident.id, op.id, next), work, teamId: t.teamId, segment: t.segment, status: t.teamId ? 'assigned' as const : 'draft' as const };
    await save('assignments', a);
    return p.map((oo, j) => j !== i ? oo : { ...oo, strategies: oo.strategies.map((ss, k) => k !== si ? ss : { ...ss, tactics: ss.tactics.map((tt, m) => m !== ti ? tt : { ...tt, assignmentId: a.id }) }) });
  }
  async function one(i: number, si: number, ti: number) { setPlan(await to204(plan, i, si, ti)); }
  async function all() {
    let p = plan;
    for (const [i, o] of p.entries()) for (const [si, s] of o.strategies.entries()) for (const [ti, t] of s.tactics.entries()) if (t.task.trim()) p = await to204(p, i, si, ti);
    setPlan(p);
  }
  const linked = (t: Tactic) => assignments.find((a) => a.id === t.assignmentId);

  return (
    <FormFrame num="Planning" title="Guided planning: Priorities, Problems, Objectives, Strategies, Tactics" incidentName={incident.name} opLabel={opLabel(op)}>
      <Box n="1" title="Priorities">
        <p className="muted">Tick what drives this period, in order: life safety first.</p>
        <div className="chips">{PRIORITIES.map((p) => (
          <Check key={p} label={p} value={pri.includes(p)} onChange={(on) => update({ priorities: on ? [...pri, p] : pri.filter((x) => x !== p) })} />
        ))}</div>
      </Box>
      <Box n="2" title="Problems">
        <p className="muted">What problems must be solved this period? Good problems lead to good objectives. For example: subject overdue in remote terrain, no confirmed last known point, weather window closing at 1500.</p>
        <StringList items={op.problems ?? []} onChange={(problems) => update({ problems })} addLabel="Problem" />
      </Box>
      <Box n="3" title="Objectives, strategies and tactics">
        <p className="muted">Objective: what we will achieve (SMART). Strategy: how. Tactic: who does what, where and when. Objectives go onto the ICS 202; each tactic becomes an ICS 204 assignment.</p>
        {plan.map((o, i) => (
          <div key={o.id} className="ppost-obj">
            <div className="row">
              <b>Objective {i + 1}</b>
              <select value={o.category} onChange={(e) => setObj(i, { category: e.target.value })}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
              <select className="no-print" value="" onChange={(e) => e.target.value && setObj(i, { text: e.target.value })}>
                <option value="">Suggestions…</option>{(OBJECTIVE_HINTS[o.category] ?? []).map((h) => <option key={h}>{h}</option>)}
              </select>
              <button className="link danger" onClick={() => setPlan(plan.filter((_, j) => j !== i))}>Remove</button>
            </div>
            <Text multiline rows={2} value={o.text} onCommit={(text) => setObj(i, { text })} placeholder="e.g. Search segments A1 to A4 to POD 70% by 1700" />
            <div className="chips smart">{SMART.map(([k, label]) => (
              <Check key={k} label={label} value={o.smart.includes(k)} onChange={(on) => setObj(i, { smart: on ? [...o.smart, k] : o.smart.filter((x) => x !== k) })} />
            ))}{o.smart.length < 5 && <span className="muted small-print">Is it SMART? Tick each one it meets.</span>}</div>

            {o.strategies.map((s, si) => (
              <div key={s.id} className="ppost-strat">
                <div className="row">
                  <span>Strategy {i + 1}.{si + 1}</span>
                  <Text value={s.text} onCommit={(text) => setStrat(i, si, { text })} placeholder="How" list={`strat-${o.category}`} />
                  <button className="link danger" onClick={() => setObj(i, { strategies: o.strategies.filter((_, j) => j !== si) })}>Remove</button>
                </div>
                <div className="table-wrap"><table className="grid compact"><thead><tr><th>Who (team or resource)</th><th>Task: what, and by when</th><th>Where (segment)</th><th>ICS 204</th><th></th></tr></thead><tbody>
                  {s.tactics.map((t, ti) => {
                    const a = linked(t);
                    return (
                      <tr key={t.id}>
                        <td>
                          <select value={t.teamId ?? ''} onChange={(e) => setTac(i, si, ti, { teamId: e.target.value || undefined })}>
                            <option value="">Other resource…</option>{teams.map((tm) => <option key={tm.id} value={tm.id}>{tm.name} ({tm.type})</option>)}
                          </select>
                          {!t.teamId && <Text value={t.who} onCommit={(who) => setTac(i, si, ti, { who })} placeholder="e.g. RCMP MPP, CVSAR" />}
                        </td>
                        <td><Text multiline rows={1} value={t.task} onCommit={(task) => setTac(i, si, ti, { task })} placeholder="e.g. Hasty search Marvel Pass trail N to S, back by 1700" /></td>
                        <td><Text value={t.segment} onCommit={(segment) => setTac(i, si, ti, { segment })} /></td>
                        <td>{a ? <><Link to={`/i/${incident.id}/forms/204`}>#{a.number}</Link> <button className="link" onClick={() => one(i, si, ti)}>Update</button></>
                          : <button disabled={!t.task.trim()} onClick={() => one(i, si, ti)}>Create 204</button>}</td>
                        <td><button className="link danger" onClick={() => setStrat(i, si, { tactics: s.tactics.filter((_, j) => j !== ti) })}>✕</button></td>
                      </tr>
                    );
                  })}
                </tbody></table></div>
                <button onClick={() => setStrat(i, si, { tactics: [...s.tactics, { id: uid(), who: '', task: '', segment: '' }] })}>+ Tactic</button>
              </div>
            ))}
            <button onClick={() => setObj(i, { strategies: [...o.strategies, { id: uid(), text: '', tactics: [{ id: uid(), who: '', task: '', segment: '' }] }] })}>+ Strategy</button>
          </div>
        ))}
        {CATEGORIES.map((c) => <datalist key={c} id={`strat-${c}`}>{(STRATEGY_HINTS[c] ?? []).map((h) => <option key={h} value={h} />)}</datalist>)}
        <div className="row">
          <button onClick={() => setPlan([...(plan.length ? plan : fromExisting(op.objectives)), { id: uid(), category: incident.type === 'missing-person' ? 'Search' : 'Other', text: '', smart: [], strategies: [] }])}>+ Objective</button>
          {plan.some((o) => o.strategies.some((s) => s.tactics.some((t) => t.task.trim()))) && <button className="primary" onClick={all}>Create / update all 204s</button>}
        </div>
      </Box>
      <Box n="4" title="Next">
        <p>Fill positions on the <Link to={`/i/${incident.id}/forms/203`}>ICS 203</Link>, then arrange the <Link to={`/i/${incident.id}/forms/207`}>org chart (ICS 207)</Link>. Check the objectives on the <Link to={`/i/${incident.id}/forms/202`}>ICS 202</Link>.</p>
      </Box>
    </FormFrame>
  );
}


