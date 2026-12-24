import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';

export default function Board({ token, tripId }) {
  const socket = useRef(null);
  const [items, setItems] = useState([]);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const save = (item) => setItems((list) => [...list.filter((i) => i._id !== item._id), item]);

  useEffect(() => {
    const s = io('http://localhost:5000', { auth: { token } });
    socket.current = s;
    s.on('connect', () => s.emit('join', { tripId }, (r) =>
      r.error ? setMessage(r.error) : setItems(r.items)));
    s.on('item', save);
    return () => s.disconnect();
  }, [token, tripId]);

  const send = (event, data) => socket.current.emit(event, { tripId, ...data }, (r) => {
    setMessage(r.error || '');
    if (r.item) save(r.item);
  });

  return (
    <section>
      <p>{message}</p>
      <input placeholder="Activity" value={title} onChange={(e) => setTitle(e.target.value)} />
      <button onClick={() => send('add', { title, day: 1 })}>Add</button>
      {[...items].sort((a, b) => a.day - b.day).map((i) => (
        <p key={i._id}>
          Day {i.day}: {i.title}{' '}
          <button onClick={() => send('move', { itemId: i._id, version: i.version, day: i.day - 1 })}>◀</button>
          <button onClick={() => send('move', { itemId: i._id, version: i.version, day: i.day + 1 })}>▶</button>
        </p>
      ))}
    </section>
  );
}