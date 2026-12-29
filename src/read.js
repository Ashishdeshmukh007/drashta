// Turns the inside of a statement file into payments or fund holdings. No screen code, no file access.
const CO = typeof module !== 'undefined' ? require('./logic.js') : { coin, MOST };
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const pad = n => String(n).padStart(2, '0');
const cents = n => Math.round(n * 100);
const DATE = String.raw`\d{4}[-/.]\d{2}[-/.]\d{2}|\d{1,2}(?:[-/. ]|\. )(?:\d{1,2}|[A-Za-zÀ-ž]{3,10})[-/., ]+\d{2,4}|\d{2},\d{2},\d{4}`;
// Month names around the euro, by their first letters and without accents. English ones are in MONTHS.
const MORE_MONTHS = {
  ene: 1,
  gen: 1,
  sty: 1,
  lut: 2,
  fev: 2,
  mrz: 3,
  maa: 3,
  avr: 4,
  abr: 4,
  kwi: 4,
  mai: 5,
  mei: 5,
  mag: 5,
  maj: 5,
  juin: 6,
  giu: 6,
  cze: 6,
  juil: 7,
  lug: 7,
  lip: 7,
  aou: 8,
  ago: 8,
  sie: 8,
  set: 9,
  wrz: 9,
  okt: 10,
  out: 10,
  ott: 10,
  paz: 10,
  lis: 11,
  dez: 12,
  dic: 12,
  gru: 12,
};
const monthOf = w => {
  const s = w
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return MONTHS.indexOf(s.slice(0, 3)) + 1 || MORE_MONTHS[s.slice(0, 4)] || MORE_MONTHS[s.slice(0, 3)] || 0;
};
// 1,234.50 in most places; 1.234,50 or 1234,50 or 1 234,50 in much of Europe; 1'234.50 in Switzerland.
const SIGN = String.raw`(?:₹|Rs\.?|INR|€|EUR|£|GBP|US\$|S\$|A\$|C\$|\$|USD|AED|CHF|kr|SEK|zł|PLN|¥|JPY)`;
const AFTER = String.raw`(?:€|EUR|zł|PLN|kr|SEK|CHF|GBP|USD|AED|INR)`;
const EURO = String.raw`(?<![\d.,])(?:\d{1,3}(?:[.’'\s]\d{3})+|\d+),\d{2}(?![\d.,])`;
const MONEY = String.raw`[-+(]?\s*${SIGN}?\s*-?(?:${EURO}|\d[\d,’']*\.\d{1,2})-?\s*${AFTER}?\)?\s*(?:\(?(?:Cr|Dr|CR|DR|C|D)\.?\)?(?![A-Za-z]))?`;

// Day first, as in India and Europe, unless the file is American. Returns YYYY-MM-DD or ''.
function readDate(v, american = CO.coin.code === 'USD') {
  if (v instanceof Date) return isNaN(v) ? '' : `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}`;
  const s = String(v ?? '').trim();
  let y, m, d, x;
  if ((x = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/) || s.match(/^((?:19|20)\d\d)(\d\d)(\d\d)$/)))
    [, y, m, d] = x;
  else if (
    (x =
      s.match(/^(\d{1,2})(?:[-/. ]|\. )(\d{1,2}|[A-Za-zÀ-ž]{3,10})[-/., ]+(\d{4}|\d{2})(?!\d)/) ||
      s.match(/^(\d{2}),(\d{2}),(\d{4})$/))
  ) {
    [, d, m, y] = x;
    if (!/\d/.test(m)) m = monthOf(m);
    else if (american && s[2] !== ',') [d, m] = [m, d];
  } else if ((x = s.match(/^([A-Za-z]{3,9})\.? (\d{1,2}),? (\d{4})$/)))
    [m, d, y] = [monthOf(x[1]), x[2], x[3]]; // Dec 5, 2026
  else return '';
  [y, m, d] = [+y, +m, +d];
  if (y < 100) y += 2000;
  if (y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1 || d > new Date(y, m, 0).getDate()) return '';
  return `${y}-${pad(m)}-${pad(d)}`;
}

// "1,234.50 Dr" -> { n: 1234.5, side: 'dr' }. Empty or text -> null.
function readMoney(v) {
  if (typeof v === 'number') return Math.abs(v) <= CO.MOST ? { n: Math.abs(v), side: v < 0 ? 'dr' : '' } : null;
  let s = String(v ?? '')
    .trim()
    .replace(/(\d)[’'\s](?=\d{3}(?!\d))/g, '$1')
    .replace(/^(.*\d)-$/, '-$1');
  // A last comma with one or two digits behind it is a decimal mark. Nobody writes thousands that way.
  s = s.replace(
    /(?<![\d.,])(\d{1,3}(?:\.\d{3})+|\d+),(\d{1,2})(?![\d.,])/,
    (_, whole, part) => `${whole.replace(/\./g, '')}.${part}`,
  );
  if (CO.coin.code === 'EUR') s = s.replace(/(?<![\d.,])\d{1,3}(\.\d{3})+(?![\d.,])/, n => n.replace(/\./g, '')); // 1.234 is a thousand there
  const x = s.match(
    new RegExp(
      `^([-+−(]?)\\s*${SIGN}?\\s*([-−]?)(\\d[\\d,]*(?:\\.\\d+)?)\\s*${AFTER}?\\)?\\s*\\(?(cr|dr|c|d)?\\.?\\)?$`,
      'i',
    ),
  );
  if (!x || Number(x[3].replace(/,/g, '')) > CO.MOST) return null;
  const side = (x[4] || '').toLowerCase()[0];
  return {
    n: Number(x[3].replace(/,/g, '')),
    side: side ? side + 'r' : /[-−(]/.test(x[1]) || x[2] ? 'dr' : x[1] === '+' ? 'cr' : '',
  };
}

// Long number runs (account, phone, card, reference), IBAN and PAN never get stored.
const IBAN = /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,3})?\b/g;
const hide = s =>
  String(s ?? '')
    .replace(IBAN, m => (m.replace(/\D/g, '').length > 9 ? '' : m))
    .replace(/[A-Z]{5}\d{4}[A-Z]\b/g, '')
    .replace(/[\dXx*]{4,}\d{4,}|\d{7,}/g, '')
    .replace(/\s+/g, ' ')
    .trim();

// Both banks print the same 12-digit UPI reference. Its last 5 digits are enough to match the two sides.
const upiRef = s =>
  String(s)
    .match(/(?<!\d)\d{12}(?!\d)/)?.[0]
    .slice(-5) || '';

// ---- which column is what ----
// Headings as banks in India, Europe, Britain and America print them.
const COLUMNS = [
  [
    'type',
    /^\(?(dr|debit|debet)\s*\.?\s*[/|]\s*(cr|credit)|^(cr|credit)\s*\.?\s*[/|]\s*(dr|debit)|^(transaction |txn )?type$|^(af ?\/? ?bij|soll ?\/ ?haben|credit debit indicator)$/i,
  ],
  ['state', /^(state|status)$/i],
  ['currency', /^(currency|währung|waehrung|whg|munt|muntsoort|valuta|devise|divisa|waluta)\.?$/i],
  ['balance', /balance|^(running )?bal\b|(?<!start)saldo|^solde|^disponible$/i],
  [
    'debit',
    /withdraw|debit|^dr\b|paid out|^money out|^soll$|^débit|^cargo|^uscite|^addebit|^belastung|^lastschrift(?! urs)|^debet$|^outflow/i,
  ],
  [
    'credit',
    /deposit|credit(?!or)|^cr\b|paid in|^money in|^haben$|^crédit|^abono|^entrate|^accredit|^gutschrift|^kredit$|^inflow/i,
  ],
  ['by', /^(zahlungspflichtige|payer$)/i],
  [
    'who',
    /^(partner ?name|counter ?part(y|ie)|name$|name zahlungs|naam|beg(ü|ue|u)nstigter|auftraggeber|zahlungsempf|empf(ä|ae|a)nger|payee|beneficiary|merchant|contrepartie|nombre$|namn$|mottagare|dane kontrah)/i,
  ],
  [
    'desc',
    /narration|description|particular|remark|(?<!^)details|^transactions?( reference)?$|verwendungszweck|^beschreibung|^avisierung|omschrijving|^mededeling|^libell|^détail|^concepto|^descri|^causale|^operazione|^dettagli|^opis|^tytu|^beskriv|^rubrik/i,
  ],
  ['note', /^(details|buchungstext|vorgang|label|text|tekst|memo|notes?)$|reference$/i], // used only where there is nothing better, or beside a name
  [
    'amount',
    /amount|^amt|^betrag|^bedrag|^montant|^importe|^importo|^value( \(|$)|^umsatz( in| \(|$)|^bel[oø][pb]|^kwota/i,
  ],
  ['fee', /^(fees?|gebühr)$/i],
  [
    'date',
    /^(tran|txn|post)[a-z.]* ?(date|dt)|^(booking|completed|effective) date|^date|^dat(um|o)\b|^buchung(stag|sdatum)?$|^boek(ings)?datum|^fecha|^data\b|^bokf[^ ]*$/i,
  ],
  ['valueDate', /^value ?(date|dt)|^valuta ?dat|^wert|^f\. ?valor|^started date/i],
];
const columnOf = label => {
  const s = String(label ?? '')
    .replace(/[\s_]+/g, ' ')
    .replace(/^ ?#|\*\w+ ?$/g, '')
    .trim();
  return COLUMNS.find(([, re]) => re.test(s))?.[0];
};
const CODE = /\b(INR|EUR|USD|GBP|AED|SGD|AUD|CAD|CHF|SEK|PLN|JPY)\b/;

function findHeader(rows) {
  for (let i = 0; i < Math.min(rows.length, 80); i++) {
    const at = {},
      all = {};
    rows[i].forEach((cell, c) => {
      const k = String(cell ?? '').length < 45 && columnOf(cell);
      if (k) {
        at[k] ??= c;
        (all[k] ??= []).push(c);
      }
    });
    at.date ??= at.valueDate;
    if (
      at.date === undefined ||
      !(all.who || all.desc || all.note) ||
      (at.amount === undefined && at.debit === undefined && at.credit === undefined)
    )
      continue;
    at.amount = all.amount?.find(c => String(rows[i][c]).includes(CO.coin.code)) ?? at.amount;
    const more = all.who ? [...(all.desc || []), ...(all.note || [])] : all.desc || all.note;
    const code = ['amount', 'debit', 'credit']
      .map(k => rows[i][at[k]] ?? '')
      .join(' ')
      .match(CODE)?.[1];
    return {
      row: i,
      at,
      code,
      owing: all.type?.find(c => c === at.balance + 1),
      out: [...(all.who || []), ...more],
      in: [...(all.by || all.who || []), ...more],
      names: [...(all.who || []), ...(all.by || [])],
    };
  }
  return null;
}
// The words of one payment. A name from its own column stands first, before a " · ", so nothing has to guess it later.
function wordsOf(row, columns, names) {
  if (columns.length === 1) return String(row[columns[0]] ?? '');
  const parts = columns
    .map(c => ({ t: String(row[c] ?? '').trim(), name: names.includes(c) }))
    .filter(p => /\p{L}{2}/u.test(p.t));
  return parts
    .filter((p, i) => !parts.slice(0, i).some(q => q.t.toLowerCase().includes(p.t.toLowerCase())))
    .reduce((s, p, i) => s + (i ? (i === 1 && parts[0].name ? ' · ' : ' - ') : '') + p.t, '');
}

const NOISE =
  /(opening|closing|beginning|ending|previous|new) balance|^\W*(grand )?total|page \d|statement summary|brought forward|carried forward|b\/f|c\/f|generated on|end of statement|(anfangs|end|start)saldo|(alter|neuer) (konto)?(stand|saldo)|(ancien|nouveau) solde/i;
const OPENS =
  /(opening|beginning|previous) balance|brought forward|b\/f|(anfangs|start)saldo|alter (konto)?(stand|saldo)|ancien solde/i;
const NO_PAYMENT = /^\W*((opening|closing|beginning|ending) balance|brought forward|carried forward|b\/f\b|c\/f\b)/i; // even with an amount beside it
const GONE = /^(revert|declin|fail|cancel|pending|reject|vorgemerkt|abgelehnt|storn)/i; // did not happen, or not yet
const PAID_BACK = /thank|merci|besten dank|erhalten|received|autopay|refund|reversal|return|cashback|credit/i,
  THANKS = /thank|merci|besten dank|erhalten|received|autopay/i;
// The word beside an amount that says which way it went.
const sideOf = v => {
  const s = String(v ?? '')
    .toLowerCase()
    .replace(/[^a-z+-]/g, '');
  return /^(c|cr|credit|k|kredit|h|haben|bij|deposit|received|in|\+)$/.test(s)
    ? 'c'
    : /^(d|dr|debit|debet|s|soll|af|withdrawal|sent|paid|out|-)$/.test(s)
      ? 'd'
      : '';
};

// 12/05/2026 is 12 May in most places and 5 December in America. A day above 12 anywhere in the file settles it.
function monthFirst(rows) {
  const parts = rows
    .flat()
    .map(c => String(c ?? '').match(/^(\d{1,2})[-/.](\d{1,2})[-/.]\d{2,4}\b/))
    .filter(Boolean);
  return !parts.some(p => p[1] > 12) && (parts.some(p => p[2] > 12) || CO.coin.code === 'USD');
}

// Table rows (from CSV, Excel or a rebuilt PDF) -> payments. Money out is negative.
function rowsToPayments(rows, kind, american) {
  const head = findHeader(rows);
  if (!head) return null;
  const { at } = head,
    list = [],
    skipped = [];
  let opening = null,
    foreign = '';
  for (const row of rows.slice(head.row + 1)) {
    const cell = k => (at[k] === undefined ? '' : row[at[k]]);
    const text = row
      .map(c => String(c ?? ''))
      .join(' ')
      .trim();
    if (!text) continue;
    const date = readDate(cell('date'), american),
      balance = readMoney(cell('balance'));
    if (balance && head.owing !== undefined && sideOf(row[head.owing]) === 'd') balance.side = 'dr';
    const debit = readMoney(cell('debit')),
      credit = readMoney(cell('credit')),
      amount = readMoney(cell('amount'));
    const n = debit?.n || credit?.n || amount?.n || 0,
      words = wordsOf(row, head.out, head.names);
    if (NOISE.test(text) && !(date && n && !NO_PAYMENT.test(words))) {
      if (OPENS.test(text)) opening = balance ?? credit ?? amount ?? opening;
      continue;
    }
    if (!date && !n && list.length && words.trim()) {
      // the description ran on to the next line
      if (list.at(-1).text.length < 200) list.at(-1).text += ' ' + words.trim();
      continue;
    }
    if (!date || !n) {
      if (/\d\.\d{2}\b|\d,\d{2}(?![\d,])/.test(text)) skipped.push(hide(text).slice(0, 120));
      continue;
    }
    if (GONE.test(String(cell('state')).trim())) continue;
    const code =
      String(cell('currency'))
        .trim()
        .match(/^[A-Z]{3}$/)?.[0] ||
      String(cell('amount')).match(CODE)?.[1] ||
      head.code ||
      CO.coin.code;
    if (code !== CO.coin.code) {
      foreign = code;
      skipped.push(`${hide(text).slice(0, 100)} (in ${code}, so not counted)`);
      continue;
    }
    const mark = debit?.n ? 'd' : credit?.n ? 'c' : sideOf(cell('type')) || amount.side[0] || '';
    list.push({
      date,
      text: mark === 'c' && head.in[0] !== head.out[0] ? wordsOf(row, head.in, head.names) : words,
      n,
      mark,
      minus: !debit?.n && !credit?.n && !sideOf(cell('type')) && /[-−(]/.test(String(cell('amount'))),
      how: String(cell('type')),
      fee: readMoney(cell('fee'))?.n || 0,
      row,
      balance: balance ? (balance.side === 'dr' ? -balance.n : balance.n) : null,
    });
  }
  if (foreign && !list.length) return { list, foreign };
  return { list: tidyOrder(list), skipped, ...direction(list, kind, head), ...checkBalance(list, opening) };
}

// Which way each payment went: the word or column that says so, else the sign, else (in checkBalance) the running balance.
function direction(list, kind, head) {
  const has = m => list.some(p => p.mark === m),
    minus = list.filter(p => p.minus),
    plain = list.filter(p => !p.minus),
    back = l => l.length > 0 && l.every(p => PAID_BACK.test(p.text));
  // Some card files write what you spent as plus and what you paid back as minus.
  const turned =
    minus.length &&
    list.every(p => p.balance === null) &&
    (kind === 'card'
      ? back(minus) || (!back(plain) && plain.length > minus.length)
      : back(minus) && minus.some(p => THANKS.test(p.text)) && plain.length > minus.length);
  // A plain amount in a list with "-12.50" came in. In a list with "12.50 Cr" it went out.
  const rest = has('d') && !has('c') ? 'c' : 'd',
    known = has('d') !== has('c') || kind === 'card';
  list.forEach(p => {
    const side = turned ? (p.minus ? 'c' : 'd') : p.mark || rest;
    p.sure = Boolean(p.mark) || known;
    p.value = side === 'c' ? p.n : -p.n;
    if (side === 'c' && !p.mark && head.in[0] !== head.out[0]) p.text = wordsOf(p.row, head.in, head.names);
  });
  return {
    ...(turned ? { kind: 'card' } : {}),
    unsure: list.length > 0 && !list.some(p => p.sure) && list.every(p => p.balance === null),
  };
}

// Oldest first, whichever way the bank printed it.
function tidyOrder(list) {
  const fits = l =>
    l.filter(
      (p, i) =>
        i &&
        p.balance !== null &&
        l[i - 1].balance !== null &&
        Math.abs(cents(p.balance - l[i - 1].balance)) === cents(p.n),
    ).length;
  const down =
    list.length > 1 &&
    (list[0].date > list.at(-1).date || (list[0].date === list.at(-1).date && fits([...list].reverse()) > fits(list)));
  if (down) list.reverse();
  return list;
}

// The running balance proves every line was read. Where the bank gives no in/out column, it settles that too.
function checkBalance(list, opening) {
  // Some files print today's balance on every line. That proves nothing, but it is the balance.
  if (list.length > 1 && list.every(p => p.balance !== null && p.balance === list[0].balance)) {
    const { balance } = list[0];
    list.forEach(p => {
      p.balance = null;
    });
    return { adds: null, jumps: 0, balance };
  }
  if (list.length < 2 || list.some(p => p.balance === null)) return { adds: null, jumps: 0 };
  let jumps = 0;
  list.forEach((p, i) => {
    const before = i ? list[i - 1].balance : opening ? (opening.side === 'dr' ? -opening.n : opening.n) : null;
    if (before === null) {
      if (!p.sure && /salary|payroll|credit|deposit|received|refund|interest/i.test(p.text))
        p.value = Math.abs(p.value);
      return;
    } // nothing proves the first line, so its words decide
    const step = q => cents(q.balance - before),
      withFee = q => cents(q.value) - cents(q.fee);
    const fits = q =>
      step(q) === cents(q.value) ||
      step(q) === withFee(q) ||
      (!q.sure && Math.abs(step(q)) === Math.abs(cents(q.value)));
    // Banks sometimes print two payments of one day in the wrong order. Take the one the balance asks for.
    const at = list.slice(i, i + 12).findIndex(q => q.date === p.date && fits(q));
    if (at < 0) {
      jumps++;
      return;
    }
    if (at) list.splice(i, 0, ...list.splice(i + at, 1));
    const q = list[i];
    if (!q.sure) q.value = Math.sign(q.balance - before) * Math.abs(q.value);
    else if (step(q) !== cents(q.value)) q.value = withFee(q) / 100; // the fee left with the payment
  });
  return { adds: jumps === 0, jumps };
}

// Some banks (HSBC UK, Wells Fargo) send no headings at all. Then the cells themselves tell which column is which.
function addHeadings(rows) {
  const full = rows.filter(r => r.some(c => String(c ?? '').trim())),
    width = Math.max(0, ...full.map(r => r.length)),
    columns = Array.from({ length: width }, (_, c) => c);
  const most = (c, test) => full.filter(r => test(r[c])).length >= full.length * 0.9;
  const date = columns.find(c => most(c, v => readDate(v, true) || readDate(v, false)));
  const money = columns.filter(
    c => c !== date && most(c, v => typeof v === 'number' || (/[.,]\d{1,2}\D{0,5}$/.test(String(v)) && readMoney(v))),
  );
  const letters = c => full.reduce((n, r) => n + (String(r[c] ?? '').match(/\p{L}/gu)?.length || 0), 0),
    words = columns.filter(c => c !== date && !money.includes(c)).sort((a, b) => letters(b) - letters(a))[0];
  if (full.length < 2 || date === undefined || !money.length || words === undefined || letters(words) < full.length * 3)
    return null;
  const head = Array(width).fill('');
  Object.assign(head, { [date]: 'Date', [words]: 'Description', [money[0]]: 'Amount' });
  return { head, last: money.length > 1 ? money.at(-1) : undefined };
}

// ---- PDF: words with positions -> table rows ----
// items: { s, x, x1, y, h } with y growing downwards, one array per page.
function itemsToLines(pages) {
  return pages.flatMap((items, page) => {
    const lines = [];
    [...items]
      .filter(i => i.s.trim())
      .sort((a, b) => a.y - b.y || a.x - b.x)
      .forEach(i => {
        const line = lines.findLast(l => Math.abs(l.y - i.y) < 2.6);
        if (line) line.items.push(i);
        else lines.push({ y: i.y, page, items: [i] });
      });
    return lines.map(l => {
      const cells = [];
      l.items
        .sort((a, b) => a.x - b.x)
        .forEach(i => {
          const last = cells.at(-1),
            gap = last ? i.x - last.x1 : 99,
            h = i.h || 8;
          if (last && gap < h * 0.8) {
            last.s += (gap > h * 0.12 && !last.s.endsWith(' ') ? ' ' : '') + i.s;
            last.x1 = Math.max(last.x1, i.x1);
          } else cells.push({ s: i.s, x: i.x, x1: i.x1 });
        });
      cells.forEach(c => {
        c.s = c.s.replace(/\s+/g, ' ').trim();
      });
      return { y: l.y, page, cells, text: cells.map(c => c.s).join(' ') };
    });
  });
}

// Cuts "01/07/26 UPI-SHOP 412.00 9,588.00" into date, words and amounts, keeping rough positions.
function cutCell(c) {
  const parts = [],
    re = new RegExp(`(?<![\\w@./-])(${DATE})(?![\\w/-])|(?<![\\w.,/-])(${MONEY})(?![\\w.,/-])`, 'g');
  const width = (c.x1 - c.x) / Math.max(c.s.length, 1);
  let from = 0;
  const push = (s, start, type) => {
    if (s.trim())
      parts.push({ s: s.trim(), x: c.x + start * width, x1: c.x + (start + s.trimEnd().length) * width, type });
  };
  for (const m of c.s.matchAll(re)) {
    if (m[1] && !readDate(m[1], true) && !readDate(m[1], false)) continue;
    push(c.s.slice(from, m.index), from, 'word');
    push(m[0], m.index, m[1] ? 'date' : 'money');
    from = m.index + m[0].length;
  }
  push(c.s.slice(from), from, 'word');
  return parts;
}

function linesToRows(lines) {
  let cols = null;
  const rows = [['Date', 'Description', 'Debit', 'Credit', 'Amount', 'Type', 'Balance']];
  let last = null,
    above = '';
  const dated = l => l.cells.length > 1 && l.cells.flatMap(cutCell)[0]?.type === 'date';
  for (let i = 0; i < lines.length; i++) {
    const near = lines.slice(i, i + 3).filter(l => l.page === lines[i].page && l.y - lines[i].y < 17);
    const labels = near
      .flatMap(l => l.cells)
      .filter(c => c.s.length < 45)
      .map(c => ({ ...c, k: columnOf(c.s) }))
      .filter(c => c.k);
    const has = k => labels.some(c => c.k === k);
    if (
      !lines[i].cells.some(c => readDate(c.s)) &&
      columnOf(lines[i].cells[0]?.s) &&
      has('date') + has('valueDate') &&
      (has('desc') || has('note')) &&
      (has('debit') || has('credit') || has('amount'))
    ) {
      cols = labels.filter(c => ['debit', 'credit', 'amount', 'balance'].includes(c.k));
      cols.desc = labels.find(c => c.k === 'desc') || labels.find(c => c.k === 'note');
      // Skip the other lines of a tall heading, but stop at the first real row.
      const body = near.findIndex(
        (l, n) => n && l.cells.some(c => c.s.length >= 45 || cutCell(c).some(p => p.type !== 'word')),
      );
      i += (body < 0 ? near.filter(l => l.cells.some(c => columnOf(c.s))).length : body) - 1;
      last = null;
      continue;
    }
    const line = lines[i],
      parts = line.cells.flatMap(cutCell);
    const start = parts.findIndex(p => p.type === 'date');
    const money = parts.filter(p => p.type === 'money');
    const lead = parts
      .slice(0, Math.max(start, 0))
      .map(p => p.s)
      .join(' ');
    if (start >= 0 && lead.length < 8 && money.length) {
      const row = [
        parts[start].s,
        above +
          parts
            .slice(start + 1)
            .filter(p => p.type === 'word' && !/^\d{4,}$/.test(p.s) && !/^(cr|dr)\.?$/i.test(p.s))
            .map(p => p.s)
            .join(' '),
        '',
        '',
        '',
        '',
        '',
      ];
      if (cols?.length) {
        money.forEach(m => {
          // Amounts line up on the right, so compare right edges as well as middles.
          const far = c => Math.min(Math.abs(c.x1 - m.x1), Math.abs((c.x + c.x1) / 2 - (m.x + m.x1) / 2));
          const c = cols.reduce((a, b) => (far(b) < far(a) ? b : a));
          const at = { debit: 2, credit: 3, amount: 4, balance: 6 }[c.k];
          if (!row[at]) row[at] = m.s;
        });
        const tail = parts.at(-1).s;
        if (/^(cr|dr)\.?$/i.test(tail)) row[5] = tail;
      } else {
        row[4] = money[0].s;
        if (money.length > 1) row[6] = money.at(-1).s;
      }
      rows.push(row);
      above = '';
      last = { line, more: 0 };
    } else if (
      cols &&
      !money.length &&
      start < 0 &&
      !NOISE.test(line.text) &&
      lines[i + 1]?.page === line.page &&
      dated(lines[i + 1]) &&
      lines[i + 1].y - line.y < 12 &&
      (!i || lines[i - 1].page !== line.page || lines[i + 1].y - line.y < (line.y - lines[i - 1].y) * 0.8)
    ) {
      above = line.text + ' '; // tall rows with the date in the middle: this line belongs to the date below it
    } else if (
      last &&
      line.page === last.line.page &&
      line.y - last.line.y < 40 &&
      last.more < 3 &&
      !money.length &&
      start < 0 &&
      !NOISE.test(line.text) &&
      (!cols?.desc || Math.abs(line.cells[0].x - cols.desc.x) < 60)
    ) {
      rows.push(['', line.text, '', '', '', '', '']);
      last = { line, more: last.more + 1 };
    } else {
      last = null;
      if (money.length && cols)
        rows.push([
          '',
          NOISE.test(line.text) ? line.text : '',
          '',
          '',
          '',
          '',
          NOISE.test(line.text) ? money.at(-1).s : line.text,
        ]);
    }
  }
  return rows;
}

// ---- who issued it ----
const BANKS = [
  ['HDFC Bank', /hdfc bank/i],
  ['ICICI Bank', /icici bank|OpTransactionHistory/i],
  ['SBI Card', /sbi card/i],
  ['SBI', /state bank of india|\bsbi\b|\bSBIN0/i],
  ['Axis Bank', /axis bank/i],
  ['Kotak', /kotak/i],
  ['IDFC FIRST', /idfc/i],
  ['Yes Bank', /yes bank/i],
  ['IndusInd', /indusind/i],
  ['Bank of Baroda', /bank of baroda|\bbob\b/i],
  ['PNB', /punjab national|\bpnb\b/i],
  ['Canara Bank', /canara/i],
  ['Union Bank', /union bank/i],
  ['Federal Bank', /federal bank/i],
  ['IDBI', /idbi/i],
  ['AU Bank', /au small|\bau bank/i],
  ['American Express', /american express|amex/i],
  ['HSBC', /hsbc/i],
  ['Bank of India', /bank of india/i],
  ['Indian Bank', /indian bank/i],
  ['RBL Bank', /\brbl\b/i],
];

// head = what is printed above the table; page = the whole first page, where cards print their dues.
function describe(head, fileName, page = head, american) {
  const first = s =>
    BANKS.map(([n, re]) => [n, s.search(re)])
      .filter(([, i]) => i >= 0)
      .sort((a, b) => a[1] - b[1])[0]?.[0];
  const short =
    first(head) ||
    first(fileName.replace(/[_-]+/g, ' ')) ||
    BANKS.find(([n]) => new RegExp(`\\b${n.split(' ')[0]}\\b`, 'i').test(fileName.replace(/[_-]+/g, ' ')))?.[0];
  const card =
    /credit card|card (no|number)|minimum (amount|payment) due|total (amount |payment )?due/i.test(head) ||
    /credit.?card/i.test(fileName);
  const iban = head
    .match(IBAN)
    ?.find(m => m.replace(/\D/g, '').length > 9)
    ?.replace(/\D/g, '');
  const number =
    (card
      ? head.match(/card\s*(?:no|number)?\.?[^\d\nXx*]{0,20}([\dXx*][\dXx* ]{6,24}\d{4})\b/i)
      : head.match(/(?:account|a\/c|acct)\s*(?:no|number)?\.?[^\d\nXx*]{0,20}([\dXx*]{4,20})\b/i))?.[1].replace(
      /\D/g,
      '',
    ) || iban;
  const period = head.match(new RegExp(`(${DATE})\\s*(?:to|till|-|–)\\s*:?\\s*(${DATE})`, 'i'));
  const due = re => Number(page.match(re)?.[1].replace(/,/g, '')) || 0;
  const holder =
    head
      .match(
        /(?:account (?:number|no)[^\n]*?-\s*|(?:^|\n)\s*(?:mr|mrs|ms|name|account name|customer name)\s*[.:]*\s*)([A-Z][A-Za-z. ]{6,40})/i,
      )?.[1]
      .trim() || '';
  return {
    bank: short || '',
    holder,
    kind: card ? 'card' : 'bank',
    last4: number?.length >= 4 ? number.slice(-4) : '',
    from: period ? readDate(period[1], american) : '',
    to: period ? readDate(period[2], american) : '',
    due: card ? due(/total\s+(?:amount\s+|payment\s+)?due\D{0,40}?([\d,]+\.\d{2})/i) : 0,
    min: card ? due(/minimum\s+(?:amount\s+|payment\s+)?due\D{0,40}?([\d,]+\.\d{2})/i) : 0,
  };
}

// QR stickers and payment machines have tell-tale UPI ids, so this was a shop and not a friend.
const SHOP =
  /\bq\d{5,}@|paytmqr|paytm[-.]|bharatpe|vyapar|eazypay|gpay-\d|ibkpos|razorpay|payu|cashfree|pinelabs|\bpos\.|getepay|\bmab\.|\.rzp|billdesk|verified (paytm )?m|pay to bharat|\bPOS\b/i;
const BY_CARD =
  /card[_ ]payment|kartenzahlung|betaalautomaat|contactless|chip & pin|presentment|debit_card|^pos |paiement (par )?(carte|cb)\b/i;
// Banks cut names short ("ASHOK KUMA"), so compare the beginnings.
const isOwner = (text, holder) =>
  holder.length > 7 &&
  String(text)
    .toUpperCase()
    .split(/[-/]/)
    .some(p => p.trim().length > 7 && holder.toUpperCase().startsWith(p.trim()));

function readStatement(rows, head, fileName, page) {
  const american = monthFirst(rows),
    about = describe(head, fileName, page, american);
  const got = rowsToPayments(rows, about.kind, american);
  if (got?.foreign && !got.list.length) return { type: 'currency', code: got.foreign };
  if (!got || !got.list.length) return null;
  const { list } = got;
  const { holder, ...kept } = about; // the name only helps to spot payments to yourself; it is not kept
  return {
    type: 'payments',
    ...kept,
    ...got,
    from: about.from && about.from <= list[0].date ? about.from : list[0].date,
    to: about.to && about.to >= list.at(-1).date ? about.to : list.at(-1).date,
    list: list.map(p => ({
      date: p.date,
      value: p.value,
      balance: p.balance,
      own: isOwner(p.text, holder),
      shop: SHOP.test(p.text) || BY_CARD.test(`${p.how} ${p.text}`),
      text: hide(p.text).slice(0, 80).trim(),
      ref: upiRef(p.text),
    })),
  };
}

// ---- mutual funds ----
const num2 = s => Number(String(s).replace(/,/g, ''));
const fundName = s =>
  hide(
    s
      .replace(/^(\d{1,4} )?[A-Z0-9]{2,12}\s*-\s*/, '')
      .replace(
        /\(formerly.*?\)|\(erstwhile.*?\)|\(non-demat\)|\(demat\)|\(advisor.*?\)|registrar\s*:.*$|-?\s*ISIN\s*:.*$/gi,
        '',
      ),
  )
    .replace(/[-\s]+$/, '')
    .slice(0, 90);

// Sold units leave oldest first, as the tax rules count them. A rejected instalment takes back the newest.
function sell(lots, units, newest) {
  while (units > 1e-6 && lots.length) {
    const lot = newest ? lots.at(-1) : lots[0],
      part = Math.min(units, lot.units);
    lot.paid -= (lot.paid * part) / lot.units;
    lot.units -= part;
    units -= part;
    if (lot.units < 1e-6) {
      if (newest) lots.pop();
      else lots.shift();
    }
  }
}
// Trusted only when the units left match the statement; otherwise the cost stays unknown.
const costOf = (lots, units) =>
  lots && Math.abs(lots.reduce((s, l) => s + l.units, 0) - units) < 0.01
    ? Math.round(lots.reduce((s, l) => s + l.paid, 0) * 100) / 100
    : 0;

// The CAMS + KFintech statement that covers every fund house. Both the detailed and the summary kind.
function readCas(lines) {
  const text = lines.map(l => l.text);
  if (!text.slice(0, 60).some(t => /consolidated account (statement|summary)/i.test(t))) return null;
  const funds = [];
  let name = '',
    lots = null; // units bought and still held, for files that do not print the cost
  text.forEach((t, i) => {
    if (/ISIN\s*:\s*IN[A-Z0-9]{10}/i.test(t)) {
      const own = fundName(t);
      name = own.length > 12 ? own : fundName(text[i - 1] || '');
      return;
    }
    if (/registrar\s*:/i.test(t) && !/ISIN/i.test(t)) name = fundName(t);
    const open = t.match(/opening unit balance\s*:?\s*([\d,]+\.\d+)/i);
    if (open) lots = num2(open[1]) ? null : [];
    const deal = t.match(/ (\(?)([\d,]+\.\d{2})\)? \(?([\d,]+\.\d{3,4})\)? [\d,]+\.\d{2,4} [\d,]+\.\d{3}$/);
    if (deal && lots) {
      const units = num2(deal[3]);
      if (!deal[1]) lots.push({ units, paid: num2(deal[2]) });
      else sell(lots, units, /reject|revers/i.test(t));
    }
    const close = t.match(/closing unit balance\s*:?\s*([\d,]+(?:\.\d{1,3})?)/i);
    if (close) {
      const block = text.slice(i, i + 3).join(' ');
      const nav = block.match(/NAV on\s+(\S+)\s*:\s*INR\s*([\d,.]+)/i),
        value = block.match(/(?:market value|valuation) on\s+\S+\s*:\s*INR\s*([\d,.]+)/i),
        cost = block.match(/total cost value\s*:?\s*(?:INR)?\s*([\d,.]+)/i);
      if (name && value && num2(close[1]) > 0)
        funds.push({
          name,
          units: num2(close[1]),
          nav: nav ? num2(nav[2]) : 0,
          value: num2(value[1]),
          cost: cost ? num2(cost[1]) : costOf(lots, num2(close[1])),
          date: nav ? readDate(nav[1]) : '',
        });
      return;
    }
    const row = t.match(
      new RegExp(
        `(IN[A-Z0-9]{10})\\s+(.+?)\\s+([\\d,]+\\.\\d+)\\s+([\\d,]+\\.\\d+)\\s+(\\d{2}-[A-Za-z]{3}-\\d{4})\\s+([\\d,]+\\.\\d+)\\s+([\\d,]+\\.\\d+)`,
      ),
    );
    if (row && num2(row[4]) > 0)
      funds.push({
        name: fundName(row[2]),
        cost: num2(row[3]),
        units: num2(row[4]),
        date: readDate(row[5]),
        nav: num2(row[6]),
        value: num2(row[7]),
      });
  });
  return finishFunds(funds, 'Fund statement');
}

// The monthly statement from the share depositories (CDSL, NSDL): demat accounts and every fund folio.
// Names run over several lines, so each fund is found by its ISIN and its numbers are proved: units x price = value.
function readDepository(lines) {
  if (
    !lines.slice(0, 40).some(l => /consolidated account statement/i.test(l.text)) ||
    !lines.slice(0, 40).some(l => /depository|\b[CN]SDL\b/i.test(l.text))
  )
    return null;
  const start = lines.findIndex(l => /mutual fund units held as on|mutual fund folios \(F\)/i.test(l.text)),
    funds = [];
  const date = readDate((lines[start]?.text.match(new RegExp(DATE)) || [])[0]);
  let fund = null,
    edge = Infinity;
  const keep = () => {
    if (fund?.value) funds.push({ ...fund, name: fundName(fund.name.trim()) || fund.isin });
    fund = null;
  };
  for (const { text, cells } of start < 0 ? [] : lines.slice(start + 1)) {
    if (/^page \d|grand total|central depository/i.test(text)) {
      keep();
      if (/grand total/i.test(text)) break;
      edge = Infinity;
      continue;
    }
    const first = cells[0].s;
    if (/^[A-Z0-9]{2,8} ?- ?[A-Z]/.test(first) && !/^ARN/.test(first)) {
      keep();
      fund = { name: '', isin: '', units: 0, nav: 0, value: 0, cost: 0, date };
      edge = cells[0].x + 12;
    }
    if (!fund) continue;
    if (cells[0].x < edge) fund.name += ' ' + first.split(/\bIN[A-Z0-9]{10}\b/)[0];
    const row = text.match(/\b(IN[A-Z0-9]{10})\b(.*)/);
    if (!row) continue;
    fund.isin = row[1];
    const n = row[2]
      .trim()
      .split(/\s+/)
      .map(x => (/^-?[\d,]*\.?\d+$/.test(x) ? num2(x) : NaN));
    const i = n.findIndex(
      (u, k) =>
        u > 0 && n[k + 1] > 0 && n[k + 3] > 0 && Math.abs(u * n[k + 1] - n[k + 3]) <= Math.max(2, n[k + 3] * 0.002),
    );
    if (i >= 0) Object.assign(fund, { units: n[i], nav: n[i + 1], cost: n[i + 2], value: n[i + 3] });
  }
  keep();
  // Shares sit in demat accounts. shortcut: one row per account from the summary, until a real file with shares shows how they are listed.
  lines.forEach((l, i) => {
    const m = l.text.match(/^(?:CDSL|NSDL) Demat Account\s+\d+\s+([\d,]+\.\d{2})$/i);
    if (m && num2(m[1]) > 0)
      funds.push({
        name: `Shares, ${fundName(lines[i - 1].text)}`,
        units: 0,
        nav: 0,
        value: num2(m[1]),
        cost: 0,
        date,
        source: 'Demat',
      });
  });
  const total = num2(
    lines.map(l => l.text.match(/^(?:grand total|total portfolio value)\s+([\d,]+\.\d{2})$/i)?.[1]).find(Boolean) || 0,
  );
  const got = finishFunds(funds, 'Fund statement');
  if (got && total) got.adds = Math.abs(got.funds.reduce((s, f) => s + f.value, 0) - total) < 2;
  return got || { type: 'unknown' };
}

// Pension (NPS) statement from the record keeper: one row for the whole account, with what was paid in.
function readNps(lines) {
  if (!lines.slice(0, 8).some(l => /NPS transaction statement/i.test(l.text))) return null;
  const text = lines.map(l => l.text),
    tier =
      text
        .slice(0, 8)
        .join(' ')
        .match(/Tier (I{1,2})\b/)?.[1] || 'I';
  const at = text.findIndex(t => /investment summary/i.test(t)),
    row = text
      .slice(at, at + 12)
      .map(t => t.match(/^([\d,]+\.\d{2}) (\d+) ([\d,]+\.\d{2}) ([\d,]+\.\d{2}) (-?[\d,]+\.\d{2})/))
      .find(Boolean);
  if (at < 0 || !row) return { type: 'unknown' };
  const [value, , paid, out] = row.slice(1).map(num2);
  const schemes = text
    .map(t => t.match(/([\d,]+\.\d{2}) ([\d,]+\.\d{4}) ([\d,]+\.\d{4})$/))
    .filter(Boolean)
    .map(m => m.slice(1).map(num2));
  const until = text
    .slice(0, 4)
    .join(' ')
    .match(/to\s+([A-Za-z]{3}) (\d{1,2}), (\d{4})/i);
  const got = finishFunds(
    [
      {
        name: `NPS pension, Tier ${tier}`,
        units: 0,
        nav: 0,
        value,
        cost: Math.max(paid - out, 0),
        date: until ? readDate(`${until[2]}-${until[1]}-${until[3]}`) : '',
      },
    ],
    `NPS Tier ${tier}`,
  );
  got.adds =
    schemes.length > 0 &&
    Math.abs(schemes.reduce((s, x) => s + x[0], 0) - value) < 1 &&
    schemes.every(([v, u, n]) => Math.abs(u * n - v) < 2);
  return got;
}

// SBI's "relationship" statement shows balances (savings, PPF) and may have no payments at all.
function readBalances(lines) {
  const text = lines.map(l => l.text);
  if (!text.some(t => /^transaction accounts$/i.test(t)) || !text.some(t => /sbi\.co\.in/i.test(t))) return null;
  const save = text.map(t => t.match(/X{3,}(\d{4}) OPEN [A-Z]{3} (.*)$/)).find(Boolean);
  const on = readDate(text.map(t => t.match(/^As on (\S+)/i)?.[1]).find(Boolean));
  if (!save || !on) return null;
  const assets = text
    .map(t => t.match(/^(PPF|SSY|SUKANYA\S*) X{3,}(\d{4}) \S+ ([\d,]+\.\d{2})/i))
    .filter(Boolean)
    .map(m => ({ name: `${m[1].toUpperCase()}, SBI`, value: num2(m[3]), auto: `sbi:${m[1].toLowerCase()}:${m[2]}` }));
  return {
    type: 'payments',
    bank: 'SBI',
    kind: 'bank',
    last4: save[1],
    from: on,
    to: on,
    due: 0,
    min: 0,
    list: [],
    skipped: [],
    adds: null,
    jumps: 0,
    balance: num2(save[2].split(' ')[0]),
    assets,
  };
}

// Holdings downloaded from a broker or fund app.
function readHoldings(rows) {
  for (let i = 0; i < Math.min(rows.length, 60); i++) {
    const find = re => rows[i].findIndex(c => re.test(String(c ?? '').trim()));
    const at = {
      name: find(
        /scheme|fund name|instrument|stock name|^symbol|^name|company|^product|wertpapier|bezeichnung|^naam|libell|^nom$/i,
      ),
      units: find(/units|quantity|^qty|^shares$|stück|anzahl|aantal|quantité|cantidad/i),
      value: find(/(current|market|present|cur\.?) ?val|closing value|^value|kurswert|^waarde|valorisation/i),
      cost: find(/invested|cost value|buy value|purchase value|^cost$|cost basis|einstand|kaufwert|aankoopwaarde/i),
      nav: find(/^(current |latest )?nav|ltp|closing price|current price|^(last )?price|^kurs$|^koers|^cours$/i),
      avg: find(/avg|average/i),
    };
    if (at.name < 0 || at.units < 0 || (at.value < 0 && at.nav < 0)) continue;
    // Units have three or more decimals, so "12,345" is only clear from how the rest of the file writes money.
    const comma = rows.flat().some(c => typeof c === 'string' && /^\D{0,4}[\d.\s’']*\d,\d{1,2}\D{0,4}$/.test(c.trim())),
      count = v =>
        typeof v === 'number'
          ? v
          : Number(
              comma
                ? String(v)
                    .replace(/[.\s’']/g, '')
                    .replace(',', '.')
                : String(v).replace(/[,\s’']/g, ''),
            ) || 0;
    const get = (r, k) => (at[k] < 0 ? 0 : k === 'units' ? count(r[at[k]]) : readMoney(r[at[k]])?.n || 0);
    const funds = rows
      .slice(i + 1)
      .filter(
        r => String(r[at.name] ?? '').trim() && get(r, 'units') > 0 && !/^(grand )?total/i.test(String(r[at.name])),
      )
      .map(r => {
        const units = get(r, 'units'),
          nav = get(r, 'nav'),
          value = get(r, 'value') || units * nav;
        return {
          name: fundName(String(r[at.name])),
          units,
          nav: nav || value / units,
          value,
          cost: get(r, 'cost') || units * get(r, 'avg'),
          date: '',
        };
      });
    if (funds.length) return finishFunds(funds, 'Holdings file');
  }
  return null;
}

function finishFunds(funds, source) {
  if (!funds.length) return null;
  const byName = new Map(); // the same fund in two folios is one fund to its owner
  funds.forEach(f => {
    const k = f.name.toLowerCase(),
      was = byName.get(k);
    if (was) {
      was.units += f.units;
      was.value += f.value;
      was.cost += f.cost;
    } else byName.set(k, { ...f });
  });
  const two = v => Math.round(v * 100) / 100,
    list = [...byName.values()]
      .map(f => ({ ...f, value: two(f.value), cost: two(f.cost) }))
      .sort((a, b) => b.value - a.value);
  return {
    type: 'funds',
    source,
    funds: list,
    date: list.find(f => f.date)?.date || '',
    adds: list.every(f => !f.nav || Math.abs(f.units * f.nav - f.value) <= Math.max(2, f.value * 0.005)),
  };
}

// Entry points for the two shapes a file can take.
function readRows(rows, fileName) {
  const funds = readHoldings(rows);
  if (funds) return funds;
  const at = findHeader(rows)?.row ?? 0;
  const head = rows
    .slice(0, at)
    .map(r =>
      r
        .filter(c => c !== '' && c != null)
        .map(c => (c instanceof Date ? readDate(c) : c))
        .join(' '),
    )
    .join('\n');
  const got = readStatement(rows, head, fileName);
  if (got || at) return got;
  const bare = addHeadings(rows);
  if (!bare) return null;
  const read = more => readStatement([Object.assign([...bare.head], more), ...rows], '', fileName);
  const full = bare.last === undefined ? null : read({ [bare.last]: 'Balance' });
  return full?.adds ? full : read({}); // a second number column is the balance only if it adds up
}
// Any other table: the user says once what each column is. map: column number -> one of the headings below.
const HEADINGS = {
  date: 'Date',
  who: 'Name',
  desc: 'Description',
  amount: 'Amount',
  debit: 'Debit',
  credit: 'Credit',
  balance: 'Balance',
};
const readMapped = (rows, map, fileName) =>
  readStatement(
    [Array.from({ length: Math.max(...rows.map(r => r.length)) }, (_, c) => HEADINGS[map[c]] || ''), ...rows],
    '',
    fileName,
  );

// Rows that could be payments: some lines hold a date, an amount and something else.
const isDay = v => Boolean(readDate(v, true) || readDate(v, false)),
  hasText = v => String(v ?? '').trim() !== '';
const looksLikeTable = rows =>
  rows.filter(r => r.filter(hasText).length > 2 && r.some(isDay) && r.some(v => !isDay(v) && readMoney(v)?.n)).length >
  1;
// A first guess for each column, from its heading and from what stands in it.
function guessColumns(rows) {
  const lines = rows.filter(r => r.some(isDay) && r.filter(hasText).length > 2),
    head =
      rows
        .slice(0, rows.indexOf(lines[0]))
        .reverse()
        .find(r => r.filter(hasText).length > 2) || [],
    map = {},
    free = k => !Object.values(map).includes(k);
  head.forEach((cell, c) => {
    const k = { note: 'desc', valueDate: 'date' }[columnOf(cell)] || columnOf(cell);
    if (k in HEADINGS && free(k)) map[c] = k;
  });
  const width = Math.max(...lines.map(r => r.length)),
    most = test =>
      Array.from({ length: width }, (_, c) => c).find(
        c => !map[c] && lines.filter(r => test(r[c])).length > lines.length * 0.6,
      );
  const put = (k, c) => {
      if (c !== undefined && free(k)) map[c] = k;
    },
    isSum = v => !isDay(v) && readMoney(v) && /[.,]\d{1,2}\D*$/.test(String(v));
  put('date', most(isDay));
  if (free('debit') && free('credit')) put('amount', most(isSum));
  if (free('who'))
    put(
      'desc',
      most(v => /\p{L}{3}/u.test(String(v))),
    );
  const last = free('balance') ? most(isSum) : undefined;
  return last !== undefined && readMapped(rows, { ...map, [last]: 'balance' }, '')?.adds
    ? { ...map, [last]: 'balance' }
    : map;
}
// The same bank sends the same headings every time. Only a short number is made of them, because the first line of a file can also hold a name.
const shapeOf = rows => {
  const r = rows.find(x => x.filter(hasText).length > 2) || [],
    words = r.some(isDay) ? `${r.length} columns` : r.map(c => String(c).trim()).join('|');
  let n = 5381;
  for (const sign of words) n = (n * 33 + sign.codePointAt(0)) % 4294967291;
  return `#${n.toString(36)}`;
};

// A CSV is plain text: UTF-8 if the bytes allow it, else the older Windows letters many German and French banks still use. null = not a text table.
function textOf(bytes) {
  const wide = { '255,254': 'utf-16le', '254,255': 'utf-16be' }[bytes.slice(0, 2).join()];
  if (!wide && bytes.slice(0, 4000).includes(0)) return null;
  let text;
  try {
    text = new TextDecoder(wide || 'utf-8', { fatal: true }).decode(bytes);
  } catch {
    text = new TextDecoder('windows-1252').decode(bytes);
  }
  return /^\s*[<{]/.test(text) ? null : text;
}
// The separator that cuts most lines into the same number of parts. A comma can also be a decimal mark, so on a tie it loses.
function separatorOf(text) {
  const lines = text
    .replace(/"[^"]*"/g, '""')
    .split(/\r?\n/)
    .filter(l => l.trim())
    .slice(0, 300);
  const score = sep => {
    const seen = {};
    lines.forEach(l => {
      const n = l.split(sep).length;
      if (n > 2) seen[n] = (seen[n] || 0) + 1;
    });
    return Math.max(0, ...Object.values(seen));
  };
  const [best, sep] = [';', '\t', ',', '|'].map(s => [score(s), s]).sort((a, b) => b[0] - a[0])[0];
  return best ? sep : undefined;
}
function readPdf(pages, fileName) {
  const lines = itemsToLines(pages);
  if (lines.reduce((n, l) => n + l.text.length, 0) < 40) return { type: 'photo' };
  const cas = readNps(lines) || readCas(lines) || readDepository(lines);
  if (cas) return cas;
  // A fund report that could not be read must never be mistaken for bank payments.
  if (lines.slice(0, 60).some(l => /consolidated account (statement|summary)|folio no|unit balance/i.test(l.text)))
    return { type: 'unknown' };
  const top = lines
    .filter(l => l.page === 0)
    .map(l => l.text)
    .join('\n');
  if (
    /(?<![@.])\b(phonepe|google pay|paytm)\b/i.test(top.slice(0, 600)) &&
    /transaction statement|statement of transactions|upi statement/i.test(top.slice(0, 1200))
  )
    return { type: 'upi' };
  const rows = linesToRows(lines),
    first = lines.findIndex(
      l => l.page === 0 && l.cells.length > 2 && l.cells.some(c => ['desc', 'note'].includes(columnOf(c.s))),
    );
  const balances = readBalances(lines),
    payments = readStatement(
      rows,
      first > 0
        ? lines
            .slice(0, first)
            .map(l => l.text)
            .join('\n')
        : top,
      fileName,
      top,
    );
  return payments && balances
    ? { ...payments, bank: 'SBI', last4: balances.last4, assets: balances.assets }
    : payments || balances;
}

if (typeof module !== 'undefined')
  module.exports = {
    MONTHS,
    readDate,
    readMoney,
    hide,
    readRows,
    readMapped,
    looksLikeTable,
    guessColumns,
    shapeOf,
    textOf,
    separatorOf,
    readPdf,
    itemsToLines,
    linesToRows,
    rowsToPayments,
    cents,
  };
