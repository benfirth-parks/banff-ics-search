import { FormFrame, Box, Text } from '../components/ui';
import { opLabel } from '../lib/hooks';
import type { SitStat as S } from '../db/types';
import type { FormProps } from './common';

const blank: S = { summary: '', actions: '', evidence: '', forecast: '', contacts: '', photos: '' };

/** Banff VS "Situation Status" sheet: the first page of the IAP. */
export function SitStat({ incident, op, update }: FormProps) {
  const s = { ...blank, summary: incident.situationSummary ?? '', forecast: op.weather ?? '', ...op.sitStat };
  const set = (k: keyof S) => (v: string) => update({ sitStat: { ...s, [k]: v } });
  return (
    <FormFrame num="Situation Status" title={`${incident.name} Situation Status`} incidentName={incident.name} opLabel={opLabel(op)}>
      <Box title="Summary of incident"><Text multiline rows={4} value={s.summary} onCommit={set('summary')} /></Box>
      <Box title="Actions taken so far"><Text multiline rows={4} value={s.actions} onCommit={set('actions')} /></Box>
      <Box title="Evidence found"><Text multiline rows={3} value={s.evidence} onCommit={set('evidence')} /></Box>
      <Box title="Weather forecast"><Text multiline rows={2} value={s.forecast} onCommit={set('forecast')} /></Box>
      <Box title="Key contacts (e.g. RP, family)"><Text multiline rows={3} value={s.contacts} onCommit={set('contacts')} /></Box>
      <Box title="Photos / maps"><Text multiline rows={2} placeholder="CalTopo map link, photos and sketches attached to this IAP" value={s.photos || incident.caltopoUrl || ''} onCommit={set('photos')} /></Box>
    </FormFrame>
  );
}
