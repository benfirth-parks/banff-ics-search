import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { incidentPath, joinByCode, type JoinRole } from '../lib/join';

/** Opened from a scanned incident QR code: joins the incident by code, then opens it. */
export function JoinPage() {
  const { code = '' } = useParams();
  const [params] = useSearchParams();
  const role: JoinRole = params.get('as') === 'field' ? 'field' : 'command';
  const nav = useNavigate();
  const [msg, setMsg] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setMsg('');
    joinByCode(code)
      .then((id) => live && nav(incidentPath(id, role), { replace: true }))
      .catch((e: Error) => live && setMsg(e.message));
    return () => { live = false; };
  }, [code, role, attempt, nav]);

  return (
    <div className="home">
      <section className="card join-card">
        <h2>Joining incident <code>{code.toUpperCase()}</code></h2>
        <p className="muted">{role === 'field' ? 'Opening the field team (phone) view.' : 'Opening the command post view.'}</p>
        {msg ? <>
          <p>{msg}</p>
          <button className="primary" onClick={() => setAttempt((n) => n + 1)}>Try again</button> <Link className="button" to="/">Home</Link>
        </> : <p>Loading the incident…</p>}
      </section>
    </div>
  );
}
