const venues = [
  { id: 'v1', name: 'Baga Beach Tour', type: 'activity', price: 300, diet: [], open: '09:00', close: '19:00', lat: 15.5553, lng: 73.7517, rating: 4.5 },
  { id: 'v2', name: 'Palm Leaf Kitchen', type: 'food', price: 400, diet: ['vegetarian', 'vegan'], open: '11:00', close: '23:00', lat: 15.557, lng: 73.7525, rating: 4.4 },
  { id: 'v3', name: 'Sea Shell Dining', type: 'food', price: 1500, diet: ['vegetarian', 'gluten-free'], open: '12:00', close: '23:00', lat: 15.556, lng: 73.752, rating: 4.8 },
  { id: 'v4', name: 'Morning Tide Cafe', type: 'food', price: 250, diet: ['vegetarian'], open: '08:00', close: '15:00', lat: 15.5555, lng: 73.7519, rating: 4.2 },
  { id: 'v5', name: 'Hill View House', type: 'food', price: 500, diet: ['vegetarian'], open: '11:00', close: '23:00', lat: 15.6, lng: 73.8, rating: 4.6 },
  { id: 'v6', name: 'Spice Corner', type: 'food', price: 350, diet: ['vegetarian', 'halal'], open: '12:00', close: '22:00', lat: 15.56, lng: 73.755, rating: 4.1 },
];

const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));

function km(a, b) {
  const rad = (d) => (d * Math.PI) / 180;
  const x = rad(b.lng - a.lng) * Math.cos(rad((a.lat + b.lat) / 2));
  return Math.hypot(x, rad(b.lat - a.lat)) * 6371;
}

function suggest({ budget, diet = [], time, anchorId }) {
  const anchor = venues.find((v) => v.id === anchorId);
  if (!anchor || !(budget > 0) || !/^\d\d:\d\d$/.test(time) || !Array.isArray(diet)) return [];
  return venues
    .filter((v) => v.type === 'food' && v.price <= budget
      && diet.every((d) => v.diet.includes(d))
      && mins(v.open) <= mins(time) - 30 && mins(v.close) >= mins(time) + 60
      && km(anchor, v) <= 2)
    .map((v) => ({ ...v, score: 0.4 * (1 - km(anchor, v) / 2) + 0.3 * (v.rating / 5) + 0.3 * ((budget - v.price) / budget) }))
    .sort((a, b) => b.score - a.score);
}

module.exports = { suggest };