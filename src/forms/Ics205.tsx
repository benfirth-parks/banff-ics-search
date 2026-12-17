import { FormFrame, Box, Text, RowTable } from '../components/ui';
import type { CommsRow } from '../db/types';
import { opLabel } from '../lib/hooks';
import type { FormProps } from './common';
import { PreparedBy } from './PreparedBy';
import { REPEATERS } from '../data/seed';

const blank: CommsRow = { zone: '', channel: '', func: '', name: '', assignment: '', rxFreq: '', rxTone: '', txFreq: '', txTone: '', mode: 'A', remarks: '' };

export function Ics205({ incident, op, update }: FormProps) {
  return (
    <FormFrame num="205" title="Incident Radio Communications Plan" incidentName={incident.name} opLabel={opLabel(op)}
      footer={<PreparedBy op={op} update={update} form="205" role="Communications Unit Leader" />}>
      <Box n="3" title="Basic radio channel use">
        <RowTable rows={op.comms} onChange={(comms) => update({ comms })} blank={blank} addLabel="Channel" columns={[
          { key: 'zone', label: 'Zone/Grp', width: '5rem' }, { key: 'channel', label: 'Ch #', width: '4rem' },
          { key: 'func', label: 'Function' }, { key: 'name', label: 'Channel name / talkgroup' }, { key: 'assignment', label: 'Assignment' },
          { key: 'rxFreq', label: 'RX freq' }, { key: 'rxTone', label: 'RX tone' }, { key: 'txFreq', label: 'TX freq' },
          { key: 'txTone', label: 'TX tone' }, { key: 'mode', label: 'Mode (A/D/M)', width: '5rem' }, { key: 'remarks', label: 'Remarks' },
        ]} />
      </Box>
      <div className="no-print row">
        <select value="" onChange={(e) => {
          const r = REPEATERS[Number(e.target.value)];
          if (r) update({ comms: [...op.comms, { ...blank, zone: 'Radio', channel: `Ch. ${r.channel}`, name: `${r.site} repeater (${r.net.toLowerCase()})`, func: '', rxFreq: r.rx, rxTone: r.tone, txFreq: r.tx, txTone: r.tone, remarks: 'Repeater' }] });
        }}>
          <option value="">+ Add a Banff repeater…</option>
          {REPEATERS.map((r, i) => <option key={i} value={i}>Ch. {r.channel} · {r.site} ({r.net}) · Rx {r.rx} / Tx {r.tx} · tone {r.tone}</option>)}
        </select>
        <span className="muted small-print">From the Banff Radio Repeaters map in the VS Tool Kit.</span>
      </div>
      <Box n="4" title="Special instructions"><Text multiline value={op.commsSpecialInstructions} onCommit={(v) => update({ commsSpecialInstructions: v })} /></Box>
    </FormFrame>
  );
}
