import { useState } from 'react';

export default function Ask({ token, tripId }) {
  const [budget, setBudget] = useState('600');
  const [time, setTime] = useState('17:00');
  const [veg, setVeg] = useState(true);
  const [answer, setAnswer] = useState('');

  async function ask() {
    try {
      const res = await fetch(`http://localhost:5000/trips/${tripId}/ai/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ budget: Number(budget), time, diet: veg ? ['vegetarian'] : [], anchorId: 'v1' }),
      });
      const data = await res.json();
      setAnswer(data.answer || data.error);
    } catch {
      setAnswer('Server not reachable');
    }
  }

  return (
    <section>
      <h3>Food near Baga Beach Tour</h3>
      <label>Budget ₹ <input type="number" value={budget} onChange={(e) => setBudget(e.target.value)} /></label>
      <label> Time <input type="time" value={time} onChange={(e) => setTime(e.target.value)} /></label>
      <label> <input type="checkbox" checked={veg} onChange={(e) => setVeg(e.target.checked)} /> Vegetarian</label>
      <button onClick={ask}>Ask</button>
      <p>{answer}</p>
    </section>
  );
}