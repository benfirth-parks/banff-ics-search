// IAP attachment files (maps, photos, cover photos) for the shared incident
// store. PUT uploads a file, GET fetches it. Access is by incident code, like
// /api/sync. Blobs key: file/<incidentId>/<fileId>.
import type { Config } from '@netlify/functions';
import { resolve, store } from '../shared/store.mts';

const MAX = 5_800_000;

export default async (req: Request) => {
  const u = new URL(req.url);
  const code = (u.searchParams.get('code') ?? '').trim().toUpperCase();
  const id = u.searchParams.get('id') ?? '';
  if (!code || !/^[\w-]{8,64}$/.test(id)) return new Response('code and id required', { status: 400 });
  const incidentId = await resolve(code);
  if (!incidentId) return new Response('Unknown incident', { status: 404 });
  const key = `file/${incidentId}/${id}`;
  const s = store();
  if (req.method === 'PUT') {
    const body = await req.arrayBuffer();
    if (body.byteLength > MAX) return new Response('File too large', { status: 413 });
    await s.set(key, body, { metadata: { mime: req.headers.get('content-type') ?? 'application/octet-stream' } });
    return new Response('ok');
  }
  if (req.method === 'GET') {
    const got = await s.getWithMetadata(key, { type: 'arrayBuffer' });
    if (!got) return new Response('Not found', { status: 404 });
    return new Response(got.data, { headers: { 'content-type': String(got.metadata?.mime ?? 'application/octet-stream'), 'cache-control': 'private, max-age=31536000, immutable' } });
  }
  return new Response('PUT or GET', { status: 405 });
};

export const config: Config = { path: '/api/file' };
