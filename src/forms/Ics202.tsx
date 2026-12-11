import { FormFrame, Box, Text, Check, StringList, fmt } from '../components/ui';
import { usePickList, opLabel } from '../lib/hooks';
import type { FormProps } from './common';
import { Link } from 'react-router-dom';
import { PRIORITIES } from './Ppost';

const COMPONENTS = ['SIT', '202', '203', '204', '205', '205A', '206', '207', '208', '220', 'Map/chart', 'Photos / sketches', 'Weather forecast', 'Subject profile'];
const LABELS: Record<string, string> = { SIT: 'Situation Status' };

export function Ics202({ incident, op, update }: FormProps) {
  const picks = usePickList('objectives');
  return (
    <FormFrame num="202" title="Incident Objectives" incidentName={incident.name} opLabel={opLabel(op)}
      footer={<div className="cols2">
        <Text label="Prepared by (Planning Section Chief)" value={op.preparedBy} onCommit={(v) => update({ preparedBy: v })} />
        <Text label="Approved by (Incident Commander)" value={op.approvedBy} onCommit={(v) => update({ approvedBy: v })} />
      </div>}>
      <Box n="2" title="Operational period"><div className="ro">{fmt(op.start)} to {fmt(op.end)}</div></Box>
      <Box title="Incident priorities">
        <div className="chips">{PRIORITIES.map((p) => (
          <Check key={p} label={p} value={(op.priorities ?? []).includes(p)}
            onChange={(on) => update({ priorities: on ? [...(op.priorities ?? []), p] : (op.priorities ?? []).filter((x) => x !== p) })} />
        ))}</div>
      </Box>
      <Box n="3" title="Objectives">
        <p className="muted no-print">Write SMART objectives: Specific, Measurable, Action oriented, Realistic, Time sensitive. Search objectives usually fall under Investigation, Containment or Search.</p>
        {op.plan?.length
          ? <><ol>{op.objectives.map((o, i) => <li key={i}>{o}</li>)}</ol>
            <p className="muted no-print">These come from the guided planning step. <Link to={`/i/${incident.id}/forms/PLAN`}>Edit objectives, strategies and tactics</Link></p></>
          : <><StringList numbered items={op.objectives} picks={picks} onChange={(objectives) => update({ objectives })} addLabel="Objective" />
            <p className="muted no-print">Or use the <Link to={`/i/${incident.id}/forms/PLAN`}>guided planning step (PPOST)</Link>, which also builds the 204s.</p></>}
      </Box>
      <Box n="4" title="Operational period command emphasis"><Text multiline value={op.commandEmphasis} onCommit={(v) => update({ commandEmphasis: v })} /></Box>
      <Box title="General situational awareness"><Text multiline value={op.situationalAwareness} onCommit={(v) => update({ situationalAwareness: v })} /></Box>
      <Box title="Weather"><Text multiline rows={2} value={op.weather} onCommit={(v) => update({ weather: v })} /></Box>
      <Box n="5" title="Site safety plan required?">
        <Check label="Yes, a site safety plan is required" value={op.siteSafetyPlanRequired} onChange={(siteSafetyPlanRequired) => update({ siteSafetyPlanRequired })} />
        {op.siteSafetyPlanRequired && <Text label="Approved site safety plan(s) located at" value={op.siteSafetyPlanLocation} onCommit={(v) => update({ siteSafetyPlanLocation: v })} />}
      </Box>
      <Box n="6" title="Incident Action Plan (attached components)">
        <div className="chips">{COMPONENTS.map((c) => (
          <Check key={c} label={LABELS[c] ?? c} value={op.iapComponents.includes(c)}
            onChange={(on) => update({ iapComponents: on ? [...op.iapComponents, c] : op.iapComponents.filter((x) => x !== c) })} />
        ))}</div>
      </Box>
    </FormFrame>
  );
}
