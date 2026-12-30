const v = (id, name, type, price, diet, open, close, lat, lng, rating) =>
  ({ id, name, type, price, diet, open, close, lat, lng, rating });
const venues = [
  v('v1', 'Baga Beach Tour', 'activity', 300, [], '09:00', '19:00', 15.5553, 73.7517, 4.5),
  v('v2', 'Palm Leaf Kitchen', 'food', 400, ['vegetarian', 'vegan'], '11:00', '23:00', 15.557, 73.7525, 4.4),
  v('v3', 'Sea Shell Dining', 'food', 1500, ['vegetarian', 'gluten-free'], '12:00', '23:00', 15.556, 73.752, 4.8),
  v('v4', 'Morning Tide Cafe', 'food', 250, ['vegetarian'], '08:00', '15:00', 15.5555, 73.7519, 4.2),
  v('v5', 'Hill View House', 'food', 500, ['vegetarian'], '11:00', '23:00', 15.6, 73.8, 4.6),
  v('v6', 'Spice Corner', 'food', 350, ['vegetarian', 'halal'], '12:00', '22:00', 15.56, 73.755, 4.1),
];
const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
function km(a, b) {
  const rad = (d) => (d * Math.PI) / 180;
  return Math.hypot(rad(b.lng - a.lng) * Math.cos(rad((a.lat + b.lat) / 2)), rad(b.lat - a.lat)) * 6371;
}
function suggest({ budget, diet = [], time, anchorId }) {
  const at = venues.find((x) => x.id === anchorId);
  if (!at || !(budget > 0) || !/^\d\d:\d\d$/.test(time) || !Array.isArray(diet)) return [];
  const score = (x) => 0.4 * (1 - km(at, x) / 2) + 0.3 * (x.rating / 5) + 0.3 * ((budget - x.price) / budget);
  return venues.filter((x) => x.type === 'food' && x.price <= budget && diet.every((d) => x.diet.includes(d))
    && mins(x.open) <= mins(time) - 30 && mins(x.close) >= mins(time) + 60 && km(at, x) <= 2)
    .sort((a, b) => score(b) - score(a));
}
module.exports = { suggest, km, venues, mins };
