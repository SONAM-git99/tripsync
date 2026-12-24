import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';

export default function Chat({ token, tripId }) {
  const socket = useRef(null);
  const timer = useRef(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [typing, setTyping] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const s = io('http://localhost:5000', { auth: { token } });
    socket.current = s;
    s.on('connect', () => s.emit('chat:join', { tripId }, (r) =>
      r.error ? setError(r.error) : setMessages(r.messages)));
    s.on('chat:message', (m) => setMessages((list) => [...list, m]));
    s.on('typing', () => {
      setTyping(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setTyping(false), 1500);
    });
    return () => { clearTimeout(timer.current); s.disconnect(); };
  }, [token, tripId]);

  const send = () => socket.current.emit('chat:send', { tripId, text }, (r) => {
    setError(r.error || '');
    if (!r.error) setText('');
  });

  return (
    <section>
      <h3>Chat</h3>
      {messages.map((m) => <p key={m._id}><b>{m.name}:</b> {m.text}</p>)}
      <p>{typing ? 'Someone is typing...' : error}</p>
      <input placeholder="Message" value={text} onChange={(e) => {
        setText(e.target.value);
        socket.current.emit('typing', { tripId });
      }} />
      <button onClick={send}>Send</button>
    </section>
  );
}