// The fill-in sheets: one table per kind of money. The same list makes the Excel file and the form in the app, and reads both back. No screen code.
const RD =
  typeof module !== 'undefined'
    ? { ...require('./read.js'), ...require('./plans.js'), ...require('./logic.js'), ...require('./sense.js') }
    : {
        readDate,
        readMoney,
        hide,
        cents,
        CATEGORIES,
        ASSETS,
        COVERS,
        INDIA_ONLY,
        tableOf,
        assetType,
        guessAsset,
        guessCategory,
        IN_KINDS,
        OFTEN,
        addStatement,
        owedFrom,
        daysBetween,
        payMonth,
        localDay,
        coin,
        cash,
        say,
      };

// Columns: [heading, width, how to fill it, example, kind of box, older headings]. need = columns that prove a table is ours. sum = columns with a total.
// Kinds of box: text, day, later (a day still to come), money, count, rate, or the name of a list in LISTS.
const SHEETS = {
  payments: {
    name: 'Payments',
    ico: 'bank',
    why: 'Every payment, one per line',
    need: [0, 1, 2, 4],
    sum: [2, 3],
    cols: [
      ['Date', 14, 'The day the money moved.', '5 Dec 2026', 'day'],
      ['Description', 34, 'Who you paid or who paid you, or what it was for.', 'Milk and vegetables', 'text'],
      ['Money out', 16, 'Fill this if money left you. Plain number, no minus sign.', 450, 'money'],
      ['Money in', 16, 'Fill this if money came to you. Never fill both on one line.', 85000, 'money'],
      [
        'Category (optional)',
        28,
        'Pick from the list. Leave it empty and the app decides from the description.',
        'Groceries',
        'pay',
      ],
      [
        'Account (optional)',
        20,
        'Name of the bank, card or wallet. Write it the same way each time.',
        'My bank',
        'text',
      ],
      [
        'Balance after (optional)',
        18,
        'What was left after this payment. If every line has it, the app can prove your sheet is right.',
        24550,
        'money',
      ],
    ],
    example: [
      ['5 Dec 2026', 'Example: Milk and vegetables', 450, '', 'Groceries', 'My bank', ''],
      ['1 Dec 2026', 'Example: December salary', '', 85000, 'Salary', 'My bank', ''],
    ],
  },
  income: {
    name: 'Income',
    ico: 'case',
    why: 'What comes in',
    need: [0, 1],
    sum: 'often',
    cols: [
      ['Income from', 30, 'Name of the job, client, tenant or business.', 'My job', 'text'],
      ['Amount', 16, 'What reaches your account each time, after tax.', 85000, 'money', ['Amount a month']],
      ['How often', 18, 'How often this amount comes. The app works out the month.', 'Every month', 'often'],
      ['Kind of income', 28, 'Pick from the list.', 'Salary', 'in'],
    ],
  },
  spending: {
    name: 'Spending',
    ico: 'drop',
    why: 'What goes out',
    need: [0, 1],
    sum: 'often',
    cols: [
      ['Spend on', 30, 'What you pay for. One line for each thing.', 'House rent', 'text'],
      [
        'Amount',
        16,
        'What you pay each time. Loan EMIs go in Loans, SIPs in Investments.',
        22000,
        'money',
        ['Cost a month'],
      ],
      ['How often', 18, 'How often you pay it. The app works out the month.', 'Every month', 'often'],
      ['Kind of spending', 30, 'Pick from the list.', 'Rent and home', 'out'],
    ],
  },
  loans: {
    name: 'Loans',
    ico: 'card',
    why: 'Every loan and card debt',
    need: [0, 1],
    sum: [1, 3],
    cols: [
      [
        'Loan name',
        30,
        'Bank and type of loan. Card debt and money borrowed with interest go here too.',
        'Car loan',
        'text',
      ],
      ['You pay a month', 16, 'The EMI. For a card, the minimum payment.', 13800, 'money'],
      ['EMIs left', 12, 'How many monthly payments are left. Your loan app shows it.', 31, 'count'],
      [
        'Or still owed',
        16,
        'The amount still to pay, from your loan app. If you know it, it is better than the EMIs left. One of the two is enough.',
        378500,
        'money',
      ],
      [
        'Interest % a year',
        14,
        'Only the number. Leave it empty if you do not know. The app then uses a guess and says so.',
        9.4,
        'rate',
      ],
    ],
    example: [['Example: Car loan', 13800, 31, '', 9.4]],
  },
  invest: {
    name: 'Investments and cash',
    ico: 'up',
    why: 'Deposits, funds, shares, pension, gold, cash',
    need: [0, 1],
    sum: [2, 3, 4],
    cols: [
      [
        'Investment or account',
        34,
        'A name you will know again. One line for each.',
        'Deposit for school fees',
        'text',
      ],
      ['What it is', 38, 'Pick from the list.', 'Fixed deposit', 'invest'],
      ['Worth now', 16, 'What you would get if you closed or sold it today.', 120000, 'money'],
      ['You put in (optional)', 16, 'What you paid in so far. Then the app can show your gain.', 100000, 'money'],
      ['You add a month (optional)', 16, 'Your monthly SIP or deposit into it.', 5000, 'money'],
      ['Value from date (optional)', 16, 'The day of that value.', '5 Dec 2026', 'day'],
    ],
  },
  things: {
    name: 'Property and things',
    ico: 'house',
    why: 'Flat, land, car, money you lent, other valuables',
    need: [0, 1],
    sum: [2, 3],
    cols: [
      [
        'Thing you own',
        34,
        'A name you will know again. One line for each.',
        'Our flat',
        'text',
        ['Thing you own or owe'],
      ],
      ['What it is', 38, 'Pick from the list.', 'House or flat', 'things'],
      ['Worth now', 16, 'What you would get if you sold it today. A careful guess is fine.', 6500000, 'money'],
      ['You paid (optional)', 16, 'What you paid for it.', 4800000, 'money', ['You put in (optional)']],
      ['Value from date (optional)', 16, 'The day of that value.', '5 Dec 2026', 'day'],
    ],
  },
  owe: {
    name: 'Other money you owe',
    ico: 'out',
    why: 'Tax, family, deposits to give back, unpaid bills',
    need: [0, 1],
    sum: [2],
    cols: [
      ['Who you owe', 34, 'Person, shop or office you must pay.', 'My brother', 'text'],
      [
        'What it is',
        38,
        'Pick from the list. Loans with a monthly payment go in Loans.',
        'Borrowed from family or friend',
        'owe',
      ],
      ['Still to pay', 16, 'What you owe today. No minus sign.', 50000, 'money'],
    ],
  },
  policies: {
    name: 'Insurance',
    ico: 'shield',
    why: 'Every policy: cover, premium, next payment',
    need: [0, 1],
    sum: [3],
    cols: [
      [
        'Policy',
        32,
        'Company and plan, so your family finds it. No policy number, please.',
        'Family health plan',
        'text',
      ],
      ['What it covers', 34, 'Pick from the list.', 'Health', 'cover'],
      ['Cover amount', 16, 'The most it pays. It is on the first page of the policy.', 1000000, 'money'],
      ['Premium a year', 16, 'What you pay for one whole year.', 24000, 'money'],
      ['Next payment (optional)', 16, 'The day the next premium is due.', '10 Mar 2027', 'later'],
      ['Who is covered (optional)', 26, 'Names, or “whole family”.', 'Whole family', 'text'],
    ],
  },
};

// ---- the words to pick from ----
const IN_NAMES = { ...RD.IN_KINDS, refund: 'Money back', transfer: 'My own account' };
const OUT_NAMES = () => ({
  ...Object.fromEntries(Object.entries(RD.CATEGORIES).map(([k, c]) => [k, c.name])),
  emi: 'Loan EMI',
  invest: 'Investment',
  cardpay: 'Card bill paid',
  transfer: 'My own account',
});
const assetNames = table =>
  Object.fromEntries(
    Object.entries(RD.ASSETS)
      .filter(([k]) => (!table || RD.tableOf(k) === table) && (RD.coin.code === 'INR' || !RD.INDIA_ONLY.includes(k)))
      .map(([k, a]) => [k, a[0]]),
  );
const NOT_A_SPEND = {
  emi: 'Loan EMIs go in the sheet Loans, or they count twice',
  invest: 'investments go in the sheet Investments and cash, under “You add a month”',
  cardpay: 'a card bill is not a spend; list what you bought with the card',
  transfer: 'money between your own accounts is not a spend',
};
const LISTS = {
  pay: ['Category (Payments)', () => ({ ...OUT_NAMES(), ...IN_NAMES })],
  in: [
    'Kind of income',
    () => {
      const { transfer, ...rest } = IN_NAMES;
      return rest;
    },
  ],
  out: [
    'Kind of spending',
    () => Object.fromEntries(Object.entries(OUT_NAMES()).filter(([k]) => !(k in NOT_A_SPEND) && k !== 'cardbill')),
  ],
  often: ['How often', () => Object.fromEntries(Object.entries(RD.OFTEN).map(([k, v]) => [k, v[0]]))],
  invest: ['Investments and cash', () => assetNames('invest')],
  things: ['Property and things', () => assetNames('things')],
  owe: ['Other money you owe', () => assetNames('owe')],
  cover: ['Insurance', () => RD.COVERS],
};
const listOf = box => LISTS[box]?.[1]();

const plainWord = v =>
  String(v ?? '')
    .toLowerCase()
    .replace(/\(.*?\)/g, '')
    .replace(/[^a-z%]+/g, ' ')
    .trim();
const lower = v =>
  String(v ?? '')
    .trim()
    .toLowerCase();
// Finds the key of a word, written the Indian way or the way other countries say it.
function pick(map, text) {
  const t = lower(text),
    p = plainWord(text),
    keys = Object.keys(map);
  return (
    keys.find(k => lower(map[k]) === t || lower(RD.say(map[k], true)) === t) ||
    (p ? keys.find(k => plainWord(map[k]) === p || plainWord(RD.say(map[k], true)) === p) : undefined)
  );
}

// ---- reading a filled table ----
// "12,345,67", "1.250" or "12,50" can mean two things, so the user is asked instead of guessing.
function clearNumber(v) {
  if (typeof v === 'number') return true;
  const n = String(v)
      .replace(/[^\d.,’'\s]/g, '')
      .trim(),
    comma = ['EUR', 'SEK', 'PLN', 'CHF', 'CAD'].includes(RD.coin.code);
  if (/^\d+(\.\d{1,2})?$|^\d{1,3}([,’'\s]\d{3})+(\.\d{1,2})?$|^\d{1,2}(,\d{2})*,\d{3}(\.\d{1,2})?$/.test(n))
    return true;
  return (
    comma &&
    /^(\d+|\d{1,3}([.’'\s]\d{3})+),\d{1,2}$|^\d{1,3}(\.\d{3})+$/.test(n) &&
    (n.includes(',') || RD.coin.code === 'EUR')
  );
}

// The heading row and where each column is. Columns may be moved, and headings from older files still work.
function findTable(rows) {
  for (let i = 0; i < Math.min(rows.length, 12); i++) {
    const heads = (rows[i] || []).map(plainWord);
    for (const [key, s] of Object.entries(SHEETS)) {
      const at = s.cols.map(c =>
        heads.findIndex(h => h && [c[0], RD.say(c[0], true), ...(c[5] || [])].some(w => plainWord(w) === h)),
      );
      if (s.need.every(n => at[n] >= 0 && (!/optional/.test(s.cols[n][0]) || /optional/i.test(rows[i][at[n]]))))
        return { key, top: i, at };
    }
  }
}

// Rows of a filled table -> clean records, plus { line, why, out } for each line that needs a look. out = the line is left out. Nothing is guessed silently.
function readSheet(rows, today = '9999-12-31') {
  const table = findTable(rows);
  if (!table) return null;
  const { key, top, at } = table,
    { cols } = SHEETS[key],
    list = [],
    issues = [];
  rows.slice(top + 1).forEach((all, n) => {
    const r = at.map(c => (c < 0 ? '' : (all[c] ?? ''))),
      line = top + n + 2,
      empty = c => String(r[c]).trim() === '',
      text = c => RD.hide(r[c]).slice(0, 80),
      quote = c => `“${String(r[c]).slice(0, 24)}”`;
    if (r.every((_, c) => empty(c)) || r.some(v => /^example/i.test(String(v).trim()))) return;
    const note = why => issues.push({ line, why, out: false }),
      bad = why => {
        issues.push({ line, why, out: true });
        return null;
      };
    // A negative or unclear number is asked about, never corrected behind the user's back.
    const money = (c, need) => {
      if (empty(c)) return need ? bad(`“${cols[c][0]}” is empty`) : 0;
      const m = (cols[c][4] === 'rate' || clearNumber(r[c])) && RD.readMoney(r[c]);
      return !m || m.side === 'dr'
        ? bad(`I am not sure how to read ${quote(c)} as a number`)
        : Math.round(m.n * 100) / 100;
    };
    const date = (c, later) => {
      const d = RD.readDate(r[c]);
      return !d
        ? bad(`I cannot read ${quote(c)} as a date. Write it like 5 Dec 2026`)
        : !later && d > today
          ? bad(`${d} is in the future`)
          : d;
    };
    // undefined = a word that is not in the list
    const word = (c, map) => (empty(c) ? '' : pick(map, r[c]));
    if (key === 'payments') {
      const d = date(0);
      if (!d) return;
      const out = money(2),
        inn = money(3),
        balance = empty(6) ? null : RD.readMoney(r[6]);
      if (out === null || inn === null) return;
      if (!empty(6) && !balance) return bad(`I am not sure how to read ${quote(6)} as a number`);
      if (!out === !inn) return bad(out ? 'both “Money out” and “Money in” are filled' : 'there is no amount');
      const kind = word(4, out ? OUT_NAMES() : IN_NAMES);
      if (kind === undefined)
        note(`I do not know the category ${quote(4)} for money ${out ? 'out' : 'in'}, so I will work it out myself`);
      list.push({
        date: d,
        text: text(1) || 'No description',
        value: out ? -out : inn,
        balance: balance && (balance.side === 'dr' ? -balance.n : balance.n),
        kind: kind || '',
        account: text(5) || 'My list',
        line,
      });
    } else if (key === 'income' || key === 'spending') {
      const each = money(1, true);
      if (each === null) return;
      const often = at[2] < 0 ? 'month' : (word(2, listOf('often')) ?? bad(`I do not know how often ${quote(2)} is`));
      if (often === null) return;
      const words = word(3, key === 'income' ? IN_NAMES : OUT_NAMES());
      if (key === 'spending' && NOT_A_SPEND[words]) return bad(NOT_A_SPEND[words]);
      if (words === undefined) note(`I do not know ${quote(3)}, so I chose the kind from the name`);
      list.push({
        name: text(0) || (key === 'income' ? 'Income' : 'Spend'),
        each,
        often: often || 'month',
        amount: Math.round(each * RD.OFTEN[often || 'month'][1] * 100) / 100,
        kind: words || (key === 'spending' ? RD.guessCategory(text(0)) : 'otherin'),
        line,
      });
    } else if (key === 'loans') {
      const [min, left, owed, rate] = [1, 2, 3, 4].map(c => money(c));
      if ([min, left, owed, rate].includes(null)) return;
      if (rate > 100) return bad(`interest of ${rate}% a year cannot be right`);
      if (!owed && !(min && left)) return bad('fill “Or still owed”, or both “You pay a month” and “EMIs left”');
      if (!min) return bad('“You pay a month” is empty. Without it the loan never ends');
      const should = left && owed ? RD.owedFrom(min, left, empty(4) ? 0 : rate) : 0;
      if (should && !empty(4) && Math.abs(should / owed - 1) > 0.1)
        note(
          `${left} payments of ${min} at ${rate}% mean about ${RD.cash(should)} still owed, but you wrote ${RD.cash(owed)}. I use your amount. Please check it`,
        );
      list.push({
        name: text(0) || 'Loan',
        min,
        left: owed ? 0 : Math.round(left),
        balance: owed,
        rate: empty(4) ? null : rate,
        line,
      });
    } else if (key === 'policies') {
      const [cover, premium] = [money(2), money(3)];
      if (cover === null || premium === null) return;
      const renew = empty(4) ? '' : date(4, true),
        kind = word(1, RD.COVERS);
      if (renew === null) return;
      if (kind === undefined) note(`I do not know ${quote(1)}, so I marked it “Something else”`);
      list.push({ name: text(0) || 'Policy', kind: kind || 'other', cover, premium, renew, who: text(5), line });
    } else {
      const value = money(2, true),
        cost = key === 'owe' ? 0 : money(3),
        monthly = key === 'invest' ? money(4) : 0,
        day = { invest: 5, things: 4 }[key];
      if ([value, cost, monthly].includes(null)) return;
      const d = day === undefined || empty(day) ? '' : date(day),
        type = word(1, assetNames());
      if (d === null) return;
      if (type === undefined) note(`I do not know ${quote(1)}, so I used the name to decide`);
      list.push({
        name: text(0) || text(1),
        type: type || RD.guessAsset(text(0)),
        value,
        cost,
        date: d,
        ...(monthly ? { monthly } : {}),
        line,
      });
    }
  });
  // With the balance filled in, every line can be proved.
  if (key === 'payments')
    [...new Set(list.map(p => p.account))].forEach(a => {
      const own = list.filter(p => p.account === a);
      if (own.length > 1 && own.every(p => p.balance !== null)) {
        const l = own[0].date > own.at(-1).date ? [...own].reverse() : own,
          wrong = l.filter((p, i) => i && RD.cents(l[i - 1].balance) + RD.cents(p.value) !== RD.cents(p.balance));
        if (wrong.length)
          issues.push({
            line: wrong[0].line,
            why: `${a}: the balance does not add up at ${wrong.length} line${wrong.length > 1 ? 's' : ''}, first here. Please check the amounts`,
            out: false,
          });
      }
    });
  return { key, list, issues: issues.sort((a, b) => a.line - b.line) };
}
const issueText = (key, i) => `${SHEETS[key].name}, line ${i.line}: ${i.why}.${i.out ? ' Left out.' : ''}`;

// ---- putting it in ----
const BOX = {
  income: 'incomes',
  spending: 'leaks',
  loans: 'debts',
  policies: 'policies',
  invest: 'assets',
  things: 'assets',
  owe: 'assets',
};
// Rows already here that this sheet takes the place of, and rows of the same kind that stay next to it.
// all = the form in the app: it showed every row, so it replaces every row.
function earlier(data, key, list, all = false) {
  const box = BOX[key],
    names = new Set(list.map(r => lower(r.name))),
    found = data.tx.length > 0;
  const rows = data[box].filter(
    r =>
      !r.auto &&
      (box === 'incomes' || box === 'leaks'
        ? !found || r.hand
        : box !== 'assets' || r.sheet === key || RD.tableOf(RD.assetType(r)) === key),
  );
  const gone = rows.filter(
    r => all || r.sheet === key || box === 'incomes' || box === 'leaks' || names.has(lower(r.name)) || r.sheet === 1,
  );
  return { box, gone, stay: rows.filter(r => !gone.includes(r)) };
}

// The loan a bank file already found with the same monthly payment.
const knownLoan = (data, l) => data.debts.find(d => d.auto && l.min && Math.abs(d.min - l.min) <= 1);

// Lines a bank file already has: same amount, same day or the day next to it. Each bank payment answers for one line only.
function alreadyIn(data, list) {
  const pool = {};
  data.tx.filter(x => !x.a.startsWith('sheet:') && !x.off).forEach(x => (pool[RD.cents(x.v)] ??= []).push(x.d));
  return list.filter(p => {
    const days = pool[RD.cents(p.value)] || [],
      i = days.findIndex(d => Math.abs(RD.daysBetween(d, p.date)) <= 1);
    if (i < 0) return false;
    days.splice(i, 1);
    return true;
  });
}

// Puts checked sheets into the data. What the same sheet brought last time is replaced, so a corrected file can simply be dropped again.
// next: the first month that still has loan payments to come, see payMonth.
function useSheets(data, sheets, all = false, next = RD.payMonth(null, RD.localDay())) {
  const slug = s => 'sheet:' + s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''),
    clean = ({ line, account, ...r }) => r;
  for (const { key, list } of sheets) {
    if (!list.length && !all) continue;
    if (key === 'payments') {
      const old = data.accounts.filter(a => a.id.startsWith('sheet:')).map(a => a.id);
      data.tx = data.tx.filter(x => !old.includes(x.a) || x.off); // a line deleted in the app stays deleted when its sheet comes again
      data.accounts = data.accounts.filter(a => !old.includes(a.id));
      Object.values(Object.groupBy(list, p => slug(p.account))).forEach(own => {
        // Newest-first lists are turned round first, so payments of one day keep their order.
        const l = (own[0].date > own.at(-1).date ? [...own].reverse() : [...own]).sort((a, b) =>
          a.date < b.date ? -1 : a.date > b.date ? 1 : 0,
        );
        RD.addStatement(
          data,
          {
            kind: /card/i.test(own[0].account) ? 'card' : 'bank',
            bank: own[0].account,
            last4: '',
            from: l[0].date,
            to: l.at(-1).date,
            due: 0,
            min: 0,
            list: l.map(clean),
          },
          slug(own[0].account),
        );
      });
      data.tx = data.tx.filter(x => data.accounts.some(a => a.id === x.a));
      continue;
    }
    const { box, gone } = earlier(data, key, list, all),
      kept = data[box].filter(r => !gone.includes(r)),
      mark = { sheet: key };
    if (key === 'income') data.incomes = [...kept, ...list.map(r => ({ ...clean(r), hand: 1, ...mark }))];
    else if (key === 'spending') {
      data.leaks = [
        ...kept,
        ...list.map(({ kind, amount, ...r }) => ({ ...clean(r), spend: amount, category: kind, hand: 1, ...mark })),
      ];
      if (!data.tx.length) data.expenses = Math.round(data.leaks.reduce((s, l) => s + l.spend, 0) * 100) / 100;
    } else if (key === 'loans') {
      data.debts = kept;
      list.forEach(l => {
        // The bank file may have found this EMI already: then only the missing facts are filled in.
        const was = knownLoan(data, l),
          facts = {
            left: l.left,
            balance: l.balance,
            leftFrom: l.left ? next : '',
            ...(l.rate === null ? {} : { rate: l.rate }),
          };
        if (was) Object.assign(was, facts);
        else data.debts.push({ name: l.name, min: l.min, rate: null, ...facts, ...mark });
      });
    } else data[box] = [...kept, ...list.map(r => ({ ...clean(r), ...mark }))];
    if (key === 'invest' && !data.tx.length && list.some(r => r.monthly))
      data.invest = list.reduce((s, r) => s + (r.monthly || 0), 0);
  }
}

// What was typed or filled in before, as lines of a sheet: to go on in the app, or to download into Excel.
function linesOf(data, key) {
  if (data.sample) return [];
  if (key === 'payments') {
    const mine = Object.fromEntries(data.accounts.filter(a => a.id.startsWith('sheet:')).map(a => [a.id, a.bank])),
      out = OUT_NAMES();
    return data.tx
      .filter(x => x.a in mine && !x.off)
      .map(x => [
        x.d,
        x.t,
        x.v < 0 ? -x.v : '',
        x.v > 0 ? x.v : '',
        (x.v < 0 ? out : IN_NAMES)[x.k] || '',
        mine[x.a],
        x.b ?? '',
      ]);
  }
  const { gone } = earlier(data, key, [], true),
    often = r => {
      const sum = r.amount ?? r.spend,
        f = RD.OFTEN[r.often];
      return f && Math.abs(Math.round(r.each * f[1] * 100) / 100 - sum) < 0.005
        ? [r.each, f[0]]
        : [sum, RD.OFTEN.month[0]];
    };
  return gone.map(r =>
    ({
      income: () => [r.name, ...often(r), IN_NAMES[r.kind] || ''],
      spending: () => [r.name, ...often(r), OUT_NAMES()[r.category] || ''],
      loans: () => [r.name, r.min || '', r.left || '', r.balance || '', r.rate ?? ''],
      policies: () => [r.name, RD.COVERS[r.kind] || '', r.cover || '', r.premium || '', r.renew, r.who],
      owe: () => [r.name, RD.ASSETS[RD.assetType(r)][0], r.value || ''],
      things: () => [r.name, RD.ASSETS[RD.assetType(r)][0], r.value || '', r.cost || '', r.date],
      invest: () => [r.name, RD.ASSETS[RD.assetType(r)][0], r.value || '', r.cost || '', r.monthly || '', r.date],
    })[key](),
  );
}

// ---- the files to download ----
const scaled = (col, v) =>
  col[4] === 'money' && typeof v === 'number' ? Math.round(v * RD.coin.size) : typeof v === 'string' ? RD.say(v) : v;
const exampleRows = key => {
  const { cols, example } = SHEETS[key];
  return (example || [cols.map((c, i) => (i ? c[3] : `Example: ${c[3]}`))]).map(r =>
    r.map((v, i) => scaled(cols[i], v)),
  );
};
const guideRows = key => [
  ['HOW TO FILL', 'What to write', 'Example'],
  ...SHEETS[key].cols.map(c => [RD.say(c[0]), RD.say(c[2]), scaled(c, c[3])]),
];
const HOWTO = () => [
  'Each sheet is one kind of money. Fill only the ones you want.',
  'Write your own lines below the example lines. The example lines are never counted.',
  '“HOW TO FILL”, on the right of every sheet, explains each column with an example.',
  'Words to pick from are in the sheet “Choices”.',
  'Write dates like 5 Dec 2026, so day and month never get mixed up.',
  `Amounts are in ${RD.coin.name}. Type plain numbers.`,
  'Payments already hold your income and spending. If you fill all of them, the app asks what to count, so nothing counts twice.',
  'Save the file and drop it on the app. It shows you every total before anything counts.',
  'Found a mistake? Correct the file and drop it again. The new one takes the place of the old one.',
];

// One table for OpenDocument and CSV: headings, examples and your lines on the left, the guide on the right.
const sheetRows = (key, lines = []) => {
  const { cols } = SHEETS[key],
    left = [
      cols.map(c => RD.say(c[0])),
      ...exampleRows(key),
      ...lines.map(r => r.map(v => (typeof v === 'string' ? RD.say(v) : v))),
    ],
    guide = guideRows(key);
  return Array.from({ length: Math.max(left.length, guide.length) }, (_, i) => [
    ...(left[i] || cols.map(() => '')),
    ...(guide[i] ? ['', ...guide[i]] : []),
  ]);
};
const sheetWidths = key => [...SHEETS[key].cols.map(c => c[1]), 4, 26, 88, 22];
const choiceRows = () => {
  const lists = Object.values(LISTS).map(([title, make]) =>
    [title, ...new Set(Object.values(make()))].map(t => RD.say(t)),
  );
  return Array.from({ length: Math.max(...lists.map(l => l.length)) }, (_, i) => lists.map(l => l[i] ?? ''));
};

// The Excel file is written by hand, because the library that reads files cannot add colours, drop-down lists and hints.
const xmlText = s =>
  String(s)
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '')
    .replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const serial = d => Math.round((Date.parse(d) - Date.UTC(1899, 11, 30)) / 864e5);
const ref = (c, r) => String.fromCharCode(65 + c) + r;
const STYLE = {}; // name -> number of the style in the file
const STYLES_XML = () => {
  const lakh = t => `[>=10000000]${t}##\\,##\\,##\\,##0.00;[>=100000]${t}##\\,##\\,##0.00;${t}##,##0.00`,
    money = t => (RD.coin.code === 'INR' ? lakh(t) : t + (RD.coin.code === 'JPY' ? '#,##0' : '#,##0.00'));
  const fonts = ['', '<b/>|FFFFFFFF', '<b/>|FF0A1222|18', '<i/>|FF6B5A1E', '<b/>', '<u/>|FF1D5FE0', '|FF44506A'].map(
    f => {
      const [on, color = 'FF0A1222', size = 11] = f.split('|');
      return `<font>${on}<sz val="${size}"/><color rgb="${color || 'FF0A1222'}"/><name val="Arial"/><family val="2"/></font>`;
    },
  );
  const fills = ['FF1D5FE0', 'FF6C93E8', 'FFFFF4CC', 'FF0B7A53', 'FFE9F7F0', 'FFEAF1FE'],
    line = s => `<${s} style="thin"><color rgb="FFC9D4E8"/></${s}>`;
  // [name, number format, font, fill, border, placing]
  const list = [
    ['base', 0, 0, 0, 0],
    ['title', 0, 2, 0, 0],
    ['must', 0, 1, 2, 1, 'c'],
    ['option', 0, 1, 3, 1, 'c'],
    ['egText', 49, 3, 4, 1, 'l'],
    ['egMoney', 165, 3, 4, 1, 'm'],
    ['egDay', 164, 3, 4, 1, 'l'],
    ['egPlain', 0, 3, 4, 1, 'm'],
    ['text', 49, 0, 0, 1, 'l'],
    ['money', 165, 0, 0, 1, 'm'],
    ['day', 164, 0, 0, 1, 'l'],
    ['plain', 0, 0, 0, 1, 'm'],
    ['guideHead', 0, 1, 5, 1, 'w'],
    ['guide', 0, 0, 6, 1, 'w'],
    ['guideName', 0, 4, 6, 1, 'w'],
    ['guideMoney', 165, 0, 6, 1, 'l'],
    ['total', 166, 4, 7, 0, 'm'],
    ['totalName', 0, 4, 7, 0, 'l'],
    ['dim', 0, 6, 0, 0],
    ['step', 0, 0, 0, 0, 'w'],
    ['link', 0, 5, 0, 0],
  ];
  const place = {
    c: '<alignment horizontal="center" vertical="center" wrapText="1"/>',
    w: '<alignment horizontal="left" vertical="center" wrapText="1" indent="1"/>',
    l: '<alignment horizontal="left" vertical="center" indent="1"/>',
    m: '<alignment vertical="center"/>',
  };
  list.forEach(([name], i) => {
    STYLE[name] = i;
  });
  return `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="3"><numFmt numFmtId="164" formatCode="d\\ mmm\\ yyyy"/><numFmt numFmtId="165" formatCode="${xmlText(money(''))}"/><numFmt numFmtId="166" formatCode="${xmlText(money(''))}"/></numFmts><fonts count="${fonts.length}">${fonts.join('')}</fonts>
<fills count="${fills.length + 2}"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fills.map(c => `<fill><patternFill patternType="solid"><fgColor rgb="${c}"/><bgColor indexed="64"/></patternFill></fill>`).join('')}</fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${['left', 'right', 'top', 'bottom'].map(line).join('')}<diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${list.length}">${list.map(([, n, f, l, b, p]) => `<xf numFmtId="${n}" fontId="${f}" fillId="${l}" borderId="${b}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"${p ? ` applyAlignment="1">${place[p]}</xf>` : '/>'}`).join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
};
const cellXml = (at, v, style) =>
  v === '' || v === null || v === undefined
    ? `<c r="${at}" s="${STYLE[style]}"/>`
    : v.formula
      ? `<c r="${at}" s="${STYLE[style]}"><f>${xmlText(v.formula)}</f></c>`
      : typeof v === 'number'
        ? `<c r="${at}" s="${STYLE[style]}"><v>${v}</v></c>`
        : `<c r="${at}" s="${STYLE[style]}" t="inlineStr"><is><t>${xmlText(v)}</t></is></c>`;
const rowXml = (n, cells, height) =>
  `<row r="${n}"${height ? ` ht="${height}" customHeight="1"` : ''}>${cells.join('')}</row>`;
const sheetXml = (tab, view, widths, rows, tail = '') =>
  `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><tabColor rgb="${tab}"/><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0" workbookViewId="0">${view}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="22" customHeight="1"/><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.join('')}</sheetData>${tail}<pageMargins left="0.5" right="0.5" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup orientation="landscape" fitToHeight="0"/></worksheet>`;
const LAST = 2000; // lines per sheet that have lists, checks and totals

function tableXml(key, lines) {
  const { cols, name, why, sum } = SHEETS[key],
    egs = exampleRows(key),
    guide = guideRows(key),
    first = 4 + egs.length,
    side = cols.length + 1;
  const isList = c => c[4] in LISTS,
    kind = c => ({ money: 'money', day: 'day', later: 'day', count: 'plain', rate: 'plain' })[c[4]] || 'text',
    value = (c, v) =>
      kind(c) === 'day' && RD.readDate(v) ? serial(RD.readDate(v)) : typeof v === 'string' ? RD.say(v) : v;
  const area = c => `${ref(c, first)}:${ref(c, LAST)}`,
    totals = cols.map((_, i) => (Array.isArray(sum) && sum.includes(i) ? { formula: `SUM(${area(i)})` } : ''));
  // Income and spending come at different times, so their total is worked out for one month.
  if (sum === 'often')
    totals[1] = {
      formula: [
        `SUM(${area(1)})`,
        ...Object.values(RD.OFTEN)
          .slice(1)
          .map(([word, f]) => `SUMIF(${area(2)},"${RD.say(word)}",${area(1)})*(${f}-1)`),
      ].join('+'),
    };
  const rows = [
    rowXml(1, [cellXml('A1', `${RD.say(name)}: ${RD.say(why)[0].toLowerCase()}${RD.say(why).slice(1)}`, 'title')], 30),
    rowXml(
      2,
      cols.map((_, i) =>
        cellXml(
          ref(i, 2),
          i ? totals[i] : sum === 'often' ? 'Total for one month' : 'Total of your lines',
          i ? 'total' : 'totalName',
        ),
      ),
      20,
    ),
  ];
  const count = Math.max(first + Math.max(lines.length + 60, key === 'payments' ? 400 : 60), 3 + guide.length);
  for (let n = 3; n <= count; n++) {
    const cells = [],
      eg = egs[n - 4],
      mine = lines[n - first],
      help = guide[n - 3];
    cols.forEach((c, i) =>
      cells.push(
        n === 3
          ? cellXml(ref(i, n), RD.say(c[0]), /optional/.test(c[0]) ? 'option' : 'must')
          : eg
            ? cellXml(ref(i, n), value(c, eg[i]), 'eg' + kind(c)[0].toUpperCase() + kind(c).slice(1))
            : cellXml(ref(i, n), mine ? value(c, mine[i]) : '', kind(c)),
      ),
    );
    if (help)
      help.forEach((v, i) =>
        cells.push(
          cellXml(
            ref(side + i, n),
            v,
            n === 3
              ? 'guideHead'
              : i === 0
                ? 'guideName'
                : typeof v === 'number' && cols[n - 4][4] === 'money'
                  ? 'guideMoney'
                  : 'guide',
          ),
        ),
      );
    rows.push(rowXml(n, cells, n === 3 ? 36 : 0));
  }
  const rule = (c, i) => {
    const hint = ` allowBlank="1" showInputMessage="1" promptTitle="${xmlText(
      RD.say(c[0])
        .replace(/ \(optional\)/, '')
        .slice(0, 32),
    )}" prompt="${xmlText(`${RD.say(c[2])} Example: ${typeof scaled(c, c[3]) === 'number' ? scaled(c, c[3]).toLocaleString('en-US').replace(/,/g, '') : scaled(c, c[3])}`.slice(0, 250))}" sqref="${area(i)}"`;
    const stop = (type, op, error, a, b) =>
      `<dataValidation type="${type}"${op ? ` operator="${op}"` : ''} showErrorMessage="1" errorTitle="Please check" error="${xmlText(error)}"${hint}><formula1>${a}</formula1>${b === undefined ? '' : `<formula2>${b}</formula2>`}</dataValidation>`;
    if (isList(c))
      return stop(
        'list',
        '',
        'Please pick a word from the list. Click the small arrow next to the cell.',
        `list_${c[4]}`,
      );
    return (
      {
        money: () => stop('decimal', 'greaterThanOrEqual', 'Only a plain number, without a minus sign or letters.', 0),
        count: () => stop('whole', 'between', 'A whole number, for example 31.', 0, 600),
        rate: () => stop('decimal', 'between', 'Only the number, for example 9.4', 0, 100),
        day: () => stop('date', 'between', 'Write a date like 5 Dec 2026.', serial('1990-01-01'), serial('2099-12-31')),
        later: () =>
          stop('date', 'between', 'Write a date like 5 Dec 2026.', serial('1990-01-01'), serial('2099-12-31')),
      }[c[4]]?.() || `<dataValidation${hint}/>`
    );
  };
  return sheetXml(
    'FF1D5FE0',
    `<pane ySplit="3" topLeftCell="A4" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${first}" sqref="A${first}"/>`,
    sheetWidths(key),
    rows,
    `<dataValidations count="${cols.length}">${cols.map(rule).join('')}</dataValidations>`,
  );
}

// path -> text of every part of the Excel file. lines: { key: rows } to start from what is already here.
function excelFiles(keys, lines = {}) {
  const styles = STYLES_XML(),
    tab = k => RD.say(SHEETS[k].name).slice(0, 31),
    names = ['Start here', ...keys.map(tab), 'Choices'],
    choices = choiceRows();
  const steps = HOWTO().map(t =>
      t.replace(
        'Words to pick from are in the sheet “Choices”.',
        'Where a small arrow shows, pick a word from the list. Click any cell to see what to write there.',
      ),
    ),
    table = 4 + steps.length;
  const start = sheetXml(
    'FF0B7A53',
    '<selection activeCell="A1" sqref="A1"/>',
    [5, 34, 96],
    [
      rowXml(1, [cellXml('B1', 'My money: how to fill this file', 'title')], 34),
      ...steps.map((t, i) =>
        rowXml(3 + i, [cellXml(`A${3 + i}`, i + 1, 'guideName'), cellXml(`B${3 + i}`, t, 'dim')], 20),
      ),
      rowXml(
        table,
        [cellXml(`B${table}`, 'Sheet (click to open)', 'must'), cellXml(`C${table}`, 'What goes in it', 'must')],
        24,
      ),
      ...keys.map((k, i) =>
        rowXml(
          table + 1 + i,
          [cellXml(`B${table + 1 + i}`, tab(k), 'link'), cellXml(`C${table + 1 + i}`, RD.say(SHEETS[k].why), 'base')],
          20,
        ),
      ),
    ],
    `<hyperlinks>${keys.map((k, i) => `<hyperlink ref="B${table + 1 + i}" location="${xmlText(`'${tab(k)}'!A${4 + exampleRows(k).length}`)}" display="${xmlText(tab(k))}"/>`).join('')}</hyperlinks>`,
  );
  const sheets = [
    start,
    ...keys.map(k => tableXml(k, lines[k] || [])),
    sheetXml(
      'FF8591A8',
      '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/>',
      choices[0].map(() => 36),
      choices.map((r, n) =>
        rowXml(
          n + 1,
          r.map((v, i) => cellXml(ref(i, n + 1), v, n ? 'base' : 'must')),
          n ? 0 : 26,
        ),
      ),
    ),
  ];
  const size = i => choices.filter(r => r[i] !== '').length,
    head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n',
    kinds = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
    packs = 'http://schemas.openxmlformats.org/package/2006';
  const parts = {
    '[Content_Types].xml': `<Types xmlns="${packs}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`,
    '_rels/.rels': `<Relationships xmlns="${packs}/relationships"><Relationship Id="rId1" Type="${kinds}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${kinds}"><bookViews><workbookView activeTab="${keys.length === 1 ? 1 : 0}"/></bookViews><sheets>${names.map((n, i) => `<sheet name="${xmlText(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><definedNames>${Object.keys(
      LISTS,
    )
      .map((k, i) => [`list_${k}`, i])
      .sort()
      .map(([n, i]) => `<definedName name="${n}">Choices!$${ref(i, '')}$2:$${ref(i, '')}$${size(i)}</definedName>`)
      .join('')}</definedNames><calcPr calcId="0" fullCalcOnLoad="1"/></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships xmlns="${packs}/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${kinds}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${kinds}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': styles,
    ...Object.fromEntries(sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, s])),
  };
  return Object.fromEntries(Object.entries(parts).map(([path, text]) => [path, head + text]));
}
// X is the spreadsheet library, which also knows how to zip.
function zipFiles(X, files) {
  const box = X.CFB.utils.cfb_new({ root: 'R' });
  Object.entries(files).forEach(([path, text]) => X.CFB.utils.cfb_add(box, path, new TextEncoder().encode(text)));
  return X.CFB.write(box, { fileType: 'zip', type: 'array', compression: true });
}

if (typeof module !== 'undefined')
  module.exports = {
    SHEETS,
    LISTS,
    listOf,
    pick,
    clearNumber,
    readSheet,
    issueText,
    earlier,
    knownLoan,
    alreadyIn,
    useSheets,
    linesOf,
    HOWTO,
    sheetRows,
    sheetWidths,
    choiceRows,
    excelFiles,
    zipFiles,
  };
