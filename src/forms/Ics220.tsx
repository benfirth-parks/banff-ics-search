import { FormFrame, Box, Text, RowTable } from '../components/ui';
import { opLabel } from '../lib/hooks';
import { defaultAirOps } from '../data/seed';
import type { AirOps, AirCraftRow } from '../db/types';
import type { FormProps } from './common';
import { PreparedBy } from './PreparedBy';

const craft: AirCraftRow = { reg: '', model: '', base: '', start: '', remarks: '' };
const craftCols = [
  { key: 'reg' as const, label: 'Reg.' }, { key: 'model' as const, label: 'Make / model' }, { key: 'base' as const, label: 'Base' },
  { key: 'start' as const, label: 'Start', width: '5rem' }, { key: 'remarks' as const, label: 'Remarks' },
];

export function Ics220({ incident, op, update }: FormProps) {
  const a: AirOps = op.air ?? defaultAirOps();
  const set = (c: Partial<AirOps>) => update({ air: { ...a, ...c } });
  const t = (k: keyof AirOps) => (v: string) => set({ [k]: v } as Partial<AirOps>);
  return (
    <FormFrame num="220" title="Air Operations Summary" incidentName={incident.name} opLabel={opLabel(op)}
      footer={<PreparedBy op={op} update={update} form="220" role="name and position" />}>
      <div className="cols2">
        <Box n="3" title="Remarks (safety notes, hazards, etc.)">
          <Text multiline rows={4} value={a.remarks} onCommit={t('remarks')} />
          <div className="cols2"><Text label="Sunrise" value={a.sunrise} onCommit={t('sunrise')} /><Text label="Sunset" value={a.sunset} onCommit={t('sunset')} /></div>
        </Box>
        <div>
          <Box n="4" title="Medivac aircraft"><Text value={a.medevac} onCommit={t('medevac')} /></Box>
          <Box n="5" title="NOTAM">
            <div className="cols2">
              <Text label="Radius (nm)" value={a.notamRadius} onCommit={t('notamRadius')} /><Text label="Altitude ASL" value={a.notamAltitude} onCommit={t('notamAltitude')} />
              <Text label="Centre latitude" value={a.notamLat} onCommit={t('notamLat')} /><Text label="Centre longitude" value={a.notamLon} onCommit={t('notamLon')} />
            </div>
          </Box>
        </div>
      </div>
      <div className="cols2">
        <Box n="6" title="Personnel">
          <RowTable rows={a.personnel} onChange={(personnel) => set({ personnel })} addLabel="Person" blank={{ role: '', name: '', phone: '' }}
            columns={[{ key: 'role', label: 'Position' }, { key: 'name', label: 'Name' }, { key: 'phone', label: 'Phone #' }]} />
        </Box>
        <Box n="7" title="Frequencies">
          <RowTable rows={a.frequencies} onChange={(frequencies) => set({ frequencies })} addLabel="Frequency" blank={{ func: '', am: '', fm: '' }}
            columns={[{ key: 'func', label: 'Function' }, { key: 'am', label: 'AM' }, { key: 'fm', label: 'FM' }]} />
        </Box>
      </div>
      <Box n="8" title="Fixed wing aircraft">
        <RowTable rows={a.fixedWing} onChange={(fixedWing) => set({ fixedWing })} addLabel="Fixed wing" blank={craft} columns={craftCols} />
      </Box>
      <Box n="9" title="Helicopters">
        <RowTable rows={a.helicopters} onChange={(helicopters) => set({ helicopters })} addLabel="Helicopter" blank={craft} columns={craftCols} />
      </Box>
    </FormFrame>
  );
}
