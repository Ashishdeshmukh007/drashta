// Looking forward: the next weeks in the bank, bad days, what changed in a month, and reminders. No screen code.
const AH =
  typeof module !== 'undefined'
    ? { ...require('./sense.js'), ...require('./plans.js'), ...require('./logic.js') }
    : { ruleKey, daysBetween, median, CATEGORIES, MUST, placeOf, inKind, yearlyBills };
const dayAfter = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const inMonth = (y, m, day) =>
  `${y}-${String(m).padStart(2, '0')}-${String(Math.min(day, new Date(y, m, 0).getDate())).padStart(2, '0')}`;

// Dates a monthly thing falls on, after `from` up to `to`, leaving out the month it was already paid in.
function monthlyDates(day, last, from, to) {
  const out = [];
  let [y, m] = from.split('-').map(Number);
  for (; ; m === 12 ? (y++, (m = 1)) : m++) {
    const d = inMonth(y, m, day);
    if (d > to) return out;
    if (d > from && d.slice(0, 7) !== last.slice(0, 7)) out.push(d);
  }
}

// Money that comes in every month on about the same day. Irregular income is left out, so the forecast is on the careful side.
function steadyIncome(pic) {
  const by = {};
  pic.list
    .filter(x => x.v > 0 && ['salary', 'work', 'rentin', 'returns'].includes(x.kind))
    .forEach(x => (by[AH.ruleKey(x.who, 1)] ??= []).push(x));
  return Object.values(by)
    .filter(l => {
      const months = new Set(l.map(x => x.d.slice(0, 7))).size,
        days = l.map(x => +x.d.slice(8)),
        mid = AH.median(days);
      return (
        months >= 3 &&
        l.length === months &&
        AH.median(days.map(d => Math.abs(d - mid))) <= 3 &&
        AH.daysBetween(l.at(-1).d, pic.to) < 45
      );
    })
    .map(l => ({
      who: l.at(-1).who,
      day: AH.median(l.map(x => +x.d.slice(8))),
      last: l.at(-1).d,
      amount: AH.median(l.slice(-3).map(x => x.v)),
    }));
}

// The bank balance day by day, starting from the last statement. Everything here is a careful guess and is shown as one.
function forecast(data, pic, days = 35) {
  const banks = data.accounts.filter(a => a.kind === 'bank' && a.balance),
    start = pic?.to;
  if (!start || !banks.length || AH.daysBetween(pic.from, pic.to) < 85) return null;
  const isBank = new Set(banks.map(a => a.id)),
    end = dayAfter(start, days),
    events = [];
  const fixed = pic.repeats.filter(r => isBank.has(r.a) && AH.daysBetween(r.last, start) < 45);
  fixed.forEach(r =>
    monthlyDates(r.day, r.last, start, end).forEach(d => events.push({ d, who: r.who, v: -r.amount })),
  );
  steadyIncome(pic).forEach(r =>
    monthlyDates(r.day, r.last, start, end).forEach(d => events.push({ d, who: r.who, v: r.amount })),
  );
  AH.yearlyBills(data, pic, start).forEach(y => {
    if (y.d <= end) events.push({ d: y.d, who: y.who, v: -y.amount });
  });
  // Bills are usually due about 20 days after the card statement.
  const cards = data.accounts.filter(
    a =>
      a.kind === 'card' &&
      a.due > 0 &&
      !pic.list.some(
        x => x.v < 0 && isBank.has(x.a) && x.kind === 'cardpay' && x.d > a.to && Math.abs(-x.v - a.due) < 1,
      ),
  );
  cards.forEach(a => {
    const d = dayAfter(a.to, 20);
    events.push({ d: d > start ? d : dayAfter(start, 1), who: `${a.bank} card bill`, v: -a.due });
  });
  // Everything else that leaves the bank: the middle one of the last three 30-day stretches, so one big purchase does not bend it.
  const known = new Set(fixed.map(r => r.key)),
    dues = cards.reduce((s, a) => s + a.due, 0);
  const loose = [0, 1, 2].map(k => {
    const to = dayAfter(start, -30 * k),
      from = dayAfter(to, -30),
      part = pic.list.filter(x => isBank.has(x.a) && x.v < 0 && x.d > from && x.d <= to);
    const plain = part.filter(
        x => !['transfer', 'cardpay', 'emi', 'invest'].includes(x.kind) && !known.has(AH.ruleKey(x.who, -1)),
      ),
      bills = part.filter(x => x.kind === 'cardpay');
    return plain.reduce((s, x) => s - x.v, 0) + Math.max(bills.reduce((s, x) => s - x.v, 0) - dues, 0);
  });
  const perDay = Math.round(AH.median(loose) / 30);
  let left = banks.reduce((s, a) => s + a.balance, 0);
  const path = [{ d: start, v: left }];
  for (let n = 1; n <= days; n++) {
    const d = dayAfter(start, n);
    left = Math.round((left + events.filter(e => e.d === d).reduce((s, e) => s + e.v, 0) - perDay) * 100) / 100;
    path.push({ d, v: left });
  }
  return {
    path,
    perDay,
    days,
    start: path[0],
    events: events.filter(e => e.d <= end).sort((a, b) => (a.d < b.d ? -1 : 1)),
    low: path.reduce((a, b) => (b.v < a.v ? b : a)),
    end: path.at(-1),
  };
}

// Monthly payment that clears a loan in this many months.
function emiFor(balance, months, rate) {
  const r = rate / 1200;
  return r ? (balance * r) / (1 - (1 + r) ** -months) : balance / months;
}

// Bad days: the largest income stops, a sudden bill, and rates going up.
function stress({ incomes, must, emi, ready, loans, bill }) {
  const total = incomes.reduce((s, i) => s + i.amount, 0),
    top = incomes.reduce((a, b) => (b.amount > a.amount ? b : a), { name: '', amount: 0 });
  const gap = must + emi - (total - top.amount),
    after = ready - bill,
    need = must + emi;
  const floating = loans.filter(l => l.left > 0 && l.balance > 0 && /home|hous|\bhfl\b|flat|mortgage/i.test(l.name));
  return {
    top,
    gap,
    months: gap > 0 ? Math.max(ready, 0) / gap : Infinity,
    bill,
    after,
    afterMonths: need > 0 ? Math.max(after, 0) / need : Infinity,
    rise: floating.map(l => ({
      name: l.name,
      more: emiFor(l.balance, l.left, l.rate + 1) - emiFor(l.balance, l.left, l.rate),
    })),
  };
}

// Totals of one month up to a day in it, so half of December is compared with half of November.
function monthSums(pic, key, upto = 31) {
  const m = { in: 0, spend: 0, emi: 0, invest: 0, by: {} };
  pic.list.forEach(x => {
    if (x.d.slice(0, 7) !== key || +x.d.slice(8) > upto) return;
    const k = AH.placeOf(x);
    if (k === 'in') m.in += x.v;
    else if (k === 'emi' || k === 'invest') m[k] -= x.v;
    else if (k !== 'own') {
      m.spend -= x.v;
      m.by[k] = (m.by[k] || 0) - x.v;
    }
  });
  return m;
}

// "Usual" is the middle one of up to three months before, so one odd month does not count as usual.
function monthReview(pic, key) {
  const keys = Object.keys(pic.months).sort(),
    at = keys.indexOf(key),
    before = keys.slice(Math.max(at - 3, 0), at).filter(k => k !== keys[0] || pic.from.slice(8) <= '03');
  if (at < 0 || !before.length) return null;
  const last = new Date(+key.slice(0, 4), +key.slice(5), 0).getDate(),
    upto = key === pic.to.slice(0, 7) && +pic.to.slice(8) < last - 2 ? +pic.to.slice(8) : 31;
  const m = monthSums(pic, key, upto),
    old = before.map(k => monthSums(pic, k, upto));
  const usual = f => {
    const l = old.map(f).sort((a, b) => a - b),
      n = l.length;
    return (l[(n - 1) >> 1] + l[n >> 1]) / 2;
  };
  const kinds = [...new Set([m, ...old].flatMap(x => Object.keys(x.by)))];
  const moves = kinds
    .map(k => {
      const now = m.by[k] || 0,
        was = usual(x => x.by[k] || 0);
      return { kind: k, now, was, diff: now - was };
    })
    .sort((a, b) => b.diff - a.diff);
  const kept = x => x.in - x.spend - x.emi,
    seen = new Set(pic.list.filter(x => x.v < 0 && x.d.slice(0, 7) < key).map(x => x.who)),
    first = {};
  pic.list.forEach(x => {
    if (x.v < 0 && x.d.slice(0, 7) === key && !seen.has(x.who) && !['transfer', 'cardpay'].includes(x.kind))
      first[x.who] = (first[x.who] || 0) - x.v;
  });
  const fresh = Object.entries(first).sort((a, b) => b[1] - a[1])[0];
  return {
    ...m,
    kept: kept(m),
    wasSpend: usual(x => x.spend),
    wasKept: usual(kept),
    months: before.length,
    upto,
    up: moves.filter(x => x.diff > 0).slice(0, 3),
    down: moves
      .filter(x => x.diff < 0)
      .slice(-3)
      .reverse(),
    fresh: fresh ? { who: fresh[0], amount: fresh[1] } : null,
  };
}

// ---- filters ----
// A place is what one colour in a chart stands for: in, out, spend, must, free, emi, invest, own, or one kind of spending or income.
function inPlace(x, p) {
  const k = AH.placeOf(x),
    spent = !['in', 'emi', 'invest', 'own'].includes(k);
  if (p === 'out') return k !== 'in' && k !== 'own';
  if (p === 'spend') return spent;
  if (p === 'must' || p === 'free') return spent && AH.MUST.includes(k) === (p === 'must');
  return k === p || (k === 'in' && AH.inKind(x) === p);
}
// Payments that fit every filter in view. A chart leaves its own filter out (skip), so its other bars stay there to tap.
const FITS = {
  month: (x, v) => x.d.startsWith(v),
  place: inPlace,
  who: (x, v) => x.who === v,
  account: (x, v) => x.a === v,
};
function sift(list, view, skip) {
  const on = Object.keys(FITS).filter(k => view[k] && k !== skip),
    left = list.filter(x => on.every(k => FITS[k](x, view[k])));
  return view.text ? findPayments(left, view.text)?.hits || left : left;
}
// Totals to the last paisa. Your own money going from one account to another is kept apart, as in every chart.
function sumUp(list) {
  const t = { out: 0, in: 0, own: 0 };
  list.forEach(x => {
    t[AH.placeOf(x) === 'own' ? 'own' : x.v < 0 ? 'out' : 'in'] += Math.round(Math.abs(x.v) * 100);
  });
  return { out: t.out / 100, in: t.in / 100, own: t.own / 100, net: (t.in - t.out) / 100 };
}
// One bar for each name or kind, largest first.
function piles(list, key) {
  const by = new Map();
  list.forEach(x => {
    const k = key(x);
    by.set(k, (by.get(k) || 0) + Math.round(x.v * 100));
  });
  return [...by].map(([k, v]) => ({ k, v: v / 100 })).sort((a, b) => Math.abs(b.v) - Math.abs(a.v));
}
// The month chart for any list of payments, in the same shape as the months of picture().
function monthsOf(list) {
  const out = {};
  list.forEach(x => {
    const m = (out[x.d.slice(0, 7)] ??= { in: 0, spend: 0, emi: 0, invest: 0, own: 0 }),
      k = AH.placeOf(x);
    if (k === 'in') m.in += x.v;
    else if (k === 'own') m.own += Math.abs(x.v);
    else m[k === 'emi' || k === 'invest' ? k : 'spend'] -= x.v;
  });
  return out;
}

// Every word must be found in the name, the bank's text or the amount.
function findPayments(list, text) {
  const words = text
    .toLowerCase()
    .replace(/(\d),(?=\d)/g, '$1')
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return null;
  const hits = list.filter(x => {
    const hay = `${x.who} ${x.t} ${AH.CATEGORIES[x.kind]?.name || x.kind} ${x.d}`.toLowerCase(),
      sum = String(Math.abs(x.v));
    return words.every(w => hay.includes(w) || sum.startsWith(w));
  });
  const paise = l => l.reduce((s, x) => s + Math.round(Math.abs(x.v) * 100), 0) / 100;
  return {
    hits: hits.sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : b.i - a.i)),
    out: paise(hits.filter(x => x.v < 0)),
    in: paise(hits.filter(x => x.v > 0)),
    months: new Set(hits.map(x => x.d.slice(0, 7))).size,
  };
}

// Reminders for any calendar app, one day before each payment.
function calendar(items, stamp) {
  const safe = s =>
      String(s)
        .replace(/([\\;,])/g, '\\$1')
        .replace(/\s+/g, ' ')
        .slice(0, 60),
    plain = d => d.replace(/-/g, '');
  const events = items.flatMap((x, i) => {
    const day = +x.d.slice(8),
      first = x.yearly ? x.d : `${x.d.slice(0, 8)}${String(Math.min(day, 28)).padStart(2, '0')}`; // the 28th exists in every month
    return [
      'BEGIN:VEVENT',
      `UID:finance-${i}-${plain(first)}@local`,
      `DTSTAMP:${plain(stamp)}T000000Z`,
      `DTSTART;VALUE=DATE:${plain(first)}`,
      `RRULE:FREQ=${x.yearly ? 'YEARLY' : 'MONTHLY'}`,
      `SUMMARY:${safe(x.text)}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${safe(x.text)}`,
      'TRIGGER:-P1D',
      'END:VALARM',
      'END:VEVENT',
    ];
  });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Drashta//EN', ...events, 'END:VCALENDAR', ''].join('\r\n');
}

if (typeof module !== 'undefined')
  module.exports = {
    monthlyDates,
    steadyIncome,
    forecast,
    emiFor,
    stress,
    monthSums,
    monthReview,
    inPlace,
    sift,
    sumUp,
    piles,
    monthsOf,
    findPayments,
    calendar,
  };
