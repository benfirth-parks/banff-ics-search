// Field-level merge shared by the browser and the sync function. Each synced
// record carries fieldTs: the time each top-level field was last changed. Two
// people editing different fields of the same record (for example the 202 and
// the 205, which both live on the op period) no longer overwrite each other:
// for every field the newest edit wins.
export type Rec = { id: string; updatedAt: string; fieldTs?: Record<string, string>; [k: string]: unknown };

const SKIP = new Set(['fieldTs', 'dirty', 'updatedAt']);

export function mergeRecords<T extends Rec>(a: T | undefined, b: T): T {
  if (!a) return b;
  const out: Rec = { id: b.id, updatedAt: a.updatedAt > b.updatedAt ? a.updatedAt : b.updatedAt };
  const ts: Record<string, string> = {};
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    if (SKIP.has(k)) continue;
    const ta = a.fieldTs?.[k] ?? a.updatedAt;
    const tb = b.fieldTs?.[k] ?? b.updatedAt;
    const win = tb >= ta ? b : a;
    if (k in win) out[k] = win[k];
    else if (k in (win === a ? b : a)) out[k] = (win === a ? b : a)[k];
    ts[k] = ta > tb ? ta : tb;
  }
  out.fieldTs = ts;
  return out as T;
}
