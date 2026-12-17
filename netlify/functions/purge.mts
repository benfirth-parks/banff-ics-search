// Daily: delete the shared copy of every incident closed more than 14 days
// ago (devices delete their own copy at the same point, at app start).
import type { Config } from '@netlify/functions';
import { purgeIfExpired, purgeOldCounters, store } from '../shared/store.mts';

export default async () => {
  const { blobs } = await store().list({ prefix: 'inc/' });
  let n = 0;
  for (const b of blobs) if (await purgeIfExpired(b.key.slice(4))) n++;
  await purgeOldCounters();
  console.log(`purge: ${n} expired incident(s) deleted of ${blobs.length}`);
  return new Response(`purged ${n}`);
};

export const config: Config = { schedule: '@daily' };
