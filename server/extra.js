const { venues } = require('./concierge');
const DIETS = ['vegetarian', 'vegan', 'halal', 'gluten-free'];
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

function invalid(v) {
  if (!v || typeof v.id !== 'string' || typeof v.name !== 'string' || !v.name.trim()) return 'id and name required';
  if (!['food', 'activity'].includes(v.type)) return 'type must be food or activity';
  if (!(typeof v.price === 'number' && v.price > 0)) return 'price must be a positive number';
  if (!Array.isArray(v.diet) || !v.diet.every((d) => DIETS.includes(d))) return 'unknown diet tag';
  if (!(Math.abs(v.lat) <= 90 && Math.abs(v.lng) <= 180)) return 'bad coordinates';
  if (!TIME.test(v.open) || !TIME.test(v.close) || v.open >= v.close) return 'bad hours';
  if (!(v.rating >= 0 && v.rating <= 5)) return 'rating must be 0 to 5';
}

module.exports = function extra({ app, auth, mongoose, User, Trip, Activity, Message }) {
  const Venue = mongoose.model('Venue', new mongoose.Schema({ id: { type: String, unique: true }, data: Object }));
  const merge = (v) => {
    const i = venues.findIndex((x) => x.id === v.id);
    if (i < 0) venues.push(v); else venues[i] = v;
  };
  Venue.find().lean().then((list) => list.forEach((d) => merge(d.data))).catch(console.error);

  app.post('/admin/venues', auth, async (req, res) => {
    const user = await User.findById(req.userId);
    if (!process.env.ADMIN_EMAIL || user?.email !== process.env.ADMIN_EMAIL.toLowerCase())
      return res.status(403).json({ error: 'Admin only' });
    const list = req.body?.venues;
    if (!Array.isArray(list) || !list.length) return res.status(400).json({ error: 'Send a list of venues' });
    for (const [i, v] of list.entries()) {
      const error = invalid(v);
      if (error) return res.status(400).json({ error: `Venue ${i + 1}: ${error}` });
    }
    for (const v of list) {
      await Venue.updateOne({ id: v.id }, { data: v }, { upsert: true });
      merge(v);
    }
    res.json({ saved: list.length });
  });

  app.get('/dashboard', auth, async (req, res) => {
    const trips = await Trip.find({ 'members.user': req.userId }).lean();
    const summary = await Promise.all(trips.map(async (t) => ({
      id: t._id, destination: t.destination, inviteCode: t.inviteCode, members: t.members.length,
      activities: await Activity.countDocuments({ trip: t._id }),
      messages: await Message.countDocuments({ trip: t._id }),
      spent: (t.expenses || []).reduce((a, e) => a + e.amount, 0) / 100,
    })));
    // Recommendations: venue rating plus votes for that name in trips of the user and co-travellers.
    const people = trips.flatMap((t) => t.members.map((m) => m.user));
    const related = await Trip.find({ 'members.user': { $in: people } }, '_id').lean();
    const items = await Activity.find({ trip: { $in: related.map((t) => t._id) } }).lean();
    const score = (v) => v.rating + items
      .filter((i) => i.title.toLowerCase() === v.name.toLowerCase())
      .reduce((a, i) => a + 1 + i.votes.length, 0);
    const recommended = [...venues].sort((a, b) => score(b) - score(a)).slice(0, 5).map((v) => v.name);
    res.json({ trips: summary, recommended });
  });
};
