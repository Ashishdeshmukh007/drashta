const test = require('node:test');
const assert = require('node:assert');
const p = require('../src/plans.js');
const { parseData } = require('../src/logic.js');

test('savings: three speeds, never more than what is spare, step-up raises the end total', () => {
  const s = p.savingsPlan({ income: 100000, fixed: 50000, debtPay: 20000, saved: 10000 });
  assert.deepStrictEqual(
    s.speeds.map(x => x.monthly),
    [10000, 20000, 30000],
  );
  assert.deepStrictEqual(s.targets, { starter: 70000, three: 210000, main: 210000, six: 420000 });
  assert.strictEqual(s.speeds[1].reach(50000), 2);
  assert.strictEqual(s.recommended.monthly, 20000);
  const up = p.savingsPlan({ income: 100000, fixed: 50000, debtPay: 0, saved: 0, stepUp: true });
  assert.ok(up.speeds[0].path[36] > 36 * 10000);
});

test('savings: nothing spare means nothing to save, and no crash', () => {
  const s = p.savingsPlan({ income: 0, fixed: 5000, debtPay: 0, saved: 0 });
  assert.strictEqual(s.recommended.monthly, 0);
  assert.strictEqual(s.speeds[2].reach(5000), null);
});

test('pasted expenses: names, amounts and categories; lines without a number are handed back', () => {
  const { rows, missed } = p.parseExpenses(
    'Netflix 649\nSwiggy orders: ₹4,500\n\nHouse rent - 22000\nsomething\n1,200 Electricity',
  );
  assert.deepStrictEqual(missed, ['something']);
  assert.deepStrictEqual(
    rows.map(r => [r.name, r.spend, r.category]),
    [
      ['Netflix', 649, 'subscriptions'],
      ['Swiggy orders', 4500, 'delivery'],
      ['House rent', 22000, 'home'],
      ['Electricity', 1200, 'energy'],
    ],
  );
});

test('leaks: easy big ones first, essentials never listed', () => {
  const r = p.rankLeaks([
    { name: 'Taxi', category: 'transport', spend: 3000 },
    { name: 'Apps', category: 'subscriptions', spend: 2000 },
    { name: 'Rent', category: 'essential', spend: 30000 },
  ]);
  assert.deepStrictEqual(
    r.map(x => [x.name, x.saving, x.priority]),
    [
      ['Apps', 1000, 'High'],
      ['Taxi', 600, 'Medium'],
    ],
  );
});

test('income streams: seven, those you can afford come first, a spare property changes rental', () => {
  const low = p.planStreams(6000, 6, false);
  assert.strictEqual(low.length, 7);
  assert.ok(low.findIndex(s => !s.fits) > low.findLastIndex(s => s.fits));
  assert.strictEqual(low.find(s => s.key === 'rental').fits, false);
  assert.strictEqual(p.planStreams(30000, 6, true).find(s => s.key === 'rental').fits, true);
});

test('ideas: competition and risk count the other way round', () => {
  const all = v => Object.fromEntries(p.CRITERIA.map(([k]) => [k, v]));
  const r = p.rankIdeas([
    { name: 'a', scores: { ...all(3), risk: 5, competition: 5 } },
    { name: 'b', scores: { ...all(3), risk: 1, competition: 1 } },
  ]);
  assert.deepStrictEqual(
    r.map(x => [x.name, x.total, x.index]),
    [
      ['b', 28, 1],
      ['a', 20, 0],
    ],
  );
});

test('salary scripts carry role and pay; practice lasts one hour', () => {
  const s = p.salaryScripts({ role: 'Analyst', industry: 'IT', years: 5, current: 1000000, target: 1300000 });
  for (const key of ['raise', 'counter', 'nobudget']) assert.match(JSON.stringify(s[key]), /13,00,000/);
  assert.match(JSON.stringify(s.raise), /Analyst/);
  assert.match(JSON.stringify(p.salaryScripts({}).raise), /\[your role\]/);
  assert.strictEqual(
    p.PRACTICE.reduce((n, [m]) => n + m, 0),
    60,
  );
});

test('older saved data still loads, and bad new values are cleaned', () => {
  const old = parseData(JSON.stringify({ app: 'finance-app', incomes: [], debts: [] }));
  assert.deepStrictEqual([old.leaks, old.ideas, old.goal, old.checks], [[], [], 'emergency', {}]);
  const d = parseData(
    JSON.stringify({
      app: 'finance-app',
      incomes: [],
      debts: [],
      goal: 'x',
      leaks: [{ category: '__proto__', spend: -1 }],
      ideas: [{ name: 'i', scores: { ease: 99, risk: 'no' } }],
      checks: { fund: true, '<b>': true },
    }),
  );
  assert.deepStrictEqual([d.goal, d.leaks[0].category, d.leaks[0].spend], ['emergency', 'other', 0]);
  assert.deepStrictEqual([d.ideas[0].scores.ease, d.ideas[0].scores.risk, d.ideas[0].scores.demand], [5, 3, 3]);
  assert.deepStrictEqual(d.checks, { fund: true });
});

test('each question for Claude carries the typed numbers', () => {
  const d = parseData(
    JSON.stringify({
      app: 'finance-app',
      incomes: [{ name: 'Salary', amount: 100000 }],
      debts: [],
      capital: 50000,
      hours: 6,
      household: 3,
      skills: 'Excel',
      budget: 7000,
      leaks: [{ name: 'Netflix', spend: 649 }],
      ideas: [{ name: 'Tutoring' }],
      salary: { role: 'Analyst', target: 900000 },
      expenses: 40000,
    }),
  );
  for (const [tool, part] of [
    ['income', '₹50,000'],
    ['leaks', 'Netflix ₹649'],
    ['savings', '₹45,000'],
    ['hustle', 'Tutoring'],
    ['salary', '₹9,00,000'],
  ])
    assert.ok(p.askText(tool, d, 5000).includes(part), tool);
});

test('pasted yearly and statement lines are kept, coffee is not a bank fee', () => {
  const { rows, missed } = p.parseExpenses(
    'LIC premium 18000 yearly\n02/12 UPI-ZOMATO-zomato@hdfc 412.00 Dr\nCoffee 300',
  );
  assert.deepStrictEqual(missed, []);
  assert.deepStrictEqual(
    rows.map(r => [r.spend, r.category]),
    [
      [1500, 'insurance'],
      [412, 'delivery'],
      [300, 'small'],
    ],
  );
});

test('savings: money promised to loans and SIPs is not offered again', () => {
  const s = p.savingsPlan({ income: 62000, fixed: 42000, debtPay: 12450, committed: 3000, saved: 40000 });
  assert.strictEqual(s.spare, 4550);
  assert.ok(s.recommended.monthly <= 4550);
});

test('how long money lasts is rounded the usual way, never a whole year less', () => {
  assert.deepStrictEqual([9.095, 2.998, 0.04, 23.9, 24, 35, 120].map(p.lasting), [
    '9.1 months',
    '3.0 months',
    '0.0 months',
    '23.9 months',
    '2 years',
    '2.9 years',
    '10 years',
  ]);
});
