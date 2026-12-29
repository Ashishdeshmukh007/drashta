// Every sum worked out a second time in another way: closed formulas, plain adding up, and the bank's own balances.
const test = require('node:test');
const assert = require('node:assert');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const L = require('../src/logic.js'),
  P = require('../src/plans.js'),
  S = require('../src/sense.js'),
  A = require('../src/ahead.js'),
  E = require('../src/explain.js');
const near = (a, b, by, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b}`);
const total = l => l.reduce((s, v) => s + v, 0),
  cents = v => Math.round(v * 100);
// The same "random" numbers on every run.
let seed = 7;
const rnd = (from, to) => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return from + (seed / 2147483648) * (to - from);
};
const times = (n, f) => {
  for (let i = 0; i < n; i++) f(i);
};
const empty = more => L.parseData(JSON.stringify({ app: 'finance-app', incomes: [], debts: [], ...more }));
const SAMPLE = new Function(readFileSync(__dirname + '/../samples/family.js', 'utf8') + ';return SAMPLE')();
const COINS = Object.keys(L.CURRENCIES);
// The sample family the way the screens see it, in any currency.
function family(code) {
  L.setCoin(code);
  const data = { ...L.inCoin(empty(SAMPLE), L.coin.size), currency: code },
    pic = S.picture(data);
  S.fillFromPicture(data, pic);
  const loans = S.loansNow(data.debts, pic.to.slice(0, 7)),
    emi = total(loans.map(l => (l.pays ? l.min : 0)));
  const plan = S.monthPlan({
    income: total(data.incomes.map(i => i.amount)),
    leaks: data.leaks,
    expenses: data.expenses,
    emi,
    invest: data.invest,
    cash: S.readyCash(data),
    loans,
  });
  return { data, pic, loans, plan, net: S.ledger(data, loans, pic) };
}
test.afterEach(() => L.setCoin('INR'));

test('all files share one page: no name is declared twice', () => {
  const files = [...readFileSync(__dirname + '/../src/index.html', 'utf8').matchAll(/<script src="([^"]+)"/g)].map(
    m => m[1],
  );
  assert.ok(files.length > 14);
  new vm.Script(files.map(f => readFileSync(`${__dirname}/../src/${f}`, 'utf8')).join('\n;\n'));
});

// ---- loans ----
test('a loan ends in exactly the months it should, and the interest matches the bank formula', () => {
  times(300, () => {
    const rate = rnd(3, 40),
      n = Math.round(rnd(6, 240)),
      balance = Math.round(rnd(20000, 5e6)),
      r = rate / 1200;
    const emi = (balance * r) / (1 - (1 + r) ** -n); // the formula every bank uses
    near(A.emiFor(balance, n, rate), emi, 1e-6);
    near(S.owedFrom(emi, n, rate), balance, 1, 'still owed');
    const got = L.simulate([{ name: 'a', balance: S.owedFrom(emi, n, rate), rate, min: emi }], 0, 'minimum');
    assert.strictEqual(got.months, n);
    near(got.interest, emi * n - balance, 2 + (1 + r) ** n, 'interest'); // the app starts from whole rupees, which makes the last payment a little smaller
  });
  assert.strictEqual(S.owedFrom(500, 24, 0), 12000);
});

test('many loans, every order and rule: what is paid equals what was owed plus interest, and never more than the budget', () => {
  times(200, () => {
    const loans = Array.from({ length: Math.round(rnd(1, 6)) }, (_, i) => {
      const balance = Math.round(rnd(5000, 9e5)),
        rate = Math.round(rnd(0, 42));
      return { name: 'L' + i, balance, rate, min: Math.ceil((balance * rate) / 1200 + balance / rnd(12, 90)) };
    });
    const extra = Math.round(rnd(0, 30000)),
      once = Math.round(rnd(0, 60000)),
      from = Math.round(rnd(0, 5)),
      above = [-1, 12][Math.round(rnd(0, 1))],
      owed = total(loans.map(l => l.balance)),
      least = total(loans.map(l => l.min));
    for (const strategy of L.STRATEGIES) {
      const got = L.simulate(loans, extra, strategy, { once, from, above });
      assert.strictEqual(got.never, false);
      const paid = [got.today, ...got.rows].map(r => total(Object.values(r.paid)));
      near(total(paid), owed + got.interest, 1 + loans.length * 0.5, strategy);
      near(paid[0], Math.min(once, owed), 0.5, 'paid today');
      got.rows.forEach((r, i) => {
        const before = i ? got.rows[i - 1].bal : got.today.bal,
          costly = before.some((v, k) => v > 0 && loans[k].rate > above);
        const may = r.month > from && costly ? least + extra : least;
        assert.ok(paid[i + 1] <= may + 0.01, `month ${r.month} paid ${paid[i + 1]} of ${may}`);
        if (r.left > 0.5) near(paid[i + 1], may, 0.01, 'all of the budget is used');
        // each balance on its own: old balance, plus interest, minus payment
        r.bal.forEach((v, k) => near(v, before[k] * (1 + loans[k].rate / 1200) - (r.paid[k] || 0), 0.5, 'balance'));
      });
      assert.strictEqual(got.rows.at(-1)?.month ?? 0, got.months);
      assert.deepStrictEqual(
        got.cleared.map(c => c.i).sort(),
        loans.map((_, i) => i),
      );
    }
    const [a, s, m] = ['avalanche', 'snowball', 'minimum'].map(k =>
      L.simulate(loans, extra, k, k === 'minimum' ? {} : { once }),
    );
    assert.ok(a.interest <= s.interest + 1 && a.interest <= m.interest + 1, 'highest rate first costs least');
  });
});

test('a small case by hand: 1,000 at 12% with 500 a month and 200 today', () => {
  const got = L.simulate([{ name: 'a', balance: 1000, rate: 12, min: 500 }], 0, 'avalanche', { once: 200 });
  // 800 + 8 = 808 - 500 = 308 ; 308 + 3.08 = 311.08 - 311.08 = 0
  assert.deepStrictEqual(
    [got.today.left, got.rows[0].left, Math.round(got.rows[1].paid[0] * 100) / 100, got.months, got.interest],
    [800, 308, 311.08, 2, 11],
  );
});

// ---- the month ----
test('the plan has five parts that always add up to the income, and none is negative', () => {
  times(500, () => {
    const leaks = ['home', 'groceries', 'delivery', 'subscriptions', 'impulse', 'fees'].map(category => ({
      name: category,
      category,
      spend: Math.round(rnd(0, 30000)),
    }));
    const listed = total(leaks.map(l => l.spend)),
      given = {
        income: Math.round(rnd(0, 250000)),
        leaks,
        expenses: listed + Math.round(rnd(-5000, 9000)),
        emi: Math.round(rnd(0, 60000)),
        invest: Math.round(rnd(0, 30000)),
        cash: Math.round(rnd(0, 9e5)),
        loans: [{ name: 'Card', balance: Math.round(rnd(0, 2e5)), rate: 42, min: 4000 }],
      };
    const p = S.monthPlan(given);
    near(p.must + p.emi + p.invest + p.safe + p.goal - p.short, given.income, 1e-6, 'plan');
    [p.must, p.safe, p.goal, p.short, p.idle, p.needs].forEach(v => assert.ok(v >= 0));
    assert.ok(!(p.short > 0 && (p.safe > 0 || p.goal > 0)), 'nothing is free in a month that is short');
    const { once, extra } = S.loanPlan(p);
    assert.ok(once <= p.idle && once <= given.loans[0].balance && extra <= p.goal);
  });
});

test('bank payments: in, out, loans and investing explain every change of the balance, in all currencies', () => {
  for (const code of COINS) {
    const { data, pic } = family(code);
    const all = total(data.tx.map(x => cents(x.v))),
      months = Object.values(pic.months),
      own = total(pic.list.filter(x => ['transfer', 'cardpay'].includes(x.kind)).map(x => cents(x.v)));
    near(
      total(months.map(m => cents(m.in) - cents(m.spend) - cents(m.emi) - cents(m.invest))) + own,
      all,
      months.length * 4,
      code,
    );
    months.forEach(m => near(total(Object.values(m.by)), m.spend, 0.01, code + ' lines of a month'));
    // where the bank prints a balance: last minus first is the sum of what lies between
    data.accounts.forEach(a => {
      const l = data.tx.filter(x => x.a === a.id && x.b !== undefined);
      if (l.length > 2)
        near(cents(l.at(-1).b) - cents(l[0].b), total(l.slice(1).map(x => cents(x.v))), 1, `${code} ${a.id}`);
    });
  }
});

test('averages use whole months only, and a yearly bill is one twelfth', () => {
  const data = empty({
    accounts: [
      {
        id: 'b',
        kind: 'bank',
        bank: 'B',
        from: '2026-07-10',
        to: '2026-10-15',
        balance: 5,
        periods: [['2026-07-10', '2026-10-15']],
      },
    ],
  });
  const put = (d, t, v) => data.tx.push({ a: 'b', d, t, v });
  for (const m of ['07', '08', '09', '10']) {
    put(`2026-${m}-12`, 'SALARY ACME', 50000);
    put(`2026-${m}-13`, 'BIGBASKET', -3000);
  }
  put('2026-08-14', 'BIGBASKET', -1000);
  put('2026-09-02', 'STAR HEALTH INSURANCE', -24000);
  const pic = S.picture(data); // only August and September are complete
  assert.strictEqual(total(Object.values(pic.income.salary)), 50000);
  assert.deepStrictEqual([pic.spend.groceries, pic.spend.insurance], [3500, 2000]);
});

test('the leak list, whole percentages and side-hustle marks add up', () => {
  times(300, () => {
    const l = Array.from({ length: Math.round(rnd(1, 9)) }, () => rnd(0, 5000));
    assert.strictEqual(total(L.shares(l)), 100);
  });
  assert.deepStrictEqual(L.shares([0, 0]), [0, 0]);
  assert.deepStrictEqual(L.shares([1, 1, 1]), [34, 33, 33]);
  assert.strictEqual(L.shares([345, 356, 712, 933, 407, 7247])[5], 72, 'the biggest share is what a calculator says');
  times(2000, () => {
    const l = Array.from({ length: Math.round(rnd(1, 9)) }, () => rnd(1, 5000)),
      all = total(l),
      got = L.shares(l),
      top = l.indexOf(Math.max(...l));
    l.forEach((v, i) => {
      assert.ok(Math.abs(got[i] - (v / all) * 100) < 1);
      l.forEach((w, k) => assert.ok(v <= w || got[i] >= got[k], 'a bigger one never shows less'));
    });
    if (!l.some((v, i) => i !== top && Math.floor((v / all) * 100) === Math.floor((l[top] / all) * 100)))
      assert.strictEqual(got[top], Math.round((l[top] / all) * 100));
  });
  const rows = Object.keys(P.CATEGORIES).map(category => ({ name: category, category, spend: 1000 })),
    r = P.rankLeaks(rows);
  assert.strictEqual(total(r.map(x => x.saving)), total(rows.map(x => 10 * P.CATEGORIES[x.category].cut)));
});

// ---- savings ----
test('savings: each month is the last one plus what was put in, and no money stands on two steps', () => {
  times(200, () => {
    const g = {
      income: Math.round(rnd(30000, 3e5)),
      fixed: Math.round(rnd(10000, 1e5)),
      debtPay: Math.round(rnd(0, 50000)),
      committed: Math.round(rnd(0, 20000)),
      saved: Math.round(rnd(0, 5e5)),
      wait: Math.round(rnd(0, 20)),
      early: rnd(0, 1) > 0.5 ? Math.round(rnd(0, 5000)) : null,
      stepUp: rnd(0, 1) > 0.5,
      goal: Math.round(rnd(0, 3e5)),
    };
    const plan = P.savingsPlan(g),
      needs = g.fixed + g.debtPay;
    near(plan.spare, Math.max(g.income - needs - g.committed, 0), 0.001);
    plan.speeds.forEach(s => {
      assert.strictEqual(s.path.length, 37);
      assert.strictEqual(s.path[0], g.saved);
      s.path.slice(1).forEach((v, i) => {
        const put = v - s.path[i],
          waiting = i + 1 <= g.wait;
        assert.ok(put >= 0 && put <= plan.spare + 0.001);
        if (waiting)
          near(
            put,
            g.early === null ? (s.path[i] < needs ? s.monthly : 0) : Math.min(s.monthly, g.early),
            0.001,
            'while loans come first',
          );
        else if (!g.stepUp) near(put, s.monthly, 0.001);
      });
      const goal = plan.targets.main,
        m = s.reach(goal);
      if (m !== null) assert.ok(s.path[m] >= goal && (m === 0 || s.path[m - 1] < goal));
    });
    const cash = rnd(0, 2e6),
      step = P.ladder(cash, needs, g.goal),
      three = Math.min(cash, 3 * needs);
    near(
      three + step.main * g.goal + (step.six * 6 * needs - three),
      Math.min(cash, 6 * needs + g.goal),
      0.01,
      'the ladder holds each rupee once',
    );
  });
});

test('a 12-month roadmap keeps every step of what fits, and says what is missing for the rest', () => {
  const list = P.planStreams(6000, 6, false),
    months = P.roadmap(list).flat();
  assert.strictEqual(P.roadmap(list).length, 12);
  list.forEach(s => assert.strictEqual(months.filter(x => x.name === s.name).length, s.fits ? 3 : 1, s.name));
  assert.match(months.find(x => x.key === 'road-rental-ready').text, /save ₹4,94,000 more/);
});

// ---- looking ahead ----
test('the forecast ends where start, payments and everyday spending lead', () => {
  for (const code of COINS) {
    const { data, pic } = family(code),
      f = A.forecast(data, pic);
    near(f.end.v, f.start.v + total(f.events.map(e => e.v)) - f.perDay * f.days, 0.05, code);
    assert.strictEqual(f.low.v, Math.min(...f.path.map(p => p.v)));
    assert.strictEqual(f.path.length, f.days + 1);
  }
});

test('bad days: months the money lasts, and what one more percent costs', () => {
  const s = A.stress({
    incomes: [
      { name: 'a', amount: 60000 },
      { name: 'b', amount: 20000 },
    ],
    must: 40000,
    emi: 10000,
    ready: 90000,
    bill: 30000,
    loans: [{ name: 'Home loan', balance: 1e6, rate: 9, left: 120 }],
  });
  assert.deepStrictEqual([s.top.name, s.gap, s.months, s.after, s.afterMonths], ['a', 30000, 3, 60000, 1.2]);
  near(
    s.rise[0].more,
    (1e6 * (0.1 / 12)) / (1 - (1 + 0.1 / 12) ** -120) - (1e6 * (0.09 / 12)) / (1 - (1 + 0.09 / 12) ** -120),
    1e-6,
  );
});

test('month review: half a month is compared with half months, and the differences are right', () => {
  const data = empty({
    accounts: [
      {
        id: 'b',
        kind: 'bank',
        bank: 'B',
        from: '2026-08-01',
        to: '2026-11-15',
        balance: 5,
        periods: [['2026-08-01', '2026-11-15']],
      },
    ],
  });
  [
    ['08', 100, 900],
    ['09', 300, 900],
    ['10', 200, 900],
    ['11', 500, 0],
  ].forEach(([m, early, late]) => {
    data.tx.push(
      { a: 'b', d: `2026-${m}-05`, t: 'BIGBASKET', v: -early },
      { a: 'b', d: `2026-${m}-25`, t: 'BIGBASKET', v: -late },
    );
  });
  data.tx = data.tx.filter(x => x.v);
  const r = A.monthReview(S.picture(data), '2026-11');
  assert.deepStrictEqual([r.upto, r.spend, r.wasSpend, r.up[0].kind, r.up[0].diff], [15, 500, 200, 'groceries', 300]);
});

test('search adds up to the last paisa', () => {
  const pic = family('INR').pic,
    hit = A.findPayments(pic.list, 'swiggy'),
    own = pic.list.filter(x => /swiggy/i.test(x.who + x.t));
  assert.strictEqual(hit.hits.length, own.length);
  assert.strictEqual(cents(hit.out), total(own.filter(x => x.v < 0).map(x => cents(-x.v))));
});

// ---- net worth ----
test('net worth: every item once, own minus owe, and the running total ends on the same number', () => {
  for (const code of COINS) {
    const { data, net } = family(code),
      items = net.groups.flatMap(g => g.list);
    assert.strictEqual(cents(net.net), total(items.map(x => cents(x.value))));
    assert.strictEqual(cents(net.net), cents(net.own) - cents(net.owe));
    assert.strictEqual(items.at(-1).sum, net.net);
    assert.strictEqual(
      items.filter(x => x.link === '#funds').length,
      data.funds.filter(f => f.value).length + data.assets.filter(a => a.value).length,
    );
  }
  const data = empty({
    saved: 0.1,
    assets: [
      { name: 'a', type: 'cash', value: 0.2 },
      { name: 'tax', type: 'owetax', value: 100.35 },
    ],
    debts: [{ name: 'x', balance: 50.05, min: 1 }],
  });
  assert.strictEqual(S.ledger(data, S.loansNow(data.debts, '2026-12'), null).net, -150.1);
});

test('every kind of thing a person can own or owe is counted, with the right sign', () => {
  const keys = Object.keys(P.ASSETS),
    data = empty({ assets: keys.map((type, i) => ({ name: '', type, value: 2 ** (i % 20) })) }),
    net = S.ledger(data, [], null);
  assert.strictEqual(net.groups.flatMap(g => g.list).length, keys.length);
  assert.strictEqual(net.net, total(keys.map((k, i) => (P.ASSETS[k][1] === 'You owe' ? -1 : 1) * 2 ** (i % 20))));
});

// ---- what the app says about itself ----
test('each "How?" adds up to the number on the screen, and the self-check passes in every currency', () => {
  for (const code of COINS) {
    const d = family(code),
      ahead = A.forecast(d.data, d.pic);
    for (const key of ['safe', 'cover', 'emi', 'keep', 'loans', 'ahead']) {
      const w = E.workings(key, { ...d, free: null, ahead });
      w.blocks.forEach(b => near(b.total[1], total(b.rows.map(r => cents(r[1]))) / 100, 0.001, `${code} ${key}`));
    }
    const got = k => E.workings(k, { ...d, free: null, ahead }).blocks[0].total[1];
    near(got('safe'), d.plan.safe, 0.01);
    near(got('emi'), d.plan.emi, 0.01);
    near(got('cover'), S.readyCash(d.data), 0.01);
    near(got('keep'), d.plan.invest + d.plan.goal, 0.01);
    near(got('loans'), total(d.loans.map(l => l.balance)), 0.01);
    near(got('ahead'), ahead.low.v, 0.05, code);
    assert.deepStrictEqual(
      E.selfCheck(d).filter(x => !x.ok),
      [],
      code,
    );
  }
});

test('a number too big to be an amount is refused everywhere, and up to that size every sum is exact', () => {
  const R = require('../src/read.js');
  assert.deepStrictEqual([L.num(L.MOST), L.num('780000099999999999'), L.num(1e13), L.num(Infinity)], [1e12, 0, 0, 0]);
  assert.deepStrictEqual(
    [
      R.readMoney('10,00,00,00,00,000').n,
      R.readMoney('99999999999999'),
      R.readMoney(7.8e17),
      R.readMoney(-1e13),
      R.readMoney(NaN),
    ],
    [1e12, null, null, null, null],
  );
  const d = family('INR');
  d.data.assets = Array.from({ length: 80 }, (_, i) => ({
    name: `Item ${i}`,
    value: L.MOST - i - 0.01 * i,
    type: 'house',
  }));
  const net = S.ledger(d.data, d.loans, d.pic);
  assert.deepStrictEqual(
    E.selfCheck({ ...d, net }).filter(x => !x.ok),
    [],
  );
  d.data.assets[0].value = 7.8e17;
  assert.strictEqual(L.parseData(JSON.stringify(d.data)).assets[0].value, 0);
});

test('the self-check does notice a lost, doubled or changed payment', () => {
  const fails = change => {
    const d = family('INR');
    change(d.data);
    const pic = S.picture(d.data);
    return E.selfCheck({ data: d.data, pic, plan: d.plan, net: null })
      .filter(x => !x.ok)
      .map(x => x.name);
  };
  const at = data => data.tx.findIndex((x, i) => i > 30 && x.b !== undefined && x.v < 0);
  assert.ok(fails(data => data.tx.splice(at(data), 1)).includes('Bank balances'));
  assert.ok(fails(data => data.tx.push({ ...data.tx[at(data)] })).includes('Nothing counted twice'));
  assert.ok(
    fails(data => {
      data.tx[at(data)].v -= 1;
    }).includes('Bank balances'),
  );
});

test('another currency: only the sign and size change, not the logic', () => {
  assert.deepStrictEqual(
    [L.cash(-1234567.4), L.cash(-0.4), L.cash2(-0.5), L.cash2(-0.004), L.short(-250000), L.short(-0.2), L.short(-900)],
    ['−₹12,34,567', '₹0', '−₹0.50', '₹0.00', '−₹2.5L', '₹0', '−₹900'],
  );
  L.setCoin('EUR');
  assert.deepStrictEqual([L.cash(1234567.4), L.cash2(1234.5)], ['€1,234,567', '€1,234.50']);
  L.setCoin('INR');
  assert.deepStrictEqual([L.cash(1234567.4), L.cash2(1234.5)], ['₹12,34,567', '₹1,234.50']);
  const steps = COINS.map(c => family(c).plan.step.key);
  assert.strictEqual(new Set(steps).size, 1, steps.join());
  L.setCoin('INR');
  assert.strictEqual(L.say('Your EMI and SIP'), 'Your EMI and SIP');
  L.setCoin('EUR');
  assert.strictEqual(
    L.say('Your EMI. SIP <input value="EMI">'),
    'Your instalment. Monthly investment <input value="EMI">',
  );
});
