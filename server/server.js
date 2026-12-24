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

mongoose.connect(process.env.MONGO_URI)
  .then(() => app.listen(5000, () => console.log('Server on port 5000')))
  .catch(console.error);