require('dotenv').config();
const express = require('express'), mongoose = require('mongoose'), bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken'), cors = require('cors'), crypto = require('crypto');
const { Server } = require('socket.io');
const { GoogleGenAI } = require('@google/genai');
const { suggest } = require('./concierge');
const { split, toPaise, overlaps } = require('./money');

const ORIGIN = 'http://localhost:5173';
const app = express();
app.use(cors({ origin: ORIGIN }), express.json());
const Id = mongoose.Schema.Types.ObjectId;
const User = mongoose.model('User', new mongoose.Schema({
  email: { type: String, unique: true, required: true }, password: String,
}));
const Trip = mongoose.model('Trip', new mongoose.Schema({
  destination: { type: String, required: true }, inviteCode: { type: String, unique: true },
  budget: { type: Number, default: 0 },
  members: [{ _id: false, user: { type: Id, ref: 'User' }, role: String }],
  expenses: [{ title: String, amount: Number, shares: [{ _id: false, user: String, amount: Number }] }],
}));
const Activity = mongoose.model('Activity', new mongoose.Schema({
  trip: { type: Id, index: true }, title: { type: String, required: true, maxlength: 100 },
  day: { type: Number, min: 1, max: 30 }, start: String, end: String,
  locked: { type: Boolean, default: false }, votes: [String], version: { type: Number, default: 1 },
}));
const Message = mongoose.model('Message', new mongoose.Schema({
  trip: Id, name: String, text: { type: String, maxlength: 500 },
}, { timestamps: true }));

const sign = (u) => jwt.sign({ id: u.id }, process.env.JWT_SECRET, { expiresIn: '1h' });
const verify = (t) => jwt.verify(t, process.env.JWT_SECRET).id;
const roleOf = (trip, id) => trip?.members.find((m) => String(m.user) === id)?.role;

for (const path of ['/register', '/login']) {
  app.post(path, async (req, res) => {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string' || password.length < 8)
      return res.status(400).json({ error: 'Email and 8+ character password required' });
    let user = await User.findOne({ email: email.toLowerCase() });
    if (path === '/register') {
      if (user) return res.status(409).json({ error: 'Email already registered' });
      user = await User.create({ email: email.toLowerCase(), password: await bcrypt.hash(password, 10) });
    } else if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ error: 'Wrong email or password' });
    }
    res.json({ token: sign(user), userId: user.id });
  });
}

function auth(req, res, next) {
  try { req.userId = verify(req.headers.authorization.split(' ')[1]); next(); }
  catch { res.status(401).json({ error: 'Please log in again' }); }
}

app.post('/trips', auth, async (req, res) => {
  const { destination, budget } = req.body || {};
  if (typeof destination !== 'string' || !destination.trim() || !(Number(budget) >= 0))
    return res.status(400).json({ error: 'Destination and budget required' });
  res.json(await Trip.create({ destination, budget: Number(budget) || 0,
    inviteCode: crypto.randomBytes(4).toString('hex'), members: [{ user: req.userId, role: 'leader' }] }));
});

app.post('/trips/join', auth, async (req, res) => {
  const code = req.body?.inviteCode;
  const trip = typeof code === 'string' && await Trip.findOne({ inviteCode: code.trim() });
  if (!trip) return res.status(404).json({ error: 'Invalid code' });
  if (!roleOf(trip, req.userId)) { trip.members.push({ user: req.userId, role: 'viewer' }); await trip.save(); }
  res.json(trip);
});

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
app.post('/trips/:id/ai/ask', auth, async (req, res) => {
  const q = req.body?.question;
  if (typeof q !== 'string' || !q.trim() || q.length > 300) return res.status(400).json({ error: 'Type a short question' });
  try {
    if (!roleOf(await Trip.findById(req.params.id), req.userId)) return res.status(403).json({ error: 'Not a member' });
    const out = await ai.interactions.create({
      model: 'gemini-3.8-flash',
      input: 'Extract food search limits. Reply only with JSON {"budget":number|null,"time":"HH:MM"|null,"diet":[]}. ' +
        'Time is 24 hour. Allowed diet: vegetarian, vegan, halal, gluten-free. Question: ' + q,
    });
    const raw = JSON.parse(out.output_text.match(/\{[\s\S]*\}/)[0]);
    const limits = { budget: Number(raw.budget), time: String(raw.time || '').padStart(5, '0'),
      diet: (raw.diet || []).map((d) => d.toLowerCase()), anchorId: 'v1' };
    if (!(limits.budget > 0) || !/^\d\d:\d\d$/.test(limits.time))
      return res.json({ answer: 'Please mention both budget and time.', sources: [] });
    const used = `(searched: ₹${limits.budget}, ${limits.time}, ${limits.diet.join(', ') || 'any diet'})`;
    const [v] = suggest(limits);
    res.json({ sources: v ? [v.id] : [], answer: v
      ? `${v.name}: ₹${v.price} per person, open ${v.open}-${v.close} ${used}`
      : `No venue matches these limits ${used}` });
  } catch (e) {
    console.error(e.message);
    res.status(502).json({ error: 'AI is not available right now' });
  }
});
require('./extra')({ app, auth, mongoose, User, Trip, Activity, Message });
app.use((err, req, res, next) => { console.error(err.message); res.status(400).json({ error: 'Invalid request' }); });

async function state(tripId) {
  const trip = await Trip.findById(tripId).lean();
  const users = await User.find({ _id: { $in: trip.members.map((m) => m.user) } }, 'email').lean();
  const names = Object.fromEntries(users.map((u) => [String(u._id), u.email.split('@')[0]]));
  const items = await Activity.find({ trip: tripId }).sort({ day: 1, start: 1 }).lean();
  const messages = (await Message.find({ trip: tripId }).sort({ createdAt: -1 }).limit(50).lean()).reverse();
  return { trip, names, items, messages, conflicts: overlaps(items) };
}

function sockets(server) {
  const io = new Server(server, { cors: { origin: ORIGIN } });
  io.use((s, next) => { try { s.userId = verify(s.handshake.auth.token); next(); } catch { next(new Error('Please log in')); } });
  io.on('connection', (s) => {
    s.on('act', async (data, reply) => {
      if (typeof reply !== 'function') return;
      try {
        const { tripId, type } = data;
        const trip = await Trip.findById(tripId);
        const role = roleOf(trip, s.userId);
        if (!role) return reply({ error: 'Not a member' });
        const leader = role === 'leader', editor = leader || role === 'planner';
        const item = data.itemId && await Activity.findOne({ _id: data.itemId, trip: tripId });
        if (type === 'join') s.join(tripId);
        else if (type === 'chat') {
          const user = await User.findById(s.userId);
          if (!data.text?.trim()) return reply({ error: 'Empty message' });
          await Message.create({ trip: tripId, name: user.email.split('@')[0], text: data.text.trim() });
        } else if (type === 'vote') {
          if (!item || item.locked) return reply({ error: 'Voting is closed' });
          const op = item.votes.includes(s.userId) ? '$pull' : '$addToSet';
          await Activity.updateOne({ _id: item._id, locked: false }, { [op]: { votes: s.userId } });
        } else if (type === 'add') {
          if (!editor) return reply({ error: 'Viewers cannot edit' });
          if (!(data.start < data.end)) return reply({ error: 'End must be after start' });
          await Activity.create({ trip: tripId, title: data.title, day: data.day, start: data.start, end: data.end });
        } else if (type === 'move') {
          if (!editor) return reply({ error: 'Viewers cannot edit' });
          if (!(data.day >= 1 && data.day <= 30)) return reply({ error: 'Invalid day' });
          const moved = await Activity.findOneAndUpdate(
            { _id: data.itemId, trip: tripId, version: data.version, locked: false },
            { day: data.day, $inc: { version: 1 } });
          if (!moved) { s.emit('state', await state(tripId)); return reply({ error: 'Conflict: item changed or locked' }); }
        } else if (type === 'lock') {
          if (!leader || !item) return reply({ error: 'Only the leader can lock' });
          await Activity.updateOne({ _id: item._id }, { locked: !item.locked, $inc: { version: 1 } });
        } else if (type === 'role') {
          const m = trip.members.find((x) => String(x.user) === data.userId);
          if (!leader || !m || m.role === 'leader' || !['viewer', 'planner'].includes(data.role))
            return reply({ error: 'Not allowed' });
          m.role = data.role; await trip.save();
        } else if (type === 'expense') {
          if (!editor) return reply({ error: 'Viewers cannot add expenses' });
          const amount = toPaise(data.amount);
          trip.expenses.push({ title: String(data.title).slice(0, 60), amount,
            shares: split(amount, trip.members.map((m) => ({ user: String(m.user), weight: 1 }))) });
          await trip.save();
        } else return reply({ error: 'Unknown action' });
        io.to(tripId).emit('state', await state(tripId));
        reply({});
      } catch (e) { reply({ error: e.message }); }
    });
  });
}

mongoose.connect(process.env.MONGO_URI)
  .then(() => sockets(app.listen(5000, () => console.log('Server on port 5000'))))
  .catch(console.error);
