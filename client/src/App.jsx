import Ask from './Ask';
import Board from './Board';
import Chat from './Chat';
import { useState } from 'react';

const API = 'http://localhost:5000';

export default function App() {
  const [token, setToken] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [destination, setDestination] = useState('');
  const [code, setCode] = useState('');
  const [trip, setTrip] = useState(null);
  const [error, setError] = useState('');

  async function post(path, body) {
    setError('');
    try {
      const res = await fetch(API + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      return data;
    } catch (e) {
      setError(e.message);
    }
  }

  async function signIn(path) {
    const data = await post(path, { email, password });
    if (data) setToken(data.token);
  }

  async function openTrip(path, body) {
    const data = await post(path, body);
    if (data) setTrip(data);
  }

  return (
    <main>
      <h1>TripSync</h1>
      {error && <p style={{ color: 'red' }}>{error}</p>}

      {!token ? (
        <>
          <input placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <input type="password" placeholder="Password (8+)" value={password} onChange={(e) => setPassword(e.target.value)} />
          <button onClick={() => signIn('/login')}>Login</button>
          <button onClick={() => signIn('/register')}>Register</button>
        </>
      ) : (
        <>
          <p>
            <input placeholder="Destination" value={destination} onChange={(e) => setDestination(e.target.value)} />
            <button onClick={() => openTrip('/trips', { destination })}>Create trip</button>
          </p>
          <p>
            <input placeholder="Invite code" value={code} onChange={(e) => setCode(e.target.value)} />
            <button onClick={() => openTrip('/trips/join', { inviteCode: code })}>Join trip</button>
          </p>
          {trip && (
  <h3>{trip.destination}: code {trip.inviteCode}, members {trip.members.length}</h3>
)}
{trip && <Board key={trip._id} token={token} tripId={trip._id} />}
{trip && <Chat key={`chat-${trip._id}`} token={token} tripId={trip._id} />}
{trip && <Ask key={`ask-${trip._id}`} token={token} tripId={trip._id} />}

        </>
      )}
    </main>
  );
}