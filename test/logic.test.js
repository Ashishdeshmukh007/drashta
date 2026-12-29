const test = require('node:test');
const assert = require('node:assert');
const { simulate, recommend, parseData } = require('../src/logic.js');

const debts = [
  { name: 'Phone', balance: 24000, rate: 0, min: 2000 },
  { name: 'Card', balance: 60000, rate: 42, min: 3000 },
  { name: 'Car', balance: 450000, rate: 9.5, min: 11000 },
];
const all = (list, extra) =>
  Object.fromEntries(['snowball', 'avalanche', 'hybrid'].map(s => [s, simulate(list, extra, s)]));

test('each strategy clears in its own order; avalanche costs least', () => {
  const r = all(debts, 10000);
  assert.strictEqual(r.snowball.cleared[0].name, 'Phone');
  assert.strictEqual(r.avalanche.cleared[0].name, 'Card');
  assert.ok(r.avalanche.interest <= r.hybrid.interest && r.hybrid.interest <= r.snowball.interest);
});

test('zero interest debt: exact months, no interest', () => {
  const r = simulate([{ name: 'a', balance: 1000, rate: 0, min: 100 }], 0, 'avalanche');
  assert.deepStrictEqual([r.months, r.interest, r.never], [10, 0, false]);
});

test('a cleared debt rolls its minimum to the next one', () => {
  const r = simulate(
    [
      { name: 'a', balance: 100, rate: 0, min: 100 },
      { name: 'b', balance: 500, rate: 0, min: 100 },
    ],
    0,
    'snowball',
  );
  assert.strictEqual(r.months, 3);
});

test('payment below the interest never ends', () => {
  const r = simulate([{ name: 'a', balance: 100000, rate: 24, min: 500 }], 0, 'avalanche');
  assert.deepStrictEqual([r.never, r.months], [true, null]);
});

test('no debts, or zero balance, is debt free', () => {
  assert.strictEqual(simulate([], 500, 'hybrid').months, 0);
  assert.strictEqual(simulate([{ name: 'a', balance: 0, rate: 10, min: 100 }], 0, 'hybrid').months, 0);
});

test('one debt: all three match, and the pick says so', () => {
  const r = all([debts[2]], 5000);
  assert.strictEqual(r.snowball.interest, r.avalanche.interest);
  assert.strictEqual(r.hybrid.months, r.avalanche.months);
  assert.match(recommend(r, 1).why, /one debt/);
});

test('saved data: blanks and negatives become 0, wrong files are rejected', () => {
  const d = parseData(
    JSON.stringify({
      app: 'finance-app',
      incomes: [{ name: 'x', amount: -5 }],
      debts: [{ balance: '' }],
      done: { '2027-01': true },
    }),
  );
  assert.strictEqual(d.incomes[0].amount, 0);
  assert.strictEqual(d.debts[0].balance, 0);
  assert.strictEqual(d.done['2027-01'], true);
  for (const bad of ['', 'not json', '{}', '[]', 'null', '{"app":"finance-app","debts":5}'])
    assert.strictEqual(parseData(bad), null);
});

test('minimums only: no extra, no rollover, costs more; rows carry each balance', () => {
  const plan = simulate(debts, 10000, 'avalanche');
  const min = simulate(debts, 10000, 'minimum');
  assert.ok(min.interest > plan.interest && min.months > plan.months);
  const r = simulate(
    [
      { name: 'a', balance: 100, rate: 0, min: 100 },
      { name: 'b', balance: 500, rate: 0, min: 100 },
    ],
    50,
    'minimum',
  );
  assert.deepStrictEqual([r.months, r.budget], [5, 200]);
  assert.deepStrictEqual(r.rows[0].bal, [0, 400]);
});
