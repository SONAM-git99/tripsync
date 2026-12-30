function toPaise(rupees) {
  const paise = Math.round(Number(rupees) * 100);
  if (!(paise > 0)) throw new Error('Amount must be positive');
  return paise;
}
// Weighted split in whole paise; leftover paise go one each to the first members.
function split(total, people) {
  const sum = people.reduce((a, p) => a + p.weight, 0);
  const shares = people.map((p) => ({ user: p.user, amount: Math.floor((total * p.weight) / sum) }));
  let left = total - shares.reduce((a, s) => a + s.amount, 0);
  for (let i = 0; left > 0; i++, left--) shares[i].amount += 1;
  return shares;
}
const overlaps = (items) => items.flatMap((a, i) => items.slice(i + 1)
  .filter((b) => a.day === b.day && a.start < b.end && b.start < a.end)
  .map((b) => `Day ${a.day}: ${a.title} overlaps ${b.title}`));
module.exports = { toPaise, split, overlaps };
