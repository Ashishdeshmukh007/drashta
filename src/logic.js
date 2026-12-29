// Sums only, no screen code. Loaded by index.html and by logic.test.js.
// ---- currency ----
// size: roughly how much of this currency feels like one rupee, so limits such as "ignore anything under 500" stay sensible.
const CURRENCIES = {
  INR: { sign: '₹', name: 'Indian rupee', local: 'en-IN', size: 1 },
  EUR: { sign: '€', name: 'Euro', local: 'en-IE', size: 0.02 },
  USD: { sign: '$', name: 'US dollar', local: 'en-US', size: 0.02 },
  GBP: { sign: '£', name: 'British pound', local: 'en-GB', size: 0.02 },
  AED: { sign: 'AED ', name: 'UAE dirham', local: 'en-AE', size: 0.08 },
  SGD: { sign: 'S$', name: 'Singapore dollar', local: 'en-SG', size: 0.03 },
  AUD: { sign: 'A$', name: 'Australian dollar', local: 'en-AU', size: 0.03 },
  CAD: { sign: 'C$', name: 'Canadian dollar', local: 'en-CA', size: 0.03 },
  CHF: { sign: 'CHF ', name: 'Swiss franc', local: 'en-CH', size: 0.02 },
  SEK: { sign: 'kr ', name: 'Swedish krona', local: 'en-SE', size: 0.2 },
  PLN: { sign: 'zł ', name: 'Polish zloty', local: 'en-PL', size: 0.08 },
  JPY: { sign: '¥', name: 'Japanese yen', local: 'en-JP', size: 3 },
};
const coin = { code: 'INR', hidden: false, ...CURRENCIES.INR };
const setCoin = code =>
  Object.assign(coin, { code: CURRENCIES[code] ? code : 'INR' }, CURRENCIES[code] || CURRENCIES.INR);
// A minus stands before the sign: −₹500. The amount is rounded first, so nobody reads "−₹0".
const signedMoney = (v, more) =>
  coin.hidden
    ? `${coin.sign}••••`
    : `${v < 0 ? '−' : ''}${coin.sign}${Math.abs(v).toLocaleString(coin.local === 'en-IN' ? 'en-IN' : 'en-GB', more)}`;
const cash = n => signedMoney(Math.round(n) || 0);
// To the last paisa or cent, for places where the user compares with paper.
const cash2 = n => signedMoney(Math.round(n * 100) / 100 || 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// Steps are checked after rounding, so 99,960 is 1L and never "100k".
const STEPS = {
  INR: [
    [1e7, 'Cr'],
    [1e5, 'L'],
    [1e3, 'k'],
  ],
  other: [
    [1e9, 'bn'],
    [1e6, 'M'],
    [1e3, 'k'],
  ],
};
function short(n) {
  if (coin.hidden) return cash(n);
  if (n < 0) return Math.round(n) ? `−${short(-n)}` : cash(0);
  const steps = STEPS[coin.code] || STEPS.other,
    at = steps.findIndex(([size]) => Math.round(n) >= size);
  if (at < 0) return cash(n);
  const [size, mark] = steps[at],
    bigger = steps[at - 1];
  return bigger && +(n / size).toFixed(1) * size >= bigger[0]
    ? `${coin.sign}${+(n / bigger[0]).toFixed(1)}${bigger[1]}`
    : `${coin.sign}${+(n / size).toFixed(1)}${mark}`;
}
// Whole percentages that always add up to 100 (or to `points`): the parts that lost most by rounding down get the missing points.
function shares(values, points = 100) {
  const total = values.reduce((s, v) => s + v, 0);
  if (!(total > 0)) return values.map(() => 0);
  const exact = values.map(v => (v / total) * points),
    out = exact.map(Math.floor),
    rest = exact.map((v, i) => v - out[i]),
    top = exact.indexOf(Math.max(...exact));
  // The biggest keeps its usual rounding, because texts name it too. Not when another is almost as big: then the bigger one could show less.
  if (!out.some((v, i) => i !== top && v === out[top])) rest[top] = rest[top] >= 0.5 ? 2 : -1;
  rest
    .map((v, i) => [v, i])
    .sort((a, b) => b[0] - a[0])
    .slice(0, points - out.reduce((s, v) => s + v, 0))
    .forEach(([, i]) => out[i]++);
  return out;
}
const feels = rupees => rupees * coin.size;
const many = (n, one, more = one + 's') => `${n} ${n === 1 ? one : more}`;
// The date on this computer. toISOString would still give yesterday's date early in an Indian morning.
const localDay = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const monthAfter = k => localDay(new Date(+k.slice(0, 4), +k.slice(5, 7), 1)).slice(0, 7);
// Month m of a plan whose month 1 is `next`, as 2027-01 and as a word.
const planMonth = (next, m) => localDay(new Date(+next.slice(0, 4), +next.slice(5, 7) - 2 + m, 1)).slice(0, 7);
const monthWord = k => new Date(k + '-01T00:00').toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
// Every month from the first to the last, also those without payments.
const everyMonth = keys => {
  const l = [...keys].sort(),
    out = l.slice(0, 1);
  while (out.length && out.at(-1) < l.at(-1)) out.push(monthAfter(out.at(-1)));
  return out;
};
// The month as a word, because 05/12 is two different days in Pune and in New York.
const niceDate = d =>
  d ? new Date(d + 'T00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

// Words people use in India, said another way for every other currency. It runs on finished text, so all screens and templates follow.
const WORDS = [
  ['Investments (SIP)', 'Monthly investing'],
  [
    'A SIP in your own name; PPF or NPS for retirement',
    'A monthly investment in your own name; a pension plan for retirement',
  ],
  ['account with sweep-in deposit, or a liquid fund', 'account, or a money market fund'],
  ['index or flexi-cap fund', 'index fund'],
  ['Police verification and agreement', 'Check the tenant and sign an agreement'],
  ['on AmbitionBox and Glassdoor', 'on Glassdoor and similar sites'],
  ['on Naukri and LinkedIn', 'on LinkedIn and job sites'],
  ['EPF, gratuity or company pension', 'Company pension'],
  ['NPS or other pension', 'Private pension'],
  ['Post office, NSC, KVP, SCSS', 'State savings bonds'],
  ['Chit fund or committee', 'Savings club'],
  ['Gold bonds (SGB) or digital gold', 'Gold certificates or digital gold'],
  ['PMS or AIF', 'Managed portfolio'],
  ['REIT or InvIT', 'Property fund (REIT)'],
  ['Insurance policy with a value (LIC, ULIP)', 'Insurance policy with a value'],
  ['Life with savings (LIC, ULIP)', 'Life with savings'],
  ['your PAN, your date of birth, or a mix of name and birth date', 'your date of birth or your customer number'],
  ['UPI app', 'payment app'],
  ['no UPI', 'no payment app'],
  ['to the last rupee', 'to the last cent'],
];
const SHORTS = [
  ['EMI', 'instalment'],
  ['SIP', 'monthly investment'],
];
function say(text, always = false) {
  if (coin.code === 'INR' && !always) return text;
  const swap = t =>
    SHORTS.reduce(
      (s, [word, own]) =>
        s.replace(
          new RegExp(`(^|[>|“"]\\s*|[.?!:]\\s+)?\\b${word}(s?)\\b`, 'g'),
          (m, lead, many) => (lead === undefined ? own : lead + own[0].toUpperCase() + own.slice(1)) + many,
        ),
      WORDS.reduce((s, [a, b]) => s.replaceAll(a, b), t),
    );
  return String(text)
    .split(/(\b(?:value|data-(?:view|set|only|find|rule))="[^"]*"|<textarea[^]*?<\/textarea>)/)
    .map((part, i) => (i % 2 ? part : swap(part)))
    .join(''); // what the user typed stays as it is
}

// How often a typed amount comes, and what that makes in one month.
const OFTEN = {
  month: ['Every month', 1],
  week: ['Every week', 52 / 12],
  two: ['Every 2 weeks', 26 / 12],
  quarter: ['Every 3 months', 1 / 3],
  half: ['Every 6 months', 1 / 6],
  year: ['Once a year', 1 / 12],
};

const STRATEGIES = ['snowball', 'avalanche', 'hybrid'];
// More than this is a stuck key or a reference number, not an amount. Below it every sum stays exact to the paisa.
const MOST = 1e12;
const num = v => {
  const n = Number(typeof v === 'string' ? v.replace(/,/g, '') : v);
  return n > 0 && n <= MOST ? n : 0;
};
const amountOf = v => Math.round(num(v) * 100) / 100; // money has two decimals, so a printed column adds up to the last paisa

function payOrder(debts, extra, strategy) {
  const byBalance = (a, b) => debts[a].balance - debts[b].balance || debts[b].rate - debts[a].rate;
  const byRate = (a, b) => debts[b].rate - debts[a].rate || debts[a].balance - debts[b].balance;
  const all = debts.map((_, i) => i);
  if (strategy === 'snowball') return all.sort(byBalance);
  if (strategy === 'avalanche') return all.sort(byRate);
  // Hybrid: quick wins (gone in about 3 months) first, then highest rate.
  const quick = i => debts[i].balance <= 3 * (extra + debts[i].min);
  return [...all.filter(quick).sort(byBalance), ...all.filter(i => !quick(i)).sort(byRate)];
}

// rate is yearly %, interest is added monthly on the reducing balance.
// once = paid today. from = months before the extra starts. above = the extra is paid only while a loan with a higher rate is alive.
function simulate(list, extraPerMonth, strategy, { once = 0, from = 0, above = -1 } = {}) {
  const debts = list
    .map(d => ({ name: String(d.name ?? ''), balance: num(d.balance), rate: num(d.rate), min: num(d.min) }))
    .filter(d => d.balance > 0);
  // 'minimum' is the do-nothing case: minimum payments only, freed money is not reused.
  const extra = strategy === 'minimum' ? 0 : num(extraPerMonth);
  const least = debts.reduce((sum, d) => sum + d.min, 0),
    budget = least + extra;
  const left = debts.map(d => d.balance);
  const queue = payOrder(debts, extra, strategy);
  const cleared = [],
    rows = [];
  let interest = 0,
    month = 0,
    money = strategy === 'minimum' ? 0 : num(once),
    paid = {};
  const pay = (i, amount) => {
    const p = Math.min(amount, left[i], money);
    if (p <= 0) return;
    left[i] -= p;
    money -= p;
    paid[i] = (paid[i] || 0) + p;
  };
  const close = () =>
    queue.forEach(i => {
      if (left[i] < 0.5 && !cleared.some(c => c.i === i)) {
        left[i] = 0;
        cleared.push({ i, name: debts[i].name, month });
      }
    });
  const row = () => ({ month, paid, bal: left.slice(), left: left.reduce((a, b) => a + b, 0) });
  // Money paid today comes off before any more interest is added.
  if (money) {
    queue.forEach(i => pay(i, money));
    close();
  }
  const today = row();

  while (left.some(v => v > 0)) {
    if (month === 600) return { never: true, months: null, interest: null, budget, debts, cleared, rows, today };
    month++;
    money = month > from && left.some((v, i) => v > 0 && debts[i].rate > above) ? budget : least;
    paid = {};
    left.forEach((v, i) => {
      const added = (v * debts[i].rate) / 1200;
      interest += added;
      left[i] += added;
    });
    queue.forEach(i => pay(i, debts[i].min));
    if (strategy !== 'minimum') queue.forEach(i => pay(i, money));
    close();
    rows.push(row());
  }
  return { never: false, months: month, interest: Math.round(interest), budget, debts, cleared, rows, today };
}

function recommend(results, debtCount) {
  const { snowball, avalanche, hybrid } = results;
  if (!debtCount) return null;
  if (avalanche.never) return { key: null, why: 'These payments do not cover the interest. Raise the extra amount.' };
  if (debtCount === 1)
    return { key: 'avalanche', why: 'With one debt all three are the same. Only the extra amount changes the result.' };
  const costMore = hybrid.interest - avalanche.interest;
  if (
    hybrid.cleared[0].month < avalanche.cleared[0].month &&
    costMore <= Math.min(0.02 * avalanche.interest, feels(2000))
  )
    return {
      key: 'hybrid',
      why: `First debt gone ${hybrid.cleared[0].month ? `in month ${hybrid.cleared[0].month}` : 'today'}, not in month ${avalanche.cleared[0].month}, for almost the same interest.`,
    };
  const saved = snowball.interest - avalanche.interest;
  return {
    key: 'avalanche',
    why: saved > 0 ? `Lowest interest. It saves ${cash(saved)} against Snowball.` : 'Lowest interest of the three.',
  };
}

const SPEND_KEYS = [
  'home',
  'help',
  'groceries',
  'kids',
  'learning',
  'health',
  'family',
  'pets',
  'tax',
  'official',
  'insurance',
  'subscriptions',
  'delivery',
  'impulse',
  'clothes',
  'gadgets',
  'homethings',
  'fitness',
  'care',
  'bills',
  'fees',
  'energy',
  'transport',
  'vehicle',
  'travel',
  'entertainment',
  'gifts',
  'giving',
  'habits',
  'business',
  'lent',
  'small',
  'cash',
  'shops',
  'cardbill',
  'essential',
  'other',
  ...Array.from({ length: 20 }, (_, i) => `own${i + 1}`),
]; // own1 to own20 are the ones the user names
const KIND_KEYS = [
  ...SPEND_KEYS,
  'salary',
  'work',
  'rentin',
  'returns',
  'gift',
  'otherin',
  'transfer',
  'cardpay',
  'emi',
  'invest',
  'refund',
];

// Reads saved or backup data. Returns null if it is not ours, so nothing gets overwritten.
function parseData(text) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!raw || raw.app !== 'finance-app' || !Array.isArray(raw.incomes) || !Array.isArray(raw.debts)) return null;
  const str = v => String(v ?? '').slice(0, 80);
  const list = v => (Array.isArray(v) ? v.slice(0, 500) : []);
  const note = v => String(v ?? '').slice(0, 1000);
  const oneOf = (v, allowed, fallback) => (allowed.includes(v) ? v : fallback);
  const score = v => (Number(v) >= 1 ? Math.min(Math.round(Number(v)), 5) : 3);
  const salary = raw.salary || {};
  const day = v => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : ''),
    month = v => (/^\d{4}-(0[1-9]|1[0-2])$/.test(v) ? v : '');
  const signed = v => (Math.abs(Number(v)) <= MOST ? Math.round(Number(v) * 100) / 100 : 0);
  const blank = v => (v === null || v === undefined || v === '' ? null : num(v)); // empty means "not told", 0 means zero
  const accounts = list(raw.accounts)
    .filter(a => a?.id && day(a.from) && day(a.to))
    .map(a => ({
      id: str(a.id),
      kind: a.kind === 'card' ? 'card' : 'bank',
      bank: str(a.bank),
      last4: String(a.last4 ?? '')
        .replace(/\D/g, '')
        .slice(-4),
      from: day(a.from),
      to: day(a.to),
      balance: signed(a.balance),
      due: amountOf(a.due),
      min: amountOf(a.min),
      periods: list(a.periods)
        .filter(p => day(p?.[0]) && day(p?.[1]))
        .map(p => [p[0], p[1]]),
    }));
  const hand = r => ({
    ...(r?.hand ? { hand: 1 } : {}),
    ...(r?.sheet ? { sheet: /^[a-z]{3,9}$/.test(r.sheet) ? r.sheet : 1 } : {}),
    ...(OFTEN[r?.often] && amountOf(r.each) ? { often: r.often, each: amountOf(r.each) } : {}),
  }); // sheet = the fill-in sheet it came from
  const known = new Set(accounts.map(a => a.id));
  return {
    app: 'finance-app',
    sample: raw.sample === true,
    currency: CURRENCIES[raw.currency] ? raw.currency : 'INR',
    who: str(raw.who), // the name on the printed report
    own: list(raw.own).slice(0, 20).map(str).filter(Boolean),
    both: raw.both === true, // income and spending filled in by hand are other money than the bank files show
    policies: list(raw.policies).map(r => ({
      name: str(r?.name),
      kind: /^[a-z]{3,12}$/.test(r?.kind) ? r.kind : 'other',
      cover: amountOf(r?.cover),
      premium: amountOf(r?.premium),
      renew: day(r?.renew),
      who: str(r?.who),
      ...hand(r),
    })),
    notes: { papers: note(raw.notes?.papers), people: note(raw.notes?.people), other: note(raw.notes?.other) },
    capital: amountOf(raw.capital),
    hours: num(raw.hours),
    household: num(raw.household),
    budget: amountOf(raw.budget),
    skills: String(raw.skills ?? '').slice(0, 300),
    ownsProperty: raw.ownsProperty === true,
    stepUp: raw.stepUp === true,
    goal: oneOf(raw.goal, ['emergency', 'travel', 'investment', 'home', 'debt'], 'emergency'),
    goalAmount: amountOf(raw.goalAmount),
    leaks: list(raw.leaks).map(r => ({
      name: str(r?.name),
      spend: amountOf(r?.spend),
      category: oneOf(r?.category, SPEND_KEYS, 'other'),
      ...hand(r),
    })),
    ideas: list(raw.ideas).map(r => ({
      name: str(r?.name),
      scores: Object.fromEntries(
        ['ease', 'speed', 'demand', 'competition', 'margin', 'scale', 'skills', 'risk'].map(k => [
          k,
          score(r?.scores?.[k]),
        ]),
      ),
    })),
    salary: {
      role: str(salary.role),
      industry: str(salary.industry),
      years: num(salary.years),
      current: amountOf(salary.current),
      target: amountOf(salary.target),
    },
    checks: Object.fromEntries(
      Object.entries(raw.checks || {}).filter(([k, v]) => /^[a-z0-9-]{1,40}$/.test(k) && v === true),
    ),
    accounts,
    // shortcut: 100,000 payments, more than the browser store can hold (roughly 5 MB), so nothing is dropped quietly.
    tx: (Array.isArray(raw.tx) ? raw.tx : [])
      .filter(x => known.has(x?.a) && day(x.d) && signed(x.v))
      .slice(-100000)
      .map(x => ({
        a: x.a,
        d: x.d,
        t: str(x.t),
        v: signed(x.v),
        ...(Number.isFinite(x.b) ? { b: x.b } : {}),
        ...(/^\d{5}$/.test(x.r) ? { r: x.r } : {}),
        ...(x.o ? { o: 1 } : {}),
        ...(x.m ? { m: 1 } : {}),
        ...(x.off ? { off: 1 } : {}),
        ...(KIND_KEYS.includes(x.k) ? { k: x.k, ...(x.one ? { one: 1 } : {}) } : {}),
      })), // one = the user named only this payment, not everything with its name
    rules: Object.fromEntries(
      Object.entries(raw.rules || {}).filter(
        ([k, v]) => /^[\p{L}\p{M}\p{N}]{0,24}[+-]$/u.test(k) && KIND_KEYS.includes(v),
      ),
    ),
    funds: list(raw.funds).map(r => ({
      name: str(r?.name),
      units: num(r?.units),
      nav: num(r?.nav),
      value: amountOf(r?.value),
      cost: amountOf(r?.cost),
      date: day(r?.date),
      source: str(r?.source),
    })),
    assets: (Array.isArray(raw.assets) ? raw.assets.slice(0, 500) : []).map(r => ({
      name: str(r?.name),
      value: amountOf(r?.value),
      type: /^[a-z]{2,12}$/.test(r?.type) ? r.type : '',
      cost: amountOf(r?.cost),
      date: day(r?.date),
      ...(amountOf(r?.monthly) ? { monthly: amountOf(r.monthly) } : {}),
      ...hand(r),
      ...(r?.auto ? { auto: str(r.auto) } : {}),
    })),
    invest: amountOf(raw.invest),
    waved: list(raw.waved).map(str),
    incomes: raw.incomes.map(r => ({
      name: str(r?.name),
      amount: amountOf(r?.amount),
      ...(KIND_KEYS.includes(r?.kind) ? { kind: r.kind } : {}),
      ...hand(r),
    })),
    expenses: amountOf(raw.expenses),
    saved: amountOf(raw.saved),
    extra: blank(raw.extra) && amountOf(raw.extra),
    once: blank(raw.once) && amountOf(raw.once), // null = follow the plan
    debts: raw.debts.map(r => ({
      name: str(r?.name),
      balance: amountOf(r?.balance),
      rate: blank(r?.rate),
      min: amountOf(r?.min),
      left: num(r?.left),
      leftFrom: month(r?.leftFrom) || (month(r?.leftAt) && monthAfter(r.leftAt)),
      /* leftAt: older files kept the month of the answer */ ...hand(r),
      ...(r?.auto ? { auto: str(r.auto) } : {}),
    })),
    done: Object.fromEntries(Object.entries(raw.done || {}).filter(([k, v]) => /^\d{4}-\d{2}$/.test(k) && v === true)),
  };
}

// The made-up family, with amounts that look normal in another currency.
function inCoin(d, size) {
  const m = n => Math.round(n * size * 100) / 100,
    r = n => Math.round(n * size),
    all = (l, ks) =>
      l.forEach(x =>
        ks.forEach(k => {
          if (x[k]) x[k] = m(x[k]);
        }),
      );
  const run = {},
    was = {}; // the balance is added up again, or rounding each payment would break it by a cent
  d.tx.forEach(x => {
    const v = m(x.v);
    if (x.b !== undefined) {
      const follows = x.a in run && Math.abs(was[x.a] + x.v - x.b) < 0.01;
      was[x.a] = x.b;
      run[x.a] = x.b = follows ? Math.round((run[x.a] + v) * 100) / 100 : m(x.b);
    }
    x.v = v;
  });
  d.accounts.forEach(a => {
    a.balance = a.id in run && Math.abs(was[a.id] - a.balance) < 0.01 ? run[a.id] : m(a.balance);
  });
  all(d.accounts, ['due', 'min']);
  all(d.funds, ['value', 'cost', 'nav']);
  all(d.assets, ['value', 'cost']);
  all(d.policies, ['cover', 'premium']);
  all(d.incomes, ['amount']);
  all(d.leaks, ['spend']);
  all(d.debts, ['balance', 'min']);
  all([d.salary], ['current', 'target']);
  ['capital', 'budget', 'goalAmount', 'expenses', 'saved', 'invest'].forEach(k => {
    d[k] = r(d[k]);
  });
  return d;
}

if (typeof module !== 'undefined')
  module.exports = {
    localDay,
    monthAfter,
    planMonth,
    monthWord,
    everyMonth,
    niceDate,
    short,
    many,
    CURRENCIES,
    coin,
    setCoin,
    cash,
    cash2,
    shares,
    feels,
    say,
    OFTEN,
    SPEND_KEYS,
    STRATEGIES,
    MOST,
    num,
    amountOf,
    simulate,
    recommend,
    parseData,
    inCoin,
  };
