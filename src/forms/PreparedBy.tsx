// "Prepared by" block for the ICS forms: one name and date/time per form (ICS
// Canada has a signature block on every form), kept in op.prepared[formKey].
// Falls back to the old shared op.preparedBy so earlier incidents still show it.
import { Text } from '../components/ui';
import { nowIso } from '../db/db';
import type { OpPeriod } from '../db/types';

const toLocal = (iso: string) => {
  if (!iso) return '';
  const d = new Date(iso); if (isNaN(d.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

export function PreparedBy({ op, update, form, role, label }: {
  op: OpPeriod; update: (c: Partial<OpPeriod>) => void; form: string; role?: string; label?: string;
}) {
  const legacy = form === '202-approved' ? op.approvedBy : label ? '' : op.preparedBy;
  const cur = op.prepared?.[form] ?? { name: legacy ?? '', at: '' };
  const set = (c: Partial<{ name: string; at: string }>) => update({ prepared: { ...(op.prepared ?? {}), [form]: { ...cur, ...c } } });
  return (
    <div className="cols2 prepared-by">
      <Text label={label ?? `Prepared by${role ? ` (${role})` : ''}`} value={cur.name} onCommit={(name) => set({ name, at: cur.at || (name ? nowIso() : '') })} />
      <Text label="Date / time" type="datetime-local" value={toLocal(cur.at)} onCommit={(v) => set({ at: v ? new Date(v).toISOString() : '' })} />
    </div>
  );
}
