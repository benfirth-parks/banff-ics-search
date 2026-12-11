import { ATLAS_PATHS, ATLAS_PLACES, atlasPath, atlasSummary } from '../data/avalancheAtlas';

/** Pick-list of every path in the BYK avalanche atlas, for <input list="atlas-paths">. */
export function AtlasDatalists() {
  return (
    <>
      <datalist id="atlas-paths">{ATLAS_PATHS.map((p) => <option key={p.name} value={p.name} label={`${p.region} · ${p.area}`} />)}</datalist>
      <datalist id="atlas-gates">{ATLAS_PLACES.filter((p) => p.kind === 'Closure gate').map((p) => <option key={p.name} value={p.name} />)}</datalist>
    </>
  );
}

/** One-line atlas facts under a path input, when the name matches the atlas. */
export function AtlasHint({ name, events }: { name: string | undefined; events?: boolean }) {
  const p = atlasPath(name);
  if (!p) return null;
  return (
    <span className="muted small atlas-hint" title={[p.comments, p.events].filter(Boolean).join('\n')}>
      {atlasSummary(p)}
      {events && p.comments && <><br />{p.comments}</>}
      {events && p.events && <><br /><b>Notable:</b> {p.events}</>}
    </span>
  );
}
