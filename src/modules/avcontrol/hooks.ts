// Shared by the Avalanche control tab and its Overview / Field summaries (kept
// out of AvControlPage so those don't pull the whole tab in).
import { useTable } from '../../lib/hooks';
import { patch, nowIso } from '../../db/db';
import type { OpPeriod } from '../../db/types';

/** Appends a line to the ICS 201 actions log for this period. */
export async function logAction(op: OpPeriod, action: string) {
  await patch<OpPeriod>('opPeriods', op.id, { actions: [...op.actions, { time: nowIso(), action }] });
}

export function useAvControl(incidentId: string, opPeriodId: string) {
  return useTable('avControl', incidentId, opPeriodId)[0];
}
