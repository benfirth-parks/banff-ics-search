import { QrIcon } from './icons';
import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import qrcode from 'qrcode-generator';
import type { Incident } from '../db/types';
import { joinLink, type JoinRole } from '../lib/join';
import { displayName } from './ui';

/** QR code generated on the device (works offline): encodes a join link with the incident code. */
function qr(text: string) {
  const q = qrcode(0, 'M');
  q.addData(text);
  q.make();
  return q;
}

/** Draw a printable/shareable PNG: QR plus incident name and code underneath. */
async function qrPng(text: string, title: string, code: string, role: JoinRole): Promise<Blob> {
  const q = qr(text);
  const n = q.getModuleCount(), cell = 10, margin = 4 * cell, size = n * cell + margin * 2;
  const footer = 110;
  const c = document.createElement('canvas');
  c.width = size; c.height = size + footer;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#000';
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) g.fillRect(margin + k * cell, margin + r * cell, cell, cell);
  g.textAlign = 'center';
  g.font = 'bold 24px system-ui, sans-serif';
  g.fillText(title.length > 34 ? title.slice(0, 33) + '…' : title, size / 2, size + 20);
  g.font = 'bold 34px ui-monospace, monospace';
  g.fillText(code, size / 2, size + 62);
  g.font = '18px system-ui, sans-serif';
  g.fillText(role === 'field' ? 'Scan to join as field team' : 'Scan to join at command post', size / 2, size + 94);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Could not draw QR'))), 'image/png'));
}

export function ShareIncidentButton({ incident, className, label = 'Share / QR' }: { incident: Incident; className?: string; label?: string }) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className={className ?? 'share-btn'} onClick={() => setOpen(true)} title="Share this incident by QR code or link" aria-label="Share incident by QR code"><QrIcon /><span className="share-label"> {label}</span></button>
    {open && createPortal(<ShareIncidentDialog incident={incident} onClose={() => setOpen(false)} />, document.body)}
  </>;
}

export function ShareIncidentDialog({ incident, onClose }: { incident: Incident; onClose: () => void }) {
  const [role, setRole] = useState<JoinRole>('field');
  const [note, setNote] = useState('');
  const title = displayName(incident.name, incident.exercise);
  const link = joinLink(incident.code, role);
  const svg = useMemo(() => qr(link).createSvgTag({ cellSize: 6, margin: 4, scalable: true }), [link]);
  const fileName = `incident-${incident.code}-${role}-qr.png`;
  const text = `Join ${title} (code ${incident.code}) in Banff ICS${role === 'field' ? ' as a field team' : ''}: ${link}`;

  const flash = (m: string) => { setNote(m); setTimeout(() => setNote(''), 2500); };
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); flash('Link copied'); } catch { flash('Copy failed: select the link and copy it'); }
  };
  const download = async () => {
    const url = URL.createObjectURL(await qrPng(link, title, incident.code, role));
    const a = document.createElement('a'); a.href = url; a.download = fileName; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const share = async () => {
    try {
      const file = new File([await qrPng(link, title, incident.code, role)], fileName, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title, text });
      else await navigator.share({ title, text, url: link });
    } catch (e) { if ((e as Error).name !== 'AbortError') flash('Sharing failed'); }
  };
  const print = () => {
    const w = window.open('', '_blank');
    if (!w) return flash('Allow pop-ups to print');
    w.document.write(`<!doctype html><title>${fileName}</title><style>body{font-family:system-ui,sans-serif;text-align:center;padding:24px}svg{width:80mm;height:80mm}code{font-size:28px;font-weight:700}</style>
      <h2>${esc(title)}</h2>${svg}<p><code>${esc(incident.code)}</code></p><p>${role === 'field' ? 'Scan to join as a field team' : 'Scan to join at the command post'}</p><p style="font-size:12px;color:#555">${esc(link)}</p>
      <script>onload=()=>{print();}<\/script>`);
    w.document.close();
  };

  return (
    <div className="modal-backdrop no-print" onClick={onClose}>
      <div className="modal share-modal" role="dialog" aria-modal="true" aria-label="Share incident" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head"><h2>Share incident</h2><button type="button" className="ghost" onClick={onClose} aria-label="Close">✕</button></div>
        <div className="segmented" role="radiogroup" aria-label="Open as">
          <label><input type="radio" checked={role === 'field'} onChange={() => setRole('field')} /> Field team (phone)</label>
          <label><input type="radio" checked={role === 'command'} onChange={() => setRole('command')} /> Command post</label>
        </div>
        <div className="qr-box" dangerouslySetInnerHTML={{ __html: svg }} />
        <p className="center"><b>{title}</b><br />Code <code>{incident.code}</code></p>
        <p className="muted small-print center">Scan with the phone camera. The other device needs internet the first time it joins (and the Parks password if asked); after that it works offline.</p>
        <input className="share-link" readOnly value={link} onFocus={(e) => e.currentTarget.select()} aria-label="Join link" />
        <div className="share-actions">
          {'share' in navigator && <button type="button" className="primary" onClick={share}>Share…</button>}
          <button type="button" onClick={copy}>Copy link</button>
          <button type="button" onClick={download}>Download PNG</button>
          <button type="button" onClick={print}>Print</button>
        </div>
        {note && <p className="muted center">{note}</p>}
      </div>
    </div>
  );
}

const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);
