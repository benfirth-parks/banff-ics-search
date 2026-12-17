// IAP attachment files (maps, photos, cover photos) for the shared incident
// store. PUT uploads a file, GET fetches it. Access is by incident code, like
// /api/sync (and, like it, behind the Parks pass). Blobs key: file/<incidentId>/<fileId>.
// Only images and PDFs are accepted, and files are served with a locked-down
// content type and a sandboxing CSP, so nothing uploaded can run as a page of
// this site.
import type { Config } from '@netlify/functions';
import { resolve, store, tooManyMisses } from '../shared/store.mts';

const MAX = 5_800_000;
/** Types the IAP can hold. SVG is left out on purpose: it can carry script. */
export const ALLOWED_MIME = /^(image\/(png|jpe?g|gif|webp|heic|heif|avif)|application\/pdf)$/;

const safeHeaders = { 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox", 'cache-control': 'private, max-age=31536000, immutable' };

export default async (req: Request) => {
  const u = new URL(req.url);
  const code = (u.searchParams.get('code') ?? '').trim().toUpperCase();
  const id = u.searchParams.get('id') ?? '';
  if (!code || !/^[\w-]{8,64}$/.test(id)) return new Response('code and id required', { status: 400 });
  const incidentId = await resolve(code);
  if (!incidentId) return (await tooManyMisses(req)) ? new Response('Too many unknown codes', { status: 429 }) : new Response('Unknown incident', { status: 404 });
  const key = `file/${incidentId}/${id}`;
  const s = store();
  if (req.method === 'PUT') {
    const mime = (req.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
    if (!ALLOWED_MIME.test(mime)) return new Response('Only images (PNG, JPEG, GIF, WebP, HEIC) and PDFs can be shared', { status: 415 });
    const body = await req.arrayBuffer();
    if (body.byteLength > MAX) return new Response('File too large', { status: 413 });
    await s.set(key, body, { metadata: { mime } });
    return new Response('ok');
  }
  if (req.method === 'GET') {
    const got = await s.getWithMetadata(key, { type: 'arrayBuffer' });
    if (!got) return new Response('Not found', { status: 404 });
    const mime = String(got.metadata?.mime ?? '');
    // Anything stored before the allow-list is served as a download, never rendered.
    const ok = ALLOWED_MIME.test(mime);
    return new Response(got.data, { headers: { ...safeHeaders, 'content-type': ok ? mime : 'application/octet-stream', 'content-disposition': ok ? 'inline' : 'attachment' } });
  }
  return new Response('PUT or GET', { status: 405 });
};

export const config: Config = { path: '/api/file' };
