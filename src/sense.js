// Makes sense of the payments: who, what for, what is only your own money moving, and what to do next. No screen code.
const PL =
  typeof module !== 'undefined'
    ? require('./plans.js')
    : {
        CATEGORIES,
        MUST,
        guessCategory,
        rankLeaks,
        inr,
        ASSETS,
        assetType,
        READY,
        round100,
        WITH_AMOUNT,
        savingsPlan,
        ladder,
      };
const CU =
  typeof module !== 'undefined'
    ? require('./logic.js')
    : { coin, feels, monthAfter, niceDate, STRATEGIES, simulate, recommend };

// [name, in India, elsewhere]
const LOAN_RATES = [
  [/card/i, 42, 20],
  [/no.?cost|family|friend/i, 0, 0],
  [/home|housing|\bhfl\b|flat|plot|mortgage/i, 8.5, 4.5],
  [/gold|muthoot|manappuram/i, 12, 12],
  [/car|auto|vehicle/i, 10, 7],
  [/bike|wheeler|scooter/i, 18, 9],
  [/education|student/i, 10.5, 5],
  [/phone|bajaj|consumer/i, 16, 12],
  [/./, 15, 9],
];
// Typical yearly rates, used only when the user leaves the box empty, and always shown as a guess.
const guessRate = name => LOAN_RATES.find(([re]) => re.test(name || 'loan'))[CU.coin.code === 'INR' ? 1 : 2];
const rateOf = d => d.rate ?? guessRate(d.name);

const monthsBetween = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + +b.slice(5, 7) - +a.slice(5, 7);
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
// What is still owed on a loan with this monthly payment and this many months left.
function owedFrom(emi, months, rate) {
  const r = rate / 1200;
  return Math.floor(r ? (emi * (1 - (1 + r) ** -months)) / r : emi * months); // rounded down, or the last rupee would need one more month
}

// ---- who was paid ----
const JUNK =
  /^(upi|dr|cr|debit|credit|neft|imps|rtgs|pos|ach|nach|ecs|d|c|p2m|p2a|p2p|to|by|transfer|payment|pay|paid|via|from|ref|no|inb|mob|ib|bil|bbps|onl|eba|txn|si|vps|ips|auto ?pay|collect|request|sent|using|phonepe|gpay|google ?pay|paytm|paytmqr|yes bank|[a-z]{4}0[a-z0-9]{6}|[a-z]{4}0?|\d+|[\dx*]+|ye?s?b|hdfc|icic|icici|sbin|sbi|utib|axis|kkbk|kotak|sepa|core|(basis|folge|erst|einmal)?lastschrift|kartenzahlung|(online)?[üu]e?berweisung|[üu]e?bertrag|gutschrift|dauerauftrag|auftraggeber|empf[äa]e?nger|buchungstext|kauf|incasso|overboeking|betaalautomaat|carte|cb|vir|virement|prlv|pr[ée]l[èe]vement|paiement|achat|pagamento|pago|compra|tarjeta|recibo|transferencia)$/i;
const junk = p => p.split(' ').every(w => JUNK.test(w)) || JUNK.test(p);
const nice = s =>
  s
    .toLowerCase()
    .replace(/(?<![\p{L}\p{M}\p{N}'])\p{L}/gu, c => c.toUpperCase())
    .replace(/\b(hdfc|sbi|lic|hfl|icici|idfc|pvr|kfc|bpcl|hpcl|hp|fd|llp|rk|sip|emi|gst|igst)\b/gi, c =>
      c.toUpperCase(),
    );
function payee(text) {
  const tidy = String(text)
    .replace(/[\w.]+@\w+/g, ' ')
    .replace(
      /\b(to|by) transfer\b|\bach [dc]\b|\bpos \S*x\S*|(?<![\w/.])\d{1,2}[/.]\d{1,2}([/.]\d{2,4})?(?![\w/.])/gi,
      ' ',
    );
  const [name, ...rest] = String(text).split(' · '); // the bank gave the name its own column
  const parts = tidy.split(/\s*[-/|:*_]\s*/).map(p => p.replace(/\s+/g, ' ').trim());
  const full = rest.length
    ? name
    : parts.find(p => p.length > 2 && !junk(p) && !/^\d/.test(p)) ||
      parts.find(p => p.length > 1 && !junk(p)) ||
      tidy.trim();
  const words = full
    .replace(
      /^((ib|inb|cc|bil|onl|si|nt|refund|card (payment|purchase)( to)?|direct debit( payment)?( to)?|standing order( to)?|bill payment( to)?|faster payments?( receipt)?( to| from)?|carte|cb|vir|virement|prlv|sepa)\b\s*)+/i,
      '',
    )
    .replace(/ on \d{1,2} [a-z]{3}\b.*$/i, '')
    .replace(/\b(upi|neft|imps|pvt|private|ltd|limited|gmbh|sarl|plc|com|www|payments?|autopay|mandate)\b\.?/gi, ' ')
    .replace(/[^\p{L}\p{M}\p{N}&' ]+/gu, ' ')
    .replace(/\b\w*\d{3,}\w*\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(
      /(?<! of) (india|in|mumbai|pune|bangalore|bengaluru|gurgaon|gurugram|delhi|new delhi|noida|hyderabad|chennai|kolkata|ahmedabad|jaipur)$/i,
      '',
    );
  return (
    nice(
      (words || full)
        .slice(0, 32)
        .replace(/ (emi|int|loan int|si)$/i, '')
        .trim(),
    ) || 'Unknown'
  );
}
const ruleKey = (name, value) =>
  name
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]/gu, '')
    .slice(0, 24) + (value > 0 ? '+' : '-');

// ---- what it was for ----
const IN_KINDS = {
  salary: 'Salary',
  work: 'Freelance or business',
  rentin: 'Rent you receive',
  returns: 'Interest and dividends',
  gift: 'Family or friends',
  otherin: 'Other money in',
};
const INVEST =
  /\bsip\b|mutual ?f|\bmf\b|bse ?(star|ltd|limited)|\biccl\b|indian clearing|nse clearing|zerodha|\bgroww\b|kuvera|\bcams\b|kfin|\bppf\b|\bnps\b|upstox|\bamc\b|sukanya|recurring dep|\brd\b instal|fixed dep|angel (one|brok)|5paisa|smallcase|indmoney|wazirx|coindcx|trade republic|scalable cap|\bdegiro\b|vanguard|\betoro\b|sparplan|robinhood|\bschwab\b|fidelity inv|hargreaves|trading 212|interactive brokers|coinbase|binance|bitpanda/i;
const LOAN =
  /\bemi\b|\bloan|housing fin|\bhfl\b|bajaj fin|muthoot|manappuram|fincorp|finserv|home fin|cholamandalam|tata capital|lic ?h|capital first|hdb fin|\bkredit(?!karte)|darlehen|hypothe[kc]|mortgage/i;
const CARDPAY =
  /credit ?card|card (bill|pay)|cc ?(bill|pay)|\bcred\b|cardpay|billdesk.*card|autopay.*card|\bsbi ?card|kreditkarte|american express|\bamex\b|barclaycard/i;
const OWN =
  /\bself\b|own (a\/?c|account)|\bto own\b|sweep|\bfd\b (open|book|clos)|\b(to|from) [fr]d\b|closure proceeds|\b[fr]d (no|number|a\/?c)\b|umbuchung|sparkonto|tagesgeld|spaarrekening|virement interne|\bto savings\b/i;

// Money that goes out is never a salary or a refund you got. A sheet or an old answer that says so is not used.
const canBe = (kind, v) => v > 0 || (!(kind in IN_KINDS) && kind !== 'refund');

function kindOf(tx, account, rules) {
  if (tx.k && canBe(tx.k, tx.v)) return tx.k; // the user wrote it in the template
  const name = payee(tx.t),
    rule = rules[ruleKey(name, tx.v)];
  if (rule && canBe(rule, tx.v)) return rule;
  const t = tx.t;
  if (tx.o) return 'transfer';
  if (tx.v > 0) {
    if (account?.kind === 'card')
      return /payment|received|thank|autopay|neft|upi|bbps/i.test(t)
        ? 'cardpay'
        : PL.guessCategory(t) === 'other'
          ? 'refund'
          : PL.guessCategory(t);
    if (
      /salary|payroll|\bsal\b|gehalt|\blohn\b|\blön\b|salaire|salaris|\bn[oó]mina\b|stipendio|\bwages?\b|wynagrodzenie/i.test(
        t,
      )
    )
      return 'salary';
    if (/refund|reversal|cashback|\brev\b|erstattung|remboursement|terugbetaling|reembolso|rimborso/i.test(t)) {
      const c = PL.guessCategory(t);
      return ['other', 'fees'].includes(c) ? 'refund' : c;
    }
    if (/dividend|\bdiv\b|int\.? ?(pd|paid|cr)|interest|\bzinsen\b/i.test(t)) return 'returns';
    if (/\brent\b|\bmiete\b|\bhuur\b|\bloyer\b|\balquiler\b/i.test(t)) return 'rentin';
    if (OWN.test(t)) return 'transfer';
    return 'asking';
  }
  if (account?.kind !== 'card' && CARDPAY.test(t)) return 'cardpay';
  if (OWN.test(t)) return 'transfer';
  if (/return|bounce|\brtn\b/i.test(t) && /charge|chg/i.test(t)) return 'fees';
  if (INVEST.test(t)) return 'invest';
  if (LOAN.test(t)) return 'emi';
  // A bank or lender collecting by itself every month is nearly always an EMI; the loan question lets the user say no.
  if (/^ach\b/i.test(t) && /\bbank (ltd|limited)\b/i.test(t)) return 'emi';
  const named = PL.guessCategory(name),
    c = named === 'other' ? PL.guessCategory(t) : named;
  if (c !== 'other') return c;
  return /mandate ?ex|autopay/i.test(t) ? 'subscriptions' : tx.m ? 'shops' : 'asking';
}

const LOOSE = ['asking', 'transfer', 'cardpay', 'gift', 'otherin'];
const spendKey = x => (x.kind === 'refund' ? x.back || 'other' : x.kind === 'asking' ? 'other' : x.kind);
const isSpend = k => k in PL.CATEGORIES || k === 'asking' || k === 'refund';
// The one place a payment counts in: own (only moved between your accounts), in, emi, invest or a kind of spending.
// Money from a loan you took or an investment you sold is no income either: it only moved.
// Totals, charts and filtered lists all ask this, so a list always adds up to the bar it was opened from.
const placeOf = x =>
  x.kind === 'transfer' || x.kind === 'cardpay' || (x.v > 0 && (x.kind === 'emi' || x.kind === 'invest'))
    ? 'own'
    : x.v > 0 && (!isSpend(x.kind) || x.kind === 'asking')
      ? 'in'
      : x.kind === 'emi' || x.kind === 'invest'
        ? x.kind
        : spendKey(x);
const inKind = x => (x.kind === 'asking' ? 'otherin' : x.kind);

// Adds a kind and payee to each payment and pairs up money that only moved between your own accounts.
function label(data) {
  const accounts = Object.fromEntries(data.accounts.map(a => [a.id, a]));
  const list = data.tx.map((x, i) => ({ ...x, i, who: payee(x.t), kind: kindOf(x, accounts[x.a], data.rules) }));
  // Money from the employer that is not marked "salary" still comes from work.
  const bosses = new Set(
    list
      .filter(x => x.kind === 'salary')
      .flatMap(x =>
        x.who
          .split(' ')
          .filter(w => w.length > 4)
          .slice(0, 1),
      ),
  );
  list.forEach(x => {
    if (x.kind === 'asking' && x.v > 0 && x.who.split(' ').some(w => bosses.has(w))) x.kind = 'salary';
  });
  const incoming = new Map();
  list
    .filter(x => x.v > 0 && LOOSE.includes(x.kind))
    .forEach(x => {
      const k = Math.round(x.v * 100);
      incoming.set(k, [...(incoming.get(k) || []), x]);
    });
  const byRef = new Map(list.filter(x => x.v > 0 && x.r).map(x => [x.r + Math.round(x.v * 100), x]));
  list
    .filter(x => x.v < 0)
    .forEach(x => {
      const sure = x.r && byRef.get(x.r + Math.round(-x.v * 100)),
        near = LOOSE.includes(x.kind) ? incoming.get(Math.round(-x.v * 100)) || [] : [];
      const pair = (sure ? [sure] : near)
        .filter(y => y.pair === undefined && y.a !== x.a && Math.abs(daysBetween(x.d, y.d)) <= 4)
        .sort((p, q) => Math.abs(daysBetween(x.d, p.d)) - Math.abs(daysBetween(x.d, q.d)))[0];
      if (!pair) return;
      pair.pair = x.i;
      x.pair = pair.i;
      x.kind = pair.kind = accounts[pair.a]?.kind === 'card' ? 'cardpay' : 'transfer';
    });
  // A card bill whose card we cannot see inside is itself the spend.
  // (A payment made after the newest card statement is fine: its other half is just not printed yet.)
  const cards = data.accounts.filter(a => a.kind === 'card'),
    later = d => cards.some(c => d >= c.to || d <= c.from);
  list.forEach(x => {
    if (x.kind === 'cardpay' && x.v < 0 && x.pair === undefined && accounts[x.a]?.kind !== 'card' && !later(x.d))
      x.kind = 'cardbill';
  });
  return list;
}

// Months a statement covers from first to last day; averages use only these.
function fullMonths(account) {
  const out = [];
  let [y, m] = account.from.split('-').map(Number);
  for (; ; m === 12 ? (y++, (m = 1)) : m++) {
    const first = `${y}-${String(m).padStart(2, '0')}-01`,
      end = new Date(y, m, 0).getDate(),
      last = first.slice(0, 8) + end;
    if (first > account.to) return out;
    // A gap of a few days at the edge is a weekend, not a missing month.
    if (daysBetween(account.from, first) >= -3 && daysBetween(last, account.to) >= -3) out.push(first.slice(0, 7));
  }
}

function median(list) {
  const s = [...list].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
}

// Same payee, about the same amount, month after month.
function findRepeats(list) {
  const groups = new Map();
  list
    .filter(x => x.v < 0 && !['transfer', 'cardpay', 'cardbill', 'cash', 'asking'].includes(x.kind))
    .forEach(x => {
      const near = [...groups.values()].find(
        g =>
          g.key === ruleKey(x.who, -1) &&
          Math.abs(-x.v / g.amount - 1) < 0.35 &&
          !g.items.some(i => i.d.slice(0, 7) === x.d.slice(0, 7)),
      );
      if (near) {
        near.items.push(x);
        near.amount = -x.v;
      } else groups.set(groups.size, { key: ruleKey(x.who, -1), who: x.who, kind: x.kind, amount: -x.v, items: [x] });
    });
  return [...groups.values()]
    .filter(g => {
      const months = new Set(g.items.map(x => x.d.slice(0, 7))).size,
        days = g.items.map(x => +x.d.slice(8));
      const steady = median(days.map(d => Math.abs(d - median(days)))) <= 3;
      return (
        months >= 3 &&
        steady &&
        !['groceries', 'delivery', 'transport', 'impulse', 'entertainment', 'fees', 'small', 'other'].includes(g.kind)
      );
    })
    .map(g => ({
      key: g.key,
      who: g.who,
      kind: g.kind,
      amount: g.amount,
      first: -g.items[0].v,
      day: median(g.items.map(x => +x.d.slice(8))),
      last: g.items.at(-1).d,
      count: g.items.length,
      a: g.items.at(-1).a,
    }));
}

// Everything the screens need from the statements.
function picture(data) {
  if (!data.tx.length) return null;
  // Payments the user deleted are named and paired like all others, then left out of every sum. The bank's balance still holds them.
  const every = label(data).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : a.i - b.i)),
    list = every.filter(x => !x.off),
    gone = every.filter(x => x.off);
  const from = [every[0].d, ...data.accounts.map(a => a.from)].sort()[0],
    to =
      data.accounts
        .map(a => a.to)
        .sort()
        .at(-1) || every.at(-1).d;
  const share = {}; // how much of one payment counts in an average month
  data.accounts.forEach(a => {
    const full = fullMonths(a);
    share[a.id] = full.length
      ? { full: new Set(full), w: 1 / full.length }
      : { full: null, w: 30.44 / Math.max(daysBetween(a.from, a.to) + 1, 28) };
  });
  const weight = x => {
    const s = share[x.a];
    return !s ? 0 : !s.full || s.full.has(x.d.slice(0, 7)) ? s.w : 0;
  };
  const seen = {};
  list.forEach(x => {
    if (x.kind === 'insurance') seen[x.who] = (seen[x.who] || 0) + 1;
  });
  const yearly = [];
  const spend = {},
    income = {},
    months = list.length ? {} : { [to.slice(0, 7)]: { in: 0, spend: 0, emi: 0, invest: 0, by: {} } };
  // Money back lowers the kind of spending it came from, when the same shop was paid before.
  const lastFor = {};
  list.forEach(x => {
    if (x.v < 0 && x.kind in PL.CATEGORIES) lastFor[x.who] = x.kind;
    else if (x.kind === 'refund') x.back = lastFor[x.who] || 'other';
  });
  let emi = 0,
    invest = 0,
    moved = 0,
    own = 0;
  list.forEach(x => {
    const m = (months[x.d.slice(0, 7)] ??= { in: 0, spend: 0, emi: 0, invest: 0, by: {} });
    moved += Math.abs(x.v);
    const k = placeOf(x);
    if (k === 'own') {
      own += Math.abs(x.v);
      return;
    }
    if (k === 'in') {
      const k = inKind(x);
      m.in += x.v;
      (income[k] ??= {})[x.who] = (income[k][x.who] || 0) + x.v * weight(x);
      return;
    }
    if (k === 'emi') {
      m.emi -= x.v;
      emi -= x.v * weight(x);
      return;
    }
    if (k === 'invest') {
      m.invest -= x.v;
      invest -= x.v * weight(x);
      return;
    }
    m.spend -= x.v;
    m.by[k] = (m.by[k] || 0) - x.v;
    // An insurance premium seen once is a yearly bill: a twelfth each month, whichever month it fell in.
    const once = x.kind === 'insurance' && seen[x.who] === 1 && -x.v >= CU.feels(3000);
    if (once) yearly.push({ who: x.who, amount: -x.v, month: x.d.slice(0, 7), d: x.d });
    spend[k] = (spend[k] || 0) - (once ? x.v / 12 : x.v * weight(x));
  });

  const repeats = findRepeats(list);
  const cash = data.accounts.filter(a => a.kind === 'bank').reduce((s, a) => s + (a.balance || 0), 0);
  const questions = new Map();
  list
    .filter(x => x.kind === 'asking')
    .forEach(x => {
      const k = ruleKey(x.who, x.v),
        q = questions.get(k) || { key: k, who: x.who, out: x.v < 0, count: 0, total: 0, sample: x.t };
      q.count++;
      q.total += Math.abs(x.v);
      questions.set(k, q);
    });
  const ask = [...questions.values()].sort((a, b) => b.total - a.total);
  const worth = ask.filter(q => q.total >= CU.feels(1000)).slice(0, 60);
  return {
    list,
    gone,
    from,
    to,
    months,
    spend,
    income,
    emi,
    invest,
    moved,
    own,
    repeats,
    yearly,
    cash,
    questions: worth,
    smallUnknown: ask.filter(q => !worth.includes(q)).reduce((s, q) => s + q.total, 0),
  };
}

// Puts what the statements say into the numbers every other screen already uses.
function fillFromPicture(data, pic) {
  if (!pic) return data;
  const r = n => Math.round(n);
  const byHand = list => list.filter(x => x.hand); // rows the user typed next to the statements stay
  data.incomes = [
    ...byHand(data.incomes),
    ...Object.entries(pic.income)
      .flatMap(([k, by]) => {
        if (['salary', 'work', 'rentin'].includes(k))
          return Object.entries(by).map(([who, v]) => ({
            name: k === 'salary' ? `Salary (${who})` : who,
            amount: r(v),
            kind: k,
          }));
        return [{ name: IN_KINDS[k], amount: r(Object.values(by).reduce((a, b) => a + b, 0)), kind: k }];
      })
      .filter(i => i.amount > 0),
  ].sort((a, b) => b.amount - a.amount);
  data.leaks = [
    ...byHand(data.leaks),
    ...Object.entries(pic.spend)
      .filter(([, v]) => v >= 1)
      .map(([k, v]) => ({ name: PL.CATEGORIES[k].name, category: k, spend: r(v) })),
  ].sort((a, b) => b.spend - a.spend);
  data.expenses = data.leaks.reduce((s, l) => s + l.spend, 0);
  data.saved = r(pic.cash);
  data.invest = r(pic.invest);

  // Loans: one row per EMI found. The user only adds the months left.
  const found = new Map();
  pic.repeats
    .filter(x => x.kind === 'emi')
    .forEach(x =>
      found.set('emi:' + x.key + (found.has('emi:' + x.key) ? Math.round(x.amount) : ''), {
        name: x.who,
        min: r(x.amount),
      }),
    );
  // With less than three months there is no pattern yet, so every EMI seen lately counts as a loan.
  const seen = new Set(pic.repeats.map(x => x.key)),
    others = {};
  pic.list
    .filter(x => x.kind === 'emi' && x.v < 0 && !seen.has(ruleKey(x.who, -1)))
    .forEach(x => ((others[ruleKey(x.who, -1)] ??= {})[x.d.slice(0, 7)] ??= []).push(x));
  Object.entries(others).forEach(([key, by]) => {
    const last = Object.keys(by).sort().at(-1),
      items = by[last];
    if (daysBetween(items.at(-1).d, pic.to) < 45 && (Object.keys(by).length > 1 || daysBetween(pic.from, pic.to) < 92))
      found.set('emi:' + key, { name: items[0].who, min: r(items.reduce((s, x) => s - x.v, 0)) });
  });
  data.accounts
    .filter(a => a.kind === 'card')
    .forEach(a => {
      // Interest on the card means last month was not paid in full, so it is a debt and not just a bill.
      const charged = pic.list.filter(
        x =>
          x.a === a.id && x.kind === 'fees' && x.v < 0 && /finance|interest/i.test(x.t) && daysBetween(x.d, a.to) < 70,
      );
      if (charged.length && a.due > 0)
        found.set('card:' + a.id, {
          name: `${a.bank || 'Credit'} card`.replace(/ bank card/i, ' card'),
          min: r(a.min || a.due * 0.05),
          balance: r(a.due),
          rate:
            Math.round(
              ((charged.filter(x => daysBetween(x.d, a.to) < 27).reduce((s, x) => s - x.v, 0) * 12) / a.due) * 100,
            ) || null,
        }); // what the card really charged
    });
  data.debts = data.debts.filter(d => !d.auto || found.has(d.auto));
  found.forEach((f, auto) => {
    const was = data.debts.find(d => d.auto === auto);
    if (was) {
      was.min = f.min;
      if (f.balance) was.balance = f.balance;
      was.rate ??= f.rate ?? null;
    } else
      data.debts.push({
        name: f.name,
        balance: f.balance || 0,
        rate: f.rate ?? null,
        min: f.min,
        left: 0,
        leftFrom: '',
        auto,
      });
  });
  return data;
}

// Loans as the sums need them: empty interest becomes a marked guess, months left becomes money owed.
// The first month that still has loan payments to come. This month's are done when most of them are in the bank file, or their usual day is here.
function payMonth(pic, today) {
  const month = today.slice(0, 7),
    emis = (pic?.repeats || []).filter(r => r.kind === 'emi' && daysBetween(r.last, pic.to) < 45);
  const seen = emis.filter(r => r.last.slice(0, 7) === month).length * 2 > emis.length,
    day = emis.length ? median(emis.map(r => r.day)) : 10;
  return seen || +today.slice(8) >= day ? CU.monthAfter(month) : month;
}
// pays: its EMI still leaves every month. Also when nobody knows how much is left, but not after the last EMI.
// next: the first month still to pay. Each month that passed since the answer took one EMI off the months left.
function loansNow(debts, next) {
  return debts.map(d => {
    const rate = rateOf(d);
    const left = d.left ? Math.max(d.left - Math.max(monthsBetween(d.leftFrom || next, next), 0), 0) : 0;
    return {
      ...d,
      rate,
      guessed: d.rate === null || d.rate === undefined,
      left,
      balance: d.left ? owedFrom(d.min, left, rate) : d.balance,
      pays: Boolean(d.auto) || !d.left || left > 0,
    };
  });
}

// One plan for the month. Every rupee has one job and nothing is promised twice.
function monthPlan({ income, leaks, expenses, emi, invest, cash, loans }) {
  const sum = list => list.reduce((s, l) => s + l.spend, 0);
  const listed = sum(leaks),
    needed = sum(leaks.filter(l => PL.MUST.includes(l.category)));
  const flex = listed - needed;
  const must = needed + Math.max(expenses - listed, 0); // spending nobody has explained yet is treated as a must
  const trim = PL.rankLeaks(leaks.filter(l => !PL.MUST.includes(l.category))).reduce((s, l) => s + l.saving, 0); // a cheaper power bill does not shrink the fun money
  const room = income - must - emi - invest;
  const wish = flex - trim; // spending after the easy cuts
  const safe = Math.max(Math.min(wish, room), 0); // never more than there is
  const goal = Math.max(room - safe, 0);
  const short = Math.max(-room, 0);
  const needs = must + emi; // what a month costs if pay stops
  const costly = loans.filter(d => d.balance > 0 && d.rate > COSTLY).sort((a, b) => b.rate - a.rate);
  // Cash above one full month of living, kept back so the user is never left with an empty account.
  const idle = Math.max(cash - needs - flex, 0);
  const top = costly[0];
  let step;
  if (!income) step = { key: 'start' };
  else if (short > 0) step = { key: 'short', amount: short };
  else if (top && top.rate >= 15 && idle >= CU.feels(5000))
    step = {
      key: 'clear',
      loan: top,
      amount: Math.round(Math.min(idle, top.balance)),
      perDay: (Math.min(idle, top.balance) * top.rate) / 36500,
    };
  else if (cash < needs)
    step = {
      key: 'cushion',
      amount: goal,
      target: needs,
      under: Math.max(-cash, 0),
      months: goal ? Math.ceil((needs - cash) / goal) : null,
    };
  else if (top) step = { key: 'extra', loan: top, amount: PL.round100(goal), perDay: (top.balance * top.rate) / 36500 };
  else if (cash < 6 * needs)
    step = { key: 'net', amount: goal, target: 6 * needs, months: goal ? Math.ceil((6 * needs - cash) / goal) : null };
  else step = { key: 'grow', amount: goal };
  return {
    income,
    must,
    flex,
    trim,
    emi,
    invest,
    safe,
    goal,
    short,
    needs,
    idle,
    costly,
    step,
    cover: needs ? Math.max(Math.round((cash / needs) * 10) / 10, 0) : 0,
    load: income ? emi / income : 0,
    done: loans.filter(l => l.pays === false),
  };
}

// ---- things worth knowing, each with its rupees ----
const fundType = n =>
  /\bNPS\b/.test(n)
    ? 'Pension'
    : /^shares\b/i.test(n)
      ? 'Shares'
      : /liquid|overnight|money market|ultra short/i.test(n)
        ? 'Cash-like'
        : /gilt|bond|debt|duration|corporate|banking and psu/i.test(n)
          ? 'Debt'
          : /gold|silver/i.test(n)
            ? 'Gold'
            : /hybrid|balanced|advantage|multi ?asset/i.test(n)
              ? 'Mixed'
              : /elss|tax ?saver/i.test(n)
                ? 'Tax saver'
                : /index|nifty|sensex/i.test(n)
                  ? 'Index'
                  : /mid ?cap/i.test(n)
                    ? 'Mid cap'
                    : /small ?cap/i.test(n)
                      ? 'Small cap'
                      : /flexi|multi ?cap/i.test(n)
                        ? 'Flexi cap'
                        : /large|blue ?chip|top (50|100)/i.test(n)
                          ? 'Large cap'
                          : 'Other shares';

function insights(data, pic, plan) {
  const out = [],
    inr = PL.inr,
    add = (key, size, title, text, link, tone = 'warn', view) => out.push({ key, size, title, text, link, tone, view }); // view = the payments it is about
  if (pic) {
    const since = pic.list.filter(x => x.kind === 'fees' && x.v < 0);
    const fees = since.reduce((s, x) => s - x.v, 0);
    if (fees >= CU.feels(200))
      add(
        'fees',
        fees,
        `${inr(fees)} went to bank charges and card interest`,
        `${since.length} times since ${CU.niceDate(pic.from)}. Paying cards in full stops most of it.`,
        '#spending',
        'warn',
        { place: 'fees' },
      );
    const subs = pic.repeats.filter(r => r.kind === 'subscriptions'),
      subTotal = subs.reduce((s, r) => s + r.amount, 0);
    if (subs.length > 2)
      add(
        'subs',
        subTotal * 12,
        `${subs.length} subscriptions cost ${inr(subTotal * 12)} a year`,
        subs.map(r => r.who).join(', ') + '. Keep the ones you opened this month.',
        '#spending',
        'warn',
        { place: 'subscriptions' },
      );
    // Only things with a fixed price: a shop or a power bill going up is not a price rise.
    pic.repeats
      .filter(r => r.amount > r.first * 1.05 && ['subscriptions', 'insurance', 'bills', 'kids'].includes(r.kind))
      .forEach(r =>
        add(
          'hike' + r.key,
          (r.amount - r.first) * 12,
          `${r.who} got costlier`,
          `${inr(r.first)} before, ${inr(r.amount)} now.`,
          '#spending',
          'warn',
          { who: r.who },
        ),
      );
    const twice = new Map();
    pic.list
      .filter(x => x.v <= -CU.feels(300) && !['transfer', 'cardpay', 'cash', 'invest', 'emi'].includes(x.kind))
      .forEach(x => {
        const k = [x.a, x.d, x.v, x.who].join();
        twice.set(k, [...(twice.get(k) || []), x]);
      });
    twice.forEach(l => {
      if (l.length > 1)
        add(
          'twice' + l[0].i,
          -l[0].v * 4,
          `${l[0].who} took ${inr(-l[0].v)} twice on one day`,
          `On ${CU.niceDate(l[0].d)}. If you bought once, ask for it back.`,
          '#spending',
          'warn',
          { who: l[0].who, month: l[0].d.slice(0, 7) },
        );
    });
    const hidden = pic.list.filter(x => x.kind === 'cardbill').reduce((s, x) => s - x.v, 0);
    if (hidden > 0)
      add(
        'cardbill',
        hidden,
        `${inr(hidden)} of card bills cannot be seen inside`,
        'Add that card’s statement to see where it went.',
        '#add',
      );
  }
  const banks = data.accounts.filter(a => a.kind === 'bank'),
    rich = banks.reduce((a, b) => (b.balance > a.balance ? b : a), { balance: 0 });
  banks
    .filter(a => a.balance < 0)
    .forEach(a =>
      add(
        'under' + a.id,
        -a.balance,
        `${a.bank || 'Your bank account'} is ${inr(-a.balance)} below zero`,
        `An overdraft costs interest every day, often more than a loan. ${rich.balance > 0 ? `Money from ${rich.bank || 'your other account'} can fill it today, at no cost.` : 'Fill it before you save or invest.'}`,
        '#worth',
      ),
    );
  (plan.done || []).forEach(l =>
    add(
      'done' + l.name,
      l.min * 12,
      `${l.name || 'One loan'} is paid off`,
      `Its EMI of ${inr(l.min)} is yours again. Give it to the next loan or to savings, then remove the loan from the list.`,
      '#debt',
      'good',
    ),
  );
  if (plan.load > 0.4)
    add(
      'load',
      plan.emi * 3,
      `EMIs take ${Math.round(plan.load * 100)}% of what you earn`,
      'Lenders get worried above 40% to 50%. Avoid any new loan till one ends.',
      '#debt',
    );
  const regular = data.funds.filter(f => /\bregular\b/i.test(f.name)),
    held = regular.reduce((s, f) => s + f.value, 0);
  if (held > 0)
    add(
      'regular',
      held * 0.05,
      `${regular.length} funds are “Regular” plans, holding ${inr(held)}`,
      'Regular plans pay a seller’s commission from your money. The Direct plan of the same fund costs less. Check exit load and tax before switching.',
      '#funds',
    );
  const types = {};
  data.funds.forEach(f => (types[fundType(f.name)] ??= []).push(f));
  Object.entries(types).forEach(([t, l]) => {
    if (l.length >= 3 && t !== 'Cash-like')
      add(
        'same' + t,
        l.reduce((s, f) => s + f.value, 0) * 0.02,
        `${l.length} ${t.toLowerCase()} funds do much the same job`,
        'They often hold the same companies. One or two is easier to follow.',
        '#funds',
        '',
      );
  });
  const topIn = Math.max(0, ...data.incomes.map(i => i.amount));
  if (plan.income && data.incomes.length > 1 && topIn / plan.income < 0.7)
    add(
      'spread',
      0,
      'Your income does not hang on one source',
      `The largest is ${Math.round((topIn / plan.income) * 100)}% of the total. That is healthy.`,
      '#income',
      'good',
    );
  return out.sort((a, b) => b.size - a.size);
}

// Yearly bills with the day they come next: seen in the statements or typed as a policy. The same bill is listed once.
function yearlyBills(data, pic, today) {
  const next = d => {
    let y = +d.slice(0, 4),
      out = d;
    while (out <= today) {
      y++;
      out = d.slice(5) === '02-29' ? `${y}-02-28` : y + d.slice(4);
    }
    return out;
  };
  const typed = data.policies
    .filter(p => p.renew && p.premium > 0)
    .map(p => ({ who: p.name || 'Insurance', amount: p.premium, d: next(p.renew) }));
  const seen = (pic ? pic.yearly : [])
    .map(y => ({ who: y.who, amount: y.amount, d: next(y.d) }))
    .filter(
      y =>
        !typed.some(
          t => Math.abs(t.amount - y.amount) <= Math.max(1, y.amount * 0.02) && Math.abs(daysBetween(t.d, y.d)) < 45,
        ),
    );
  return [...typed, ...seen].sort((a, b) => (a.d < b.d ? -1 : 1));
}

// What the plan gives to loans: idle money today (once), and the goal money every month while a costly loan is alive.
// One month of safety money comes first, so the extra starts only after those months (from).
const COSTLY = 12; // % a year; above this a loan costs more than safe savings earn
const loanPlan = plan => ({
  once: plan.step.key === 'clear' ? plan.step.amount : 0,
  from: plan.step.key === 'cushion' ? plan.step.months || 0 : 0,
  extra: plan.costly.length ? PL.round100(plan.goal) : 0,
});

// The ways to clear the loans, with the plan's extra money or the user's own number. chosen = the way the user picked.
// In the plan the extra stops with the last costly loan, because then the same money goes to savings. A number set by hand runs to the end.
function clearLoans(data, loans, more, chosen) {
  const extra = data.extra ?? more.extra,
    rules = { once: data.once ?? more.once, ...(data.extra === null ? { from: more.from, above: COSTLY } : {}) };
  const results = Object.fromEntries(CU.STRATEGIES.map(s => [s, CU.simulate(loans, extra, s, rules)])),
    pick = CU.recommend(results, results.avalanche.debts.length);
  const key = chosen || pick?.key || 'avalanche',
    r = results[key];
  return {
    results,
    pick,
    key,
    r,
    min: CU.simulate(loans, 0, 'minimum'),
    owed: r.debts.reduce((s, d) => s + d.balance, 0),
  };
}

// The savings plan with the loans in mind: the same rupees as on Home and Loans. While a loan needs them they are not counted as savings. r = the way the loans are cleared.
function savingsNow(data, plan, more, r) {
  const auto = data.extra === null,
    extra = data.extra ?? more.extra,
    goal = PL.WITH_AMOUNT.includes(data.goal) ? data.goalAmount : 0,
    ready = readyCash(data),
    have = ready < 0 ? ready : Math.max(ready - (data.once ?? more.once), 0); // an overdraft is a hole that savings fill first
  const first = r.debts
    .map((d, i) => ({ ...d, gone: r.cleared.find(c => c.i === i)?.month ?? Infinity }))
    .filter(d => !auto || d.rate > COSTLY);
  const wait = extra && first.length ? Math.max(...first.map(d => d.gone)) : 0;
  const all = PL.savingsPlan({
    income: plan.income,
    fixed: plan.must,
    debtPay: plan.emi,
    committed: plan.safe + plan.invest,
    saved: have,
    stepUp: data.stepUp,
    wait,
    early: auto ? null : Math.max(plan.goal - extra, 0),
    goal,
  });
  return {
    ...all,
    goal,
    have,
    first,
    wait,
    mine: all.speeds.find(s => s.monthly >= all.recommended.monthly) || all.speeds[1],
    full: PL.ladder(have, plan.needs, goal),
  };
}

// What leaves the account in the next weeks, from what left it before.
function upcoming(data, pic, today, days = 35) {
  if (!pic) return [];
  const next = r => {
    let [y, m] = today.split('-').map(Number);
    for (let k = 0; k < 3; k++, m === 12 ? (y++, (m = 1)) : m++) {
      const d = `${y}-${String(m).padStart(2, '0')}-${String(Math.min(r.day, new Date(y, m, 0).getDate())).padStart(2, '0')}`;
      if (d > today && d.slice(0, 7) !== r.last.slice(0, 7)) return d;
    }
  };
  const list = pic.repeats
    .filter(r => daysBetween(r.last, pic.to) < 45)
    .map(r => ({ d: next(r), who: r.who, amount: r.amount, kind: r.kind }));
  yearlyBills(data, pic, today).forEach(y => list.push({ ...y, kind: 'insurance', yearly: true }));
  return list.filter(x => x.d && (x.yearly || daysBetween(today, x.d) <= days)).sort((a, b) => (a.d < b.d ? -1 : 1));
}

// Adds one read statement to the saved data. Payments already there are not added again.
// into: an account id the user picked, or 'new', for files that do not say which account they are.
const accountId = s => [s.kind, s.bank || 'bank', s.last4].join(':').toLowerCase().replace(/\s+/g, '');
function addStatement(data, s, into) {
  const base = accountId(s);
  let id = into && into !== 'new' ? into : base;
  for (let n = 2; into === 'new' && data.accounts.some(a => a.id === id); n++) id = base + n;
  let account = data.accounts.find(a => a.id === id);
  const isNew = !account;
  if (!account)
    data.accounts.push(
      (account = {
        id,
        kind: s.kind,
        bank: s.bank,
        last4: s.last4,
        from: s.from,
        to: s.to,
        balance: 0,
        due: 0,
        min: 0,
        periods: [],
      }),
    );
  let fresh = s.list.map(p => ({
    a: id,
    d: p.date,
    t: p.text,
    v: Math.round(p.value * 100) / 100,
    ...(p.balance === null ? {} : { b: p.balance }),
    ...(p.ref ? { r: p.ref } : {}),
    ...(p.own ? { o: 1 } : {}),
    ...(p.shop ? { m: 1 } : {}),
    ...(p.kind ? { k: p.kind } : {}),
  }));
  // Two files of one account both hold every payment of the days they share, only worded differently (PDF and Excel).
  // So a payment is known by its words, else by amount and balance, else by day and amount. Each old one answers for one new one.
  const days = [s.from, s.to, ...fresh.map(x => x.d)].sort(),
    pool = data.tx.filter(x => x.a === id && x.d >= days[0] && x.d <= days.at(-1)),
    used = new Set();
  [
    [x => [x.d, x.v, x.t.toLowerCase().replace(/\W/g, ''), x.b ?? ''].join('|'), () => true],
    [x => x.v + '|' + x.b, (x, y) => x.b !== undefined && Math.abs(daysBetween(x.d, y.d)) <= 4],
    [x => x.d + '|' + x.v, (x, y) => x.b === undefined || y.b === undefined],
  ].forEach(([key, same]) => {
    const open = Object.groupBy(
      pool.filter(y => !used.has(y)),
      key,
    );
    fresh = fresh.filter(x => {
      const old = open[key(x)]?.find(y => !used.has(y) && same(x, y));
      if (old) used.add(old);
      return !old;
    });
  });
  fresh.forEach(x => data.tx.push(x));
  const added = fresh.length;
  if (isNew || s.to >= account.to) {
    const balance = s.balance ?? s.list.at(-1)?.balance;
    if (balance != null) account.balance = balance;
    if (s.kind === 'card') {
      account.due = s.due;
      account.min = s.min;
    }
  }
  (s.assets || []).forEach(x => {
    const was = data.assets.find(y => y.auto === x.auto);
    if (was) was.value = x.value;
    else data.assets.push(x);
  });
  account.periods = [...account.periods, [s.from, s.to]].sort();
  account.from = account.periods[0][0];
  account.to = account.periods
    .map(p => p[1])
    .sort()
    .at(-1);
  return { id, added, repeated: s.list.length - added };
}

// Another account that holds most of the same payments: the same account came in twice, for example as photos and as a bank file.
function sameAccount(data, list, id) {
  if (!list.length) return undefined;
  const days = list.map(p => p.date).sort();
  return data.accounts.find(a => {
    const own = a.id === id ? [] : data.tx.filter(x => x.a === a.id && x.d >= days[0] && x.d <= days.at(-1)),
      pool = {};
    if (own.length < 3) return false;
    list.forEach(p => (pool[Math.round(p.value * 100)] ??= []).push(p.date));
    const both = own.filter(x => {
      const l = pool[Math.round(x.v * 100)] || [],
        i = l.findIndex(d => Math.abs(daysBetween(d, x.d)) <= 1);
      if (i >= 0) l.splice(i, 1);
      return i >= 0;
    }).length;
    return both >= Math.max(3, own.length * 0.6);
  });
}

// The bank's own file takes the place of what was typed or photographed for its days. Other days are kept.
function replaceAccount(data, id, s, into) {
  const out = x => x.a === id && x.d >= s.from && x.d <= s.to,
    marked = data.tx.filter(x => out(x) && (x.off || x.one)),
    used = new Set();
  data.tx = data.tx.filter(x => !out(x));
  const got = addStatement(data, s, into);
  // What the user deleted, or named one by one, stays that way in the new file too.
  marked.forEach(g => {
    const x = data.tx.find(y => y.a === got.id && !used.has(y) && y.v === g.v && Math.abs(daysBetween(y.d, g.d)) <= 1);
    if (!x) return;
    used.add(x);
    if (g.off) x.off = 1;
    if (g.one) Object.assign(x, { k: g.k, one: 1 });
  });
  const old = data.accounts.find(a => a.id === id),
    account = data.accounts.find(a => a.id === got.id);
  if (got.id === id) return got;
  const moved = data.tx.filter(x => x.a === id),
    later = moved.filter(x => x.d > s.to).reduce((sum, x) => sum + Math.round(x.v * 100), 0);
  moved.forEach(x => {
    x.a = got.id;
  });
  account.balance = Math.round(account.balance * 100 + later) / 100;
  account.periods = [...account.periods, ...old.periods].sort();
  account.from = account.periods[0][0];
  account.to = account.periods
    .map(p => p[1])
    .sort()
    .at(-1);
  data.accounts = data.accounts.filter(a => a.id !== id);
  return got;
}
// ---- net worth, item by item ----
const readyCash = data =>
  data.saved + data.assets.filter(a => PL.READY.includes(PL.assetType(a))).reduce((s, a) => s + a.value, 0);

// Every single thing owned and owed, once each, in the order it is added up. Worked out in paise, so the total is exact.
function ledger(data, loans, pic) {
  const items = [],
    put = (group, name, value, link, note = '', date = '') => {
      if (value) items.push({ group, name, value: Math.round(value * 100) / 100, link, note, date });
    };
  const banks = data.accounts.filter(a => a.kind === 'bank'),
    title = a => `${a.bank || 'Bank account'}${a.last4 ? ` ending ${a.last4}` : ''}`;
  if (pic)
    banks.forEach(a =>
      a.balance < 0
        ? put('You owe', title(a), a.balance, '#add', 'below zero', a.to)
        : put('Cash and bank', title(a), a.balance, '#add', 'from your statement', a.to),
    );
  else put('Cash and bank', 'Money in the bank', data.saved, '#money', 'typed by you');
  data.funds.forEach(f =>
    put(
      /\bNPS\b/.test(f.name) ? 'Retirement' : 'Funds and shares',
      f.name,
      f.value,
      '#funds',
      fundType(f.name),
      f.date,
    ),
  );
  data.assets.forEach(a => {
    const [name, group] = PL.ASSETS[PL.assetType(a)];
    put(group, a.name || name, group === 'You owe' ? -a.value : a.value, '#funds', name === a.name ? '' : name, a.date);
  });
  loans.forEach(d =>
    put('You owe', d.name || 'Loan', -d.balance, '#debt', d.left ? `about, with ${d.left} EMIs left` : 'still owed'),
  );
  // A card bill is money already spent, unless it is in the loans or the bank shows it was paid after the bill came.
  data.accounts
    .filter(a => a.kind === 'card' && a.due > 0 && !data.debts.some(d => d.auto === 'card:' + a.id))
    .forEach(a => {
      const paid = pic
        ? pic.list.filter(
            x => x.v < 0 && ['cardpay', 'cardbill'].includes(x.kind) && x.d > a.to && Math.abs(-x.v - a.due) < 1,
          ).length
        : 0;
      if (!paid)
        put(
          'You owe',
          `${a.bank || 'Credit'} card bill${a.last4 ? ` ending ${a.last4}` : ''}`,
          -a.due,
          '#add',
          'to pay',
          a.to,
        );
    });
  const order = [
    'Cash and bank',
    'Deposits',
    'Retirement',
    'Funds and shares',
    'Gold and silver',
    'Property',
    'Other things of value',
    'You owe',
  ];
  const paise = list => list.reduce((s, x) => s + Math.round(x.value * 100), 0) / 100;
  const groups = order
    .map(name => {
      const list = items.filter(x => x.group === name).sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
      return { name, list, total: paise(list) };
    })
    .filter(g => g.list.length);
  let run = 0;
  groups.forEach(g =>
    g.list.forEach(x => {
      run += Math.round(x.value * 100);
      x.sum = run / 100;
    }),
  );
  return {
    groups,
    own: paise(items.filter(x => x.value > 0)),
    owe: 0 - paise(items.filter(x => x.value < 0)),
    net: paise(items),
  };
}

// Days between two statements of one account that nobody has given us yet.
function holes(account) {
  const out = [];
  let end = account.periods[0]?.[1];
  account.periods.slice(1).forEach(([from, to]) => {
    if (daysBetween(end, from) > 6) out.push([end, from]);
    if (to > end) end = to;
  });
  return out;
}

if (typeof module !== 'undefined')
  module.exports = {
    clearLoans,
    savingsNow,
    placeOf,
    canBe,
    inKind,
    payMonth,
    yearlyBills,
    loanPlan,
    COSTLY,
    accountId,
    sameAccount,
    replaceAccount,
    spendKey,
    isSpend,
    ledger,
    readyCash,
    median,
    daysBetween,
    guessRate,
    owedFrom,
    payee,
    ruleKey,
    label,
    picture,
    fillFromPicture,
    loansNow,
    monthPlan,
    insights,
    upcoming,
    addStatement,
    holes,
    fullMonths,
    fundType,
    IN_KINDS,
  };
