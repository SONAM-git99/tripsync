import { useState } from 'react';
import Room from './Room';
import Home from './Home';

export default function App() {
  const [user, setUser] = useState(null);
  const [tripId, setTripId] = useState('');
  const [f, setF] = useState({ email: '', password: '', destination: '', budget: '', inviteCode: '' });
  const [error, setError] = useState('');
  const input = (name, placeholder, type = 'text') => (
    <input type={type} placeholder={placeholder} value={f[name]} onChange={(e) => setF({ ...f, [name]: e.target.value })} />
  );
  async function post(path, body, done) {
    setError('');
    try {
      const res = await fetch('http://localhost:5000' + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${user?.token}` },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (res.ok) done(data); else setError(data.error);
    } catch { setError('Server not reachable'); }
  }
  return (
    <main>
      <h1>TripSync</h1>
      <p style={{ color: 'crimson' }}>{error}</p>
      {!user ? (
        <p>
          {input('email', 'Email')}{input('password', 'Password (8+)', 'password')}
          <button onClick={() => post('/login', f, setUser)}>Log in</button>
          <button onClick={() => post('/register', f, setUser)}>Register</button>
        </p>
      ) : (
        <>
          <p>{input('destination', 'Destination')}{input('budget', 'Group budget ₹', 'number')}
            <button onClick={() => post('/trips', f, (t) => setTripId(t._id))}>Create trip</button></p>
          <p>{input('inviteCode', 'Invite code')}
            <button onClick={() => post('/trips/join', f, (t) => setTripId(t._id))}>Join trip</button></p>
          <Home token={user.token} open={setTripId} />
          {tripId && <Room key={tripId} user={user} tripId={tripId} />}
        </>
      )}
    </main>
  );
}
