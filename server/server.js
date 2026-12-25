require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const cors = require('cors');

const app = express();
app.use(cors(), express.json());

const User = mongoose.model('User', new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true },
  password: { type: String, required: true },
}));

const token = (u) =>
  jwt.sign({ id: u._id }, process.env.JWT_SECRET, { expiresIn: '1h' });
const valid = ({ email, password } = {}) =>
  typeof email === 'string' && typeof password === 'string' && password.length >= 8;

app.post('/register', async (req, res) => {
  if (!valid(req.body)) return res.status(400).json({ error: 'Email and 8+ character password required' });
  const email = req.body.email.toLowerCase();
  if (await User.findOne({ email })) return res.status(409).json({ error: 'Email already registered' });
  const user = await User.create({ email, password: await bcrypt.hash(req.body.password, 10) });
  res.status(201).json({ token: token(user) });
});

app.post('/login', async (req, res) => {
  if (!valid(req.body)) return res.status(400).json({ error: 'Invalid input' });
  const user = await User.findOne({ email: req.body.email.toLowerCase() });
  if (!user || !(await bcrypt.compare(req.body.password, user.password)))
    return res.status(401).json({ error: 'Wrong email or password' });
  res.json({ token: token(user) });
});

const crypto = require('crypto');

const Trip = mongoose.model('Trip', new mongoose.Schema({
  destination: { type: String, required: true },
  inviteCode: { type: String, unique: true },
  members: [{
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    role: { type: String, enum: ['viewer', 'planner', 'leader'] },
  }],
}));

function auth(req, res, next) {
  try {
    const t = req.headers.authorization?.split(' ')[1];
    req.userId = jwt.verify(t, process.env.JWT_SECRET).id;
    next();
  } catch {
    res.status(401).json({ error: 'Please log in' });
  }
}

app.post('/trips', auth, async (req, res) => {
  const destination = req.body?.destination;
  if (typeof destination !== 'string' || !destination.trim())
    return res.status(400).json({ error: 'Destination required' });
  const trip = await Trip.create({
    destination: destination.trim(),
    inviteCode: crypto.randomBytes(4).toString('hex'),
    members: [{ user: req.userId, role: 'leader' }],
  });
  res.status(201).json(trip);
});

app.post('/trips/join', auth, async (req, res) => {
  const code = req.body?.inviteCode;
  if (typeof code !== 'string') return res.status(400).json({ error: 'Invite code required' });
  const trip = await Trip.findOne({ inviteCode: code });
  if (!trip) return res.status(404).json({ error: 'Invalid code' });
  if (!trip.members.some((m) => String(m.user) === req.userId)) {
    trip.members.push({ user: req.userId, role: 'viewer' });
    await trip.save();
  }
  res.json(trip);
});

app.patch('/trips/:id/members/:userId', auth, async (req, res) => {
  const { id, userId } = req.params;
  const role = req.body?.role;
  if (!mongoose.isValidObjectId(id)) return res.status(400).json({ error: 'Invalid trip' });
  if (!['viewer', 'planner'].includes(role)) return res.status(400).json({ error: 'Invalid role' });

  const trip = await Trip.findById(id);
  if (!trip) return res.status(404).json({ error: 'Trip not found' });

  const me = trip.members.find((m) => String(m.user) === req.userId);
  if (me?.role !== 'leader') return res.status(403).json({ error: 'Only the leader can change roles' });

  const member = trip.members.find((m) => String(m.user) === userId);
  if (!member || member.role === 'leader') return res.status(400).json({ error: 'Cannot change this member' });

  member.role = role;
  await trip.save();
  res.json(trip);
});
const { suggest } = require('./concierge');

app.post('/trips/:id/ai/ask', auth, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid trip' });
  const trip = await Trip.findOne({ _id: req.params.id, 'members.user': req.userId });
  if (!trip) return res.status(403).json({ error: 'Not a member' });
  const [best] = suggest(req.body || {});
  if (!best) return res.json({ answer: 'No venue matches these limits.', sources: [] });
  res.json({ answer: `${best.name}: ₹${best.price} per person, open ${best.open}-${best.close}.`, sources: [best.id] });
});

const { Server } = require('socket.io');

const Item = mongoose.model('Item', new mongoose.Schema({
  trip: { type: mongoose.Schema.Types.ObjectId, ref: 'Trip', required: true },
  title: { type: String, required: true, maxlength: 100 },
  day: { type: Number, required: true, min: 1, max: 30 },
  version: { type: Number, default: 1 },
}));

const Message = mongoose.model('Message', new mongoose.Schema({
  trip: { type: mongoose.Schema.Types.ObjectId, ref: 'Trip', required: true },
  name: String,
  text: { type: String, required: true, maxlength: 500 },
}, { timestamps: true }));
function startSockets(server) {
  const io = new Server(server, { cors: { origin: 'http://localhost:5173' } });
  io.use((socket, next) => {
    try {
      socket.userId = jwt.verify(socket.handshake.auth.token, process.env.JWT_SECRET).id;
      next();
    } catch { next(new Error('Please log in')); }
  });

  io.on('connection', (socket) => {
    const roleIn = async (tripId) => {
      const trip = await Trip.findById(tripId);
      return trip?.members.find((m) => String(m.user) === socket.userId)?.role;
    };
    const canEdit = async (tripId) => ['leader', 'planner'].includes(await roleIn(tripId));
    const handle = (event, fn) => socket.on(event, async (data, reply) => {
      if (typeof reply !== 'function') return;
      try { reply(await fn(data || {})); } catch { reply({ error: 'Invalid request' }); }
    });

        handle('chat:join', async ({ tripId }) => {
      if (!(await roleIn(tripId))) return { error: 'Not a member' };
      socket.join(`chat:${tripId}`);
      const last = await Message.find({ trip: tripId }).sort({ createdAt: -1 }).limit(50);
      return { messages: last.reverse() };
    });
    handle('chat:send', async ({ tripId, text }) => {
      if (!(await roleIn(tripId))) return { error: 'Not a member' };
      if (typeof text !== 'string' || !text.trim()) return { error: 'Empty message' };
      const user = await User.findById(socket.userId);
      const msg = await Message.create({ trip: tripId, name: user.email.split('@')[0], text: text.trim() });
      io.to(`chat:${tripId}`).emit('chat:message', msg);
      return {};
    });
    socket.on('typing', ({ tripId } = {}) => {
      const room = `chat:${tripId}`;
      if (socket.rooms.has(room)) socket.to(room).emit('typing');
    });

    handle('join', async ({ tripId }) => {
      if (!(await roleIn(tripId))) return { error: 'Not a member' };
      socket.join(tripId);
      return { items: await Item.find({ trip: tripId }) };
    });
    handle('add', async ({ tripId, title, day }) => {
      if (!(await canEdit(tripId))) return { error: 'Viewers cannot edit' };
      io.to(tripId).emit('item', await Item.create({ trip: tripId, title, day }));
      return {};
    });
    handle('move', async ({ tripId, itemId, day, version }) => {
      if (!(await canEdit(tripId))) return { error: 'Viewers cannot edit' };
      if (!Number.isInteger(day) || day < 1 || day > 30) return { error: 'Invalid day' };
      const item = await Item.findOneAndUpdate(
        { _id: itemId, trip: tripId, version },
        { day, $inc: { version: 1 } },
        { returnDocument: 'after' });
      if (!item) return { error: 'Conflict: someone changed it first', item: await Item.findOne({ _id: itemId, trip: tripId }) };
      io.to(tripId).emit('item', item);
      return {};
    });
  });
}

mongoose.connect(process.env.MONGO_URI)
  .then(() => startSockets(app.listen(5000, () => console.log('Server on port 5000'))))
  .catch(console.error);