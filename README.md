# TripSync
Group trip planner (MERN, full-stack track).

## Run
1. `server/.env`: MONGO_URI, JWT_SECRET, GEMINI_API_KEY
2. `cd server && npm install && node server.js`
3. `cd client && npm install && npm run dev`, then open http://localhost:5173
4. Tests: `cd server && node --test`

## API
- POST /register, /login: {email, password}
- POST /trips: {destination, budget}; POST /trips/join: {inviteCode}
- POST /trips/:id/ai/ask: {question}
- Socket `act` {tripId, type}: join, chat, add, move, vote, lock, role, expense. Server sends `state`.

## Data
User, Trip (members, expenses in paise), Activity (version, lock, votes), Message.

## Basic or pending
- AI: the LLM only extracts limits; code picks from mock venues near one fixed anchor. Group diet and budget are not used.
- Voting is untimed. Splits are equal in the UI (weighted split is in code only).
- Pending: Refresh tokens, presence, reactions,
  typing indicator, moderation, performance measurements, permission and state-machine tests.
- GET /dashboard: trips and top 5 venues (simple score, not a hybrid model).
- POST /admin/venues: {venues:[...]}, only for ADMIN_EMAIL in server/.env.
