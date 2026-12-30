import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';

const rupees = (p) => '₹' + (p / 100).toFixed(2);

export default function Room({ user, tripId }) {
  const socket = useRef(null);
  const [data, setData] = useState(null);
  const [note, setNote] = useState('');
  const [f, setF] = useState({ title: '', day: 1, start: '10:00', end: '11:00', text: '', what: '', amount: '', question: '' });
  const [answer, setAnswer] = useState('');

  const act = (type, extra = {}) =>
    socket.current.emit('act', { tripId, type, ...extra }, (r) => setNote(r.error || ''));

  useEffect(() => {
    const s = io('http://localhost:5000', { auth: { token: user.token } });
    socket.current = s;
    s.on('connect', () => act('join'));
    s.on('connect_error', (e) => setNote(e.message));
    s.on('state', setData);
    return () => s.disconnect();
  }, [user.token, tripId]);

  const input = (name, placeholder, type = 'text') => (
    <input type={type} placeholder={placeholder} value={f[name]} onChange={(e) => setF({ ...f, [name]: e.target.value })} />
  );

  async function ask() {
    setAnswer('Thinking...');
    try {
      const res = await fetch(`http://localhost:5000/trips/${tripId}/ai/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${user.token}` },
        body: JSON.stringify({ question: f.question }),
      });
      const d = await res.json();
      setAnswer(d.answer || d.error);
    } catch { setAnswer('Server not reachable'); }
  }

  if (!data) return <p>{note || 'Loading...'}</p>;
  const { trip, names, items, messages, conflicts } = data;
  const spent = trip.expenses.reduce((a, e) => a + e.amount, 0);
  const mine = trip.expenses.flatMap((e) => e.shares);

  return (
    <>
      <h2>{trip.destination} (invite code {trip.inviteCode})</h2>
      <p style={{ color: 'crimson' }}>{note}</p>

      <h3>Members</h3>
      {trip.members.map((m) => (
        <p key={m.user}>
          {names[m.user]}: {m.role}, owes {rupees(mine.filter((s) => s.user === m.user).reduce((a, s) => a + s.amount, 0))}{' '}
          {m.role !== 'leader' && (
            <button onClick={() => act('role', { userId: m.user, role: m.role === 'viewer' ? 'planner' : 'viewer' })}>
              Make {m.role === 'viewer' ? 'planner' : 'viewer'}
            </button>
          )}
        </p>
      ))}

      <h3>Itinerary</h3>
      {conflicts.map((c) => <p key={c} style={{ color: 'darkorange' }}>{c}</p>)}
      <p>{input('title', 'Activity')}{input('day', 'Day', 'number')}{input('start', '', 'time')}{input('end', '', 'time')}
        <button onClick={() => act('add', { title: f.title, day: Number(f.day), start: f.start, end: f.end })}>Add</button></p>
      {items.map((i) => (
        <p key={i._id}>
          Day {i.day}, {i.start}-{i.end}: {i.title} {i.locked && '(locked)'}{' '}
          <button onClick={() => act('move', { itemId: i._id, version: i.version, day: i.day - 1 })}>Earlier day</button>
          <button onClick={() => act('move', { itemId: i._id, version: i.version, day: i.day + 1 })}>Later day</button>
          <button onClick={() => act('vote', { itemId: i._id })}>Vote ({i.votes.length})</button>
          <button onClick={() => act('lock', { itemId: i._id })}>{i.locked ? 'Unlock' : 'Lock'}</button>
        </p>
      ))}

      <h3>Budget</h3>
      <p>Spent {rupees(spent)} of ₹{trip.budget} {spent > trip.budget * 100 && <b> Over budget!</b>}</p>
      <p>{input('what', 'Expense')}{input('amount', 'Amount ₹', 'number')}
        <button onClick={() => act('expense', { title: f.what, amount: f.amount })}>Split equally</button></p>

      <h3>Chat</h3>
      {messages.map((m) => <p key={m._id}><b>{m.name}:</b> {m.text}</p>)}
      <p>{input('text', 'Message')}
        <button onClick={() => { act('chat', { text: f.text }); setF({ ...f, text: '' }); }}>Send</button></p>

      <h3>AI concierge: food near Baga Beach Tour</h3>
      <p>{input('question', 'Veg dinner under 600 at 7 pm')}<button onClick={ask}>Ask</button></p>
      <p>{answer}</p>
    </>
  );
}
