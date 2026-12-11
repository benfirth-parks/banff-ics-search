// Form locks. Starting to edit a form (clicking or typing in it) takes a lease
// on it from the server; other devices then see the form read-only with the
// holder's name. The lease is renewed every 15 s and lapses 45 s after the
// last renewal, so a phone that dies or drops signal never holds a form for
// long. It is released when the editor switches form or op period, leaves
// the page, hides the app, closes the tab, or stops typing for 5 minutes.
// Offline devices cannot take a lock: they may still edit, with a warning, and
// their changes merge field by field (newest edit wins) when they reconnect.
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, kickSync, setLocks, syncNow, type Lock } from './sync';
import { useSyncState } from './hooks';

const HEARTBEAT_MS = 15_000;
const POLL_MS = 5_000;
const IDLE_MS = 5 * 60_000;

const ls = {
  get: (k: string) => { try { return localStorage.getItem(k) ?? ''; } catch { return ''; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } },
};
export function deviceId() {
  let id = ls.get('device-id');
  if (!id) { id = crypto.randomUUID(); ls.set('device-id', id); }
  return id;
}
export const editorName = () => ls.get('field-name');
export const setEditorName = (v: string) => ls.set('field-name', v.trim());

export type FormLockState = {
  /** Someone else holds the form: show it read-only. */
  heldBy?: Lock;
  /** This device holds the lock. */
  mine: boolean;
  /** Editing without a lock (offline or server unreachable). */
  unlocked: boolean;
  onFocus: () => void;
  onActivity: () => void;
  takeOver: () => void;
};

export function useFormLock(incidentId: string, code: string, key: string): FormLockState {
  const me = deviceId();
  const { locks } = useSyncState();
  const [mine, setMine] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const mineRef = useRef(false);
  const busy = useRef(false);
  const lastActivity = useRef(Date.now());
  const held = locks[key];
  const heldBy = held && held.device !== me && held.until > Date.now() ? held : undefined;

  const heldRef = useRef<Lock | undefined>(undefined);
  heldRef.current = heldBy;

  const setMineBoth = (v: boolean) => { mineRef.current = v; setMine(v); };

  const request = useCallback(async (force = false) => {
    if (busy.current) return;
    if (!navigator.onLine) { setUnlocked(true); return; }
    busy.current = true;
    try {
      const r = await api<{ ok: boolean; lock?: Lock; locks: Record<string, Lock> }>({ op: 'lock', code, key, device: me, name: editorName() || 'Someone', force });
      setLocks(r.locks);
      setUnlocked(false);
      setMineBoth(r.ok);
      if (!r.ok && document.activeElement instanceof HTMLElement) document.activeElement.blur();
    } catch {
      // Server unreachable (or a brand-new incident not pushed yet): edit without a lock.
      setUnlocked(true);
    } finally { busy.current = false; }
  }, [code, key, me]);

  const release = useCallback((viaUnload = false) => {
    if (!mineRef.current) return;
    setMineBoth(false);
    const body = JSON.stringify({ op: 'unlock', code, key, device: me });
    if (viaUnload) { void fetch('/api/sync', { method: 'POST', body, keepalive: true, headers: { 'content-type': 'application/json' } }); return; }
    // Push this device's edits first so the next editor starts from them.
    void syncNow(incidentId, code).finally(() => api({ op: 'unlock', code, key, device: me }).then((r) => setLocks((r as { locks: Record<string, Lock> }).locks)).catch(() => {}));
  }, [code, key, me, incidentId]);

  // Release on switching form/op period (key change) and on leaving the page.
  useEffect(() => {
    setUnlocked(false);
    const onHide = () => { if (document.visibilityState === 'hidden') release(true); };
    const onUnload = () => release(true);
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onUnload);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onUnload);
      release();
    };
  }, [release]);

  // Heartbeat while holding; lock polling while not.
  useEffect(() => {
    const t = window.setInterval(async () => {
      if (!navigator.onLine || document.visibilityState === 'hidden') return;
      if (mineRef.current) {
        if (Date.now() - lastActivity.current > IDLE_MS) { release(); return; }
        await request();
        if (!mineRef.current) kickSync(); // someone took over
      } else {
        try {
          const r = await api<{ locks: Record<string, Lock> }>({ op: 'locks', code });
          const before = heldRef.current;
          setLocks(r.locks);
          const now = r.locks[key];
          // The other editor finished: fetch their changes right away.
          if (before && (!now || now.device !== before.device)) kickSync();
        } catch { /* offline: keep last known */ }
      }
    }, mineRef.current ? HEARTBEAT_MS : POLL_MS);
    return () => window.clearInterval(t);
  }, [code, key, mine, request, release]);

  return {
    heldBy: mine ? undefined : heldBy,
    mine,
    unlocked,
    onFocus: () => { lastActivity.current = Date.now(); if (!mineRef.current && !heldBy) void request(); },
    onActivity: () => { lastActivity.current = Date.now(); },
    takeOver: () => { lastActivity.current = Date.now(); void request(true); },
  };
}
