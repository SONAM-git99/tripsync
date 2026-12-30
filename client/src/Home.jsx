import { useState } from 'react';

export default function Home({ token, open }) {
  const [data, setData] = useState(null);
  const [json, setJson] = useState('');
  const [note, setNote] = useState('');

  async function call(path, body) {
    try {
      const res = await fetch('http://localhost:5000' + path, {
        method: body ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: body && JSON.stringify(body),
      });
      const d = await res.json();
      setNote(d.error || '');
      return res.ok ? d : null;
    } catch { setNote('Server not reachable'); }
  }
  async function upload() {
    let venues;
    try { venues = JSON.parse(json); } catch { return setNote('That is not valid JSON'); }
    const d = await call('/admin/venues', { venues });
    if (d) setNote(`Saved ${d.saved} venues`);
  }

  return (
    <section>
      <button onClick={async () => setData(await call('/dashboard'))}>Show my dashboard</button>
      {data && (
        <>
          {data.trips.map((t) => (
            <p key={t.id}>
              {t.destination} ({t.inviteCode}): {t.members} members, {t.activities} activities, {t.messages} messages, ₹{t.spent} spent{' '}
              <button onClick={() => open(t.id)}>Open</button>
            </p>
          ))}
          <p>Recommended for your group: {data.recommended.join(', ')}</p>
        </>
      )}
      <details>
        <summary>Admin: upload venues</summary>
        <textarea rows="5" cols="60" placeholder="Paste a JSON list of venues" value={json} onChange={(e) => setJson(e.target.value)} />
        <button onClick={upload}>Upload venues</button>
      </details>
      <p>{note}</p>
    </section>
  );
}
