import { useState } from 'react';

export default function Ask({ token, tripId }) {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');

  async function ask() {
    setAnswer('Thinking...');
    try {
      const res = await fetch(`http://localhost:5000/trips/${tripId}/ai/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ question: question.trim() }),
      });
      const data = await res.json();
      setAnswer(data.answer || data.error);
    } catch {
      setAnswer('Server not reachable');
    }
  }

  return (
    <section>
      <h3>AI Concierge: food near Baga Beach Tour</h3>
      <input size="50" placeholder="Veg dinner under 600 at 7 pm" value={question} onChange={(e) => setQuestion(e.target.value)} />
      <button onClick={ask}>Ask</button>
      <p>{answer}</p>
    </section>
  );
}