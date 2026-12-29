// "Add data": drop files, read them on this computer, ask a few quick questions. Reading is in read.js.
let jobs = []; // files dropped since the app was opened
let passwords = []; // tried on the next locked file; kept in memory only, never saved
const WAITING = ['reading', 'password', 'columns', 'side', 'which', 'typed', 'twin', 'review', 'sheets']; // files that still need something
let answered = 0;
let busy = false;
let fresh = false; // the made-up family was just replaced by real data

const libs = {};
const lib = file =>
  (libs[file] ??= new Promise((done, fail) => {
    const s = document.createElement('script');
    s.src = file;
    s.onload = done;
    s.onerror = () => {
      delete libs[file];
      fail(new Error('missing'));
    };
    document.head.append(s);
  }));

const accountName = a =>
  `${a.bank || (a.kind === 'card' ? 'Card' : 'Bank account')}${a.kind === 'card' && !/card/i.test(a.bank) ? ' card' : ''}${a.last4 ? ` ending ${a.last4}` : ''}`;

// ---- reading ----
async function openPdf(bytes, password, job) {
  await lib('vendor/pdf.js');
  const doc = await pdfjsLib.getDocument({ data: bytes, password, verbosity: 0 }).promise;
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n),
      top = page.view[3];
    pages.push(
      (await page.getTextContent()).items
        .filter(i => i.str)
        .map(i => ({
          s: i.str,
          x: i.transform[4],
          x1: i.transform[4] + i.width,
          y: top - i.transform[5],
          h: i.height,
        })),
    );
  }
  const got = readPdf(pages, job.name);
  try {
    return got?.type === 'photo' ? await readScan(job, doc) : got;
  } finally {
    doc.destroy?.();
  }
}

// A file with a password is tried without one, with the one just typed, and with those that opened other files. `open` gives nothing back when the password does not fit.
async function unlocked(job, open) {
  for (const p of [undefined, job.password, ...passwords].filter((p, i) => !i || p)) {
    const got = await open(p);
    if (!got) continue;
    // One password often opens the other waiting files, so they get another try.
    if (p && !passwords.includes(p)) {
      passwords.unshift(p);
      jobs.forEach(j => {
        if (j.state === 'password') j.state = 'reading';
      });
    }
    return got;
  }
  return { type: 'password' };
}

async function readJob(job) {
  const { file } = job;
  if (PICTURE.test(file.name) || /^image\//.test(file.type)) return readImage(job);
  if (/\.json$/i.test(file.name)) return { type: 'backup', data: parseData(await file.text()) };
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (String.fromCharCode(...bytes.slice(0, 1024)).includes('%PDF'))
    return unlocked(job, async p => {
      try {
        return (await openPdf(bytes.slice(), p, job)) || { type: 'unknown' };
      } catch (e) {
        if (e?.name !== 'PasswordException') throw e;
      }
    });
  await lib('vendor/xlsx.js');
  let book;
  const text = textOf(bytes);
  try {
    book =
      text !== null
        ? XLSX.read(text, { type: 'string', raw: true, FS: separatorOf(text) })
        : await unlocked(job, async p => {
            const plain = p ? await openExcel(bytes, p) : bytes;
            try {
              return plain && XLSX.read(plain, { cellDates: true, raw: true });
            } catch (e) {
              if (p || !/password|encrypt/i.test(e.message)) throw e;
            }
          });
  } catch (e) {
    return { type: /password|encrypt/i.test(e.message) ? 'locked' : 'unknown' };
  }
  if (book.type === 'password') return book;
  const rowsOf = name => XLSX.utils.sheet_to_json(book.Sheets[name], { header: 1, raw: true, defval: '' }),
    { today } = now(),
    real = localDay();
  const sheets = book.SheetNames.map(name => readSheet(rowsOf(name), real > today ? real : today)).filter(Boolean);
  if (sheets.length) return { type: sheets.some(s => s.list.length || s.issues.length) ? 'sheets' : 'empty', sheets };
  const tables = book.SheetNames.map(rowsOf);
  for (const rows of tables) {
    const got = readRows(rows, file.name);
    if (got) return got;
  }
  const rows = tables.find(looksLikeTable); // a table, but in a layout the app has not met
  if (!rows) return null;
  const map = guessColumns(rows),
    got = withColumns(rows, file.name) || readMapped(rows, map, file.name);
  return got?.adds || (got && knownColumns()[shapeOf(rows)]) ? got : { type: 'columns', rows, map }; // a guess counts only when the running balance proves it
}
// What the user said about the columns of a file like this one, kept for the next file from the same bank.
const COLUMNS_KEY = 'finance-app-columns';
const knownColumns = () => {
  try {
    return Object.fromEntries(Object.entries(JSON.parse(readNote(COLUMNS_KEY))).filter(([k]) => k.startsWith('#')));
  } catch {
    return {};
  }
};
const withColumns = (rows, name) => {
  const map = knownColumns()[shapeOf(rows)];
  return map && readMapped(rows, map, name);
};

function takeFiles(files) {
  if (!files.length) return;
  if (panel.open) panel.close(); // or the page works unseen behind it
  jobs.push(...[...files].map(file => ({ file, name: file.name, state: 'reading' })));
  if (location.hash !== '#add') location.hash = '#add';
  else redrawWork();
  work();
}

// The next file may finish while you are typing a password or an answer. Every box keeps its letters, and the cursor stays where it is.
const boxKey = el =>
  el.id
    ? '#' + el.id
    : el.dataset.rv
      ? `[data-rv="${el.dataset.rv}"]`
      : el.closest('.pass')
        ? `[data-pass="${el.closest('.pass').dataset.pass}"] input`
        : el.closest('[data-own-kind]')
          ? '[data-own-kind] input'
          : '';
function redrawWork() {
  const typed = [...main.querySelectorAll(TYPING)]
    .filter(el => rawOf(el) !== el.defaultValue && boxKey(el))
    .map(el => [boxKey(el), rawOf(el)]);
  const at = main.contains(document.activeElement) && boxKey(document.activeElement),
    caret = at && document.activeElement.selectionStart;
  render('swap');
  for (const [key, value] of typed) {
    const el = main.querySelector(key);
    if (el) el.dataset.amount === undefined ? (el.value = value) : dress(el, value);
  }
  const el = at && main.querySelector(at);
  if (!el) return;
  el.focus({ preventScroll: true });
  try {
    el.setSelectionRange(caret, caret);
  } catch {} // a number box has no cursor position
}

// One file at a time, so ten statements do not freeze the window.
async function work() {
  if (busy) return;
  busy = true;
  for (let job; (job = jobs.find(j => j.state === 'reading'));) {
    let got;
    try {
      got = await readJob(job);
    } catch (e) {
      console.error(e);
      got = { type: e.message === 'missing' ? 'missing' : 'unknown' };
    }
    settleJob(job, got || { type: 'unknown' });
    if (shownPage === '#add') redrawWork();
  }
  busy = false;
  // The answer, or the password box ready to type in, comes into view.
  const card = shownPage === '#add' && main.querySelector('.jobs')?.closest('.card');
  if (!card) return;
  card.scrollIntoView({
    block: card.offsetHeight > innerHeight - 40 ? 'start' : 'nearest',
    behavior: calm.matches ? 'instant' : 'smooth',
  });
  if (!main.contains(document.activeElement)) main.querySelector('.pass input')?.focus({ preventScroll: true });
}

function settleJob(job, got) {
  job.got = got;
  if (got.type === 'password') {
    job.wrong = Boolean(job.password);
    job.state = 'password';
    return;
  }
  job.password = '';
  if (got.type === 'backup') {
    job.state = 'backup-bad';
    if (!got.data || got.data.sample || !confirm('Replace everything here with this backup?')) return;
    data = got.data;
    setCoin(data.currency);
    nameOwn(data.own);
    job.state = 'backup';
    retake();
    return;
  }
  if (got.type === 'columns') job.map ??= got.map;
  if (got.type === 'payments') {
    if (got.unsure) {
      job.state = 'side';
      return;
    } // plain amounts, no sign, no balance: only the user knows
    // Without a bank name or number, only the user knows which account this is.
    const rivals = data.sample
      ? []
      : data.accounts.filter(a => a.kind === got.kind && (!got.bank || a.bank === got.bank));
    if ((!got.last4 || !got.bank) && rivals.length) {
      job.state = 'which';
      job.rivals = rivals;
      return;
    }
    return offer(job);
  }
  if (got.type === 'funds') {
    startReal();
    const rows = got.funds.map(f => ({ ...f, source: f.source || got.source })),
      sources = new Set([got.source, ...rows.map(f => f.source)]);
    // An older statement never overwrites a newer one.
    if (got.date && data.funds.some(f => f.source === got.source && f.date > got.date)) {
      job.state = 'older';
      return;
    }
    data.funds = [...data.funds.filter(f => !sources.has(f.source)), ...rows].slice(0, 100);
    job.state = 'funds';
    retake();
    return;
  }
  job.state = got.type;
}

// Before payments are added: is this money here already, as typed numbers or under another account name? Only the user knows, so ask.
function offer(job, into) {
  job.into = into;
  if (!data.sample && job.got.list.length) {
    job.typed =
      data.tx.length || data.both ? 0 : [...data.incomes, ...data.leaks].filter(r => (r.amount ?? r.spend) > 0).length;
    if (job.typed) {
      job.state = 'typed';
      return;
    }
    job.twin = job.apart ? '' : sameAccount(data, job.got.list, into && into !== 'new' ? into : accountId(job.got))?.id;
    if (job.twin) {
      job.state = 'twin';
      return;
    }
  }
  keep(job, into);
}
function settleDouble(i, same, typed) {
  const job = jobs[i];
  if (typed && same)
    Object.assign(data, { incomes: [], leaks: [] }); // only typed rows are here before the first file
  else if (typed) {
    [...data.incomes, ...data.leaks].forEach(r => {
      r.hand = 1;
    });
    data.both = true;
  } else if (same) {
    Object.assign(job, replaceAccount(data, job.twin, job.got, job.into), { state: 'ok' });
    retake();
  } else job.apart = true;
  jobs.filter(j => j.state === 'typed' || j.state === 'twin').forEach(j => offer(j, j.into)); // the answer may settle other files too
  render('swap');
  toast('Done.', true);
}

// "Out or in?" for a file that does not say. A card is its own kind of account.
function settleSide(i, side) {
  const { got } = jobs[i];
  got.list.forEach(p => {
    p.value = Math.abs(p.value) * (side === 'in' ? 1 : -1);
  });
  settleJob(jobs[i], { ...got, unsure: false, kind: side === 'card' ? 'card' : got.kind });
  render('swap');
}
function settleColumns(i) {
  const job = jobs[i],
    { rows } = job.got,
    has = Object.values(job.map);
  if (
    !has.includes('date') ||
    !(has.includes('who') || has.includes('desc')) ||
    !['amount', 'debit', 'credit'].some(k => has.includes(k))
  )
    return toast('Pick the date, the words and the amount first.');
  const got = readMapped(rows, job.map, job.name);
  if (!got) return toast('No payments came out of that. Look at the columns again.');
  keepNote(
    COLUMNS_KEY,
    JSON.stringify(Object.fromEntries([...Object.entries(knownColumns()), [shapeOf(rows), job.map]].slice(-20))),
  );
  settleJob(job, got);
  jobs
    .filter(j => j.state === 'columns')
    .forEach(j => {
      const same = withColumns(j.got.rows, j.name);
      if (same) settleJob(j, same);
    });
  render('swap');
}

function startReal() {
  if (!data.sample) return;
  data = emptyData();
  fresh = true;
}

function keep(job, into) {
  startReal();
  const { added, repeated } = addStatement(data, job.got, into);
  Object.assign(job, { state: added || !job.got.list.length ? 'ok' : 'same', added, repeated });
  retake();
}

// ---- quick questions ----
const OUT_CHOICES = [
  ['family', 'Family'],
  ['home', 'Rent, home, help'],
  ['groceries', 'Groceries'],
  ['shops', 'Local shop'],
  ['delivery', 'Eating out'],
  ['kids', 'School, kids'],
  ['health', 'Health'],
  ['transport', 'Fuel, vehicle'],
  ['emi', 'Loan EMI'],
  ['invest', 'Investment'],
  ['transfer', 'My own account'],
  ['other', 'Something else'],
];
const IN_CHOICES = [
  ['salary', 'Salary'],
  ['work', 'Business, freelance'],
  ['rentin', 'Rent'],
  ['gift', 'Family or friend'],
  ['refund', 'Money back'],
  ['emi', 'A loan I took'],
  ['invest', 'I sold an investment'],
  ['transfer', 'My own account'],
  ['otherin', 'Something else'],
];

// Everything still worth asking, most money first. Answered and skipped ones drop out by themselves.
function openQuestions() {
  if (data.sample || (!data.tx.length && !data.funds.length)) return [];
  const { pic, loans } = now();
  const list = (pic?.questions || []).map(q => ({ id: q.key, type: 'who', q }));
  loans.forEach((d, i) => {
    if (d.auto && !d.balance) list.push({ id: 'loan:' + d.auto, type: 'loan', d, i });
  });
  if (pic)
    [
      [
        'health',
        'Do you have health insurance that is not from your job?',
        'Cover from an employer stops when the job stops.',
      ],
      [
        'term',
        'Do you have term life insurance?',
        'It pays your family if you are not there. Skip it if nobody depends on your income.',
      ],
    ].forEach(([k, title, why]) => {
      if (!hasCover(k)) list.push({ id: 'check:' + k, type: 'check', k, title, why });
    });
  // At most 12 names in one sitting; the rest can wait for another day.
  let names = Math.max(12 - answered, 0);
  return list.filter(q => !data.waved.includes(q.id.slice(0, 80)) && (q.type !== 'who' || names-- > 0));
}

function questionCard() {
  if (jobs.some(j => WAITING.includes(j.state))) return '';
  const open = openQuestions();
  if (!open.length)
    return data.sample || !data.tx.length
      ? ''
      : `<section class="card s12 finish"><span class="ico big-ico">${icon('shield')}</span><div class="grow"><h2>Your picture is ready</h2><p class="dim">${answered ? 'Thank you. ' : ''}Add more files any time. Nothing gets counted twice.</p></div><a class="btn primary" href="#home">See my picture</a></section>`;
  const it = open[0],
    total = answered + open.length;
  let body;
  if (it.type === 'who') {
    const { q } = it;
    body = `<h3>${q.out ? `What is <b>${esc(q.who)}</b> for?` : `Money came from <b>${esc(q.who)}</b>. What is it?`}</h3>
      <p class="dim">${rs(q.total)} in ${q.count} payment${q.count > 1 ? 's' : ''}. Your bank wrote: “${esc(q.sample)}”</p>
      <div class="choices">${(q.out ? OUT_CHOICES : IN_CHOICES).map(([k, t]) => `<button data-answer="${k}">${t}</button>`).join('')}</div>`;
  } else if (it.type === 'loan') {
    body = `<h3>How much is left on <b>${esc(it.d.name)}</b>?</h3><p class="dim">You pay ${rs(it.d.min)} a month. Fill any one of the first two. Your loan app shows both.</p>
      <div class="fields">${ask('left', 'EMIs left (months)')}${ask('balance', `Or amount still owed (${coin.sign.trim()})`)}${ask('rate', 'Interest % a year', `${guessRate(it.d.name)} is my guess`)}<button class="primary" data-act="loan">Save</button></div>
      <p class="choices"><button data-answer="other">This is not a loan</button></p>`;
  } else
    body = `<h3>${it.title}</h3><p class="dim">${it.why}</p><div class="choices"><button data-answer="yes">Yes</button><button data-answer="skip">Not yet</button></div>`;
  return `<section class="card s12 quiz"><div class="head"><h2>Quick question ${answered + 1} of ${total}</h2><span><button data-answer="skip">Skip</button> <a class="link" href="#home">Skip all, see my picture</a></span></div>
    <div class="meter"><i style="width:${(answered / total) * 100}%;background:var(--accent)"></i></div>${body}</section>`;
}
const ask = (id, label, hint = '') =>
  `<label>${label}<input type="number" min="0" inputmode="decimal"${id === 'balance' ? ' data-amount' : ''} id="q-${id}" placeholder="${hint}"></label>`;

function answer(choice) {
  const it = openQuestions()[0];
  if (!it) return;
  if (choice === 'skip') data.waved.push(it.id.slice(0, 80));
  else if (it.type === 'who') data.rules[it.q.key] = choice;
  else if (it.type === 'check') data.checks[it.k] = true;
  else if (it.type === 'loan' && choice === 'other')
    setRule(it.d.auto.match(/^emi:([^-]{0,24}-)/)?.[1] || ruleKey(it.d.name, -1), 'other');
  answered++;
  retake();
  render('swap');
  if (it.type === 'who' && !it.q.out) loanHint(choice, 1);
  main.querySelector('.quiz button, .quiz input, .finish a')?.focus();
}

function answerLoan() {
  const it = openQuestions()[0],
    get = id => num(document.getElementById('q-' + id).value);
  if (!get('left') && !get('balance')) return document.getElementById('q-left').focus();
  const d = data.debts[it.i];
  if (get('left')) Object.assign(d, { left: get('left'), leftFrom: now().next });
  else d.balance = get('balance');
  if (document.getElementById('q-rate').value !== '') d.rate = get('rate');
  answered++;
  save();
  render('swap');
}

// ---- screen ----
const JOB_TEXT = {
  photo: [
    'I could not find payments in this picture',
    'Take it again in good light, straight from above, close enough to read the amounts. One screen or page per picture. A PDF or Excel from the bank is always better.',
  ],
  heic: [
    'This iPhone picture (HEIC) cannot be opened here',
    'Open it in Preview, choose File, Export, JPEG, and drop that copy.',
  ],
  empty: [
    'This sheet is still empty',
    'Only the example lines are in it. Fill your own lines below them, save, and drop it again.',
  ],
  'sheets-none': [
    'Nothing new in this sheet',
    'Every line is here already from your bank files, so nothing was counted twice.',
  ],
  'sheets-ok': ['Your sheet is in', 'Changed something? Correct the file and drop it again. It replaces this one.'],
  upi: [
    'UPI app history, not needed',
    'Your bank statement already has every one of these payments. Adding both would count them twice.',
  ],
  locked: [
    'This file has a very old kind of lock',
    'Open it in Excel or Numbers with its password, save a copy without the password, then drop the copy here.',
  ],
  unknown: [
    'I could not find a payments table',
    'Use the account statement (PDF, Excel or CSV) from your bank’s website or app. Nothing was changed.',
  ],
  missing: ['The file reader is missing', 'Keep the “vendor” folder next to index.html, then try again.'],
  older: [
    'You already have a newer one',
    'A more recent statement of these funds is in here, so this one was left out.',
  ],
  same: ['Already added', 'Every payment in this file is here already, so nothing was counted twice.'],
  backup: ['Backup restored', 'Everything is back as it was in that file.'],
  'backup-bad': ['Backup not used', 'Nothing was changed.'],
};

function jobCard(j, i) {
  const g = j.got,
    row = (ico, tone, title, text, extra = '') =>
      `<div class="job"><span class="ico ${tone}">${icon(ico)}</span><div class="grow"><b>${title}</b><p class="dim">${text}</p>${extra}</div><span class="dim fname">${esc(j.name)}</span></div>`;
  if (j.state === 'reading')
    return row('tray', 'spin', 'Reading…', `<span id="reading-${i}">${j.note || 'This takes a few seconds.'}</span>`);
  if (j.state === 'review') return reviewCard(j, i);
  if (j.state === 'sheets') return checkCard(j, i);
  if (j.state === 'password')
    return row(
      'shield',
      'warn',
      j.wrong ? 'That password did not open it' : 'This file has a password',
      `The email that brought the file tells you what it is. Often it is ${coin.code === 'INR' ? 'your PAN, your date of birth, or a mix of name and birth date' : 'your date of birth, or a part of your account number'}.`,
      `<form class="pass" data-pass="${i}"><input type="password" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Password for ${esc(j.name)}" placeholder="File password"><button type="button" data-peek aria-label="Show the letters" title="Show the letters">${icon('eye')}</button><button class="primary">Open</button></form><p class="dim">Used only to open the file. Never saved.${jobs.filter(x => x.state === 'password').length > 1 ? ' It is tried on your other locked files too.' : ''}</p>`,
    );
  if (j.state === 'typed')
    return row(
      'bank',
      'warn',
      'Is the money you typed in this file too?',
      `You filled in ${many(j.typed, 'line')} of income and spending before. This file has ${many(g.list.length, 'payment')}. If both show the same money, it would count twice.`,
      `<p class="choices"><button class="primary" data-typed="${i}.1">Same money. Use the bank file</button><button data-typed="${i}.">Different money. Keep both</button></p>`,
    );
  if (j.state === 'twin')
    return row(
      'bank',
      'warn',
      'Is this an account you already added?',
      `“${esc(accountName(data.accounts.find(a => a.id === j.twin) || g))}” has mostly the same payments as this file, on the same days.`,
      `<p class="choices"><button class="primary" data-twin="${i}.1">Same account. Count it once</button><button data-twin="${i}.">Two accounts. Keep both</button></p>`,
    );
  if (j.state === 'side')
    return row(
      'bank',
      'warn',
      'Did this money go out or come in?',
      `${many(g.list.length, 'payment')}, ${niceDate(g.from)} to ${niceDate(g.to)}. The file shows plain amounts only, like ${cash2(Math.abs(g.list[0].value))} for “${esc(g.list[0].text)}”.`,
      `<p class="choices"><button class="primary" data-side="${i}.card">Spending on a credit card</button><button data-side="${i}.out">It went out of my account</button><button data-side="${i}.in">It came in</button></p>`,
    );
  if (j.state === 'columns') return columnsCard(j, i, row);
  if (j.state === 'currency') {
    const theirs = CURRENCIES[g.code];
    return row(
      'coins',
      'warn',
      `This file is in ${theirs ? theirs.name.toLowerCase().replace(/^us /, 'US ').replace(/^uae /, 'UAE ') : g.code}`,
      `The app is set to ${coin.name}. Adding the two would give a wrong total, so nothing was added.${theirs && !data.sample && data.tx.length ? ' You can add its balance under Investments as “Foreign money”.' : ''}`,
      theirs && (data.sample || !data.tx.length)
        ? `<p class="choices"><button class="primary" data-switch="${i}">Use ${theirs.sign.trim()} in the app and read it</button></p>`
        : '',
    );
  }
  if (j.state === 'which')
    return row(
      'bank',
      'warn',
      'Which account is this?',
      `${g.list.length} payments, ${niceDate(g.from)} to ${niceDate(g.to)}. The file does not say.`,
      `<p class="choices">${j.rivals.map(a => `<button data-which="${i}|${esc(a.id)}">${esc(accountName(a))}</button>`).join('')}<button data-which="${i}|new">A new account</button></p>`,
    );
  if (j.state === 'funds')
    return row(
      'up',
      'good',
      `${g.funds.length === 1 ? esc(g.funds[0].name) : `${g.funds.length} funds`} worth ${rs(g.funds.reduce((s, f) => s + f.value, 0))}`,
      `${g.date ? `As on ${niceDate(g.date)}. ` : ''}${g.checked ? '✓ Checked by you.' : g.adds ? '✓ The numbers in the file agree with each other.' : 'The numbers in the file do not agree. Check the list in Investments.'}`,
      g.date && daysBetween(g.date, now().today) > 100
        ? `<p><span class="chip warn">This file is ${Math.round(daysBetween(g.date, now().today) / 30.4)} months old. Get a fresh one for today’s value.</span></p>`
        : '',
    );
  const extra = (g?.assets || [])
    .map(a => `<p><span class="chip good">+ ${esc(a.name)} ${rs(a.value)}</span></p>`)
    .join('');
  if (j.state === 'ok' && !g.list.length)
    return row(
      'bank',
      'good',
      esc(accountName(g)),
      `Balance ${rs(g.balance)} on ${niceDate(g.to)}. This file has no payments in it. To see your spending, download the “account statement” for 6 months.`,
      extra,
    );
  if (j.state === 'ok') {
    const proof = g.adds
      ? '<span class="chip good">✓ Adds up to the last rupee</span>'
      : g.checked && g.adds === null
        ? '<span class="chip good">✓ Checked by you</span>'
        : g.adds === null
          ? '<span class="chip">No running balance in this file to check against</span>'
          : `<span class="chip warn">The balance does not add up in ${g.jumps} place${g.jumps > 1 ? 's' : ''}. A line may be missing.</span>`;
    return row(
      g.kind === 'card' ? 'card' : 'bank',
      'good',
      esc(accountName(g)),
      `${j.added} payments, ${niceDate(g.from)} to ${niceDate(g.to)}${j.repeated ? `. ${j.repeated} were here already` : ''}`,
      `<p>${proof}${g.skipped.length ? ` <span class="chip warn">${many(g.skipped.length, 'line')} left out</span>` : ''}</p>${
        g.skipped.length
          ? `<details><summary>See them</summary>${g.skipped
              .slice(0, 20)
              .map(t => `<p class="dim">${esc(t)}</p>`)
              .join('')}</details>`
          : ''
      }${extra}`,
    );
  }
  const [title, text] = JOB_TEXT[j.state] || JOB_TEXT.unknown;
  return row(
    ['same', 'backup', 'sheets-ok'].includes(j.state) ? 'shield' : 'drop',
    j.state === 'sheets-ok' ? 'good' : j.state === 'same' || j.state === 'backup' || j.state === 'upi' ? '' : 'warn',
    title,
    text,
  );
}

// Any bank in the world: the user points at the columns once.
const COLUMN_JOBS = {
  '': 'Leave out',
  date: 'Date',
  who: 'Shop or person',
  desc: 'What for',
  amount: 'Amount',
  debit: 'Money out',
  credit: 'Money in',
  balance: 'Balance after',
};
function columnsCard(j, i, row) {
  const seen = j.got.rows.filter(r => r.filter(hasText).length > 2).slice(0, 5),
    width = Math.min(Math.max(...seen.map(r => r.length)), 20);
  const cell = v => esc(v instanceof Date ? niceDate(readDate(v)) : hide(v).slice(0, 40));
  return row(
    'grid',
    'warn',
    'I do not know this bank yet. Show me once',
    'Say what each column is. I filled in my guess. I will remember it for the next file.',
    `<div class="scroll"><table class="colpick"><thead><tr>${Array.from(
      { length: width },
      (_, c) =>
        `<th><select data-col="${i}.${c}" aria-label="What column ${c + 1} is">${Object.entries(COLUMN_JOBS)
          .map(([k, t]) => `<option value="${k}" ${k === (j.map[c] || '') ? 'selected' : ''}>${t}</option>`)
          .join('')}</select></th>`,
    ).join('')}</tr></thead>
      <tbody>${seen.map(r => `<tr>${Array.from({ length: width }, (_, c) => `<td>${cell(r[c])}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="choices"><button class="primary" data-cols="${i}">Read this file</button></p>`,
  );
}
document.addEventListener('change', e => {
  if (!e.target.dataset?.col) return;
  const [i, c] = e.target.dataset.col.split('.'),
    { map } = jobs[i],
    k = e.target.value;
  Object.keys(map).forEach(x => {
    if (map[x] === k) delete map[x];
  }); // each job belongs to one column
  if (k) map[c] = k;
  else delete map[c];
  render();
});
document.addEventListener('click', e => {
  const { side, cols, switch: other } = e.target.closest?.('button')?.dataset || {};
  if (side) settleSide(...side.split('.'));
  else if (cols) settleColumns(cols);
  else if (other) {
    useCurrency(jobs[other].got.code);
    jobs[other].state = 'reading';
    work();
  }
});

const help = () => [
  [
    'bank',
    'Bank account',
    'Every account you use',
    [
      'Open your bank’s website (easier than the app).',
      'Find “Statement” or “Transaction history”.',
      'Pick the last 6 to 12 months.',
      'Download as Excel or PDF, then drop it here.',
    ],
  ],
  [
    'card',
    'Credit card',
    'So the spends inside the bill show up',
    [
      'Search your email for “credit card statement”.',
      'Save the last 6 PDF files.',
      'Drop them all together.',
      'Type the password once. It is tried on the rest too.',
    ],
  ],
  [
    'camera',
    'Pictures',
    'Screenshots and photos work too',
    [
      'Screenshot the list in your bank or UPI app, or photograph the passbook page.',
      'Good light, straight from above, whole page in view.',
      'Drop all pictures here. Add only what is not in a bank file already.',
      'Compare the lines with your picture, then say yes.',
    ],
  ],
  coin.code === 'INR'
    ? [
        'up',
        'Mutual funds',
        'One free file covers every fund house',
        [
          'Already have the CDSL or NSDL “CAS” email? Drop that file.',
          'Or go to camsonline.com, then “Consolidated Account Statement”.',
          'Choose “Detailed” and your email. You make up the password yourself. It comes by email in a few minutes.',
          'NPS: drop the transaction statement too.',
          'These are reports only. Nobody can move money with them.',
        ],
      ]
    : [
        'up',
        'Funds and shares',
        'One file from your broker or fund house',
        [
          'Log in on the website, not the app.',
          'Open “Portfolio”, “Positions” or “Holdings”.',
          'Download it as Excel or CSV and drop it here.',
          'No download? A screenshot works too.',
          'These are lists only. Nobody can move money with them.',
        ],
      ],
];

// The four ways in, always on top.
const chooser = (text, extra) => `<label class="btn primary pick">${text}<input type="file" multiple ${extra}></label>`;
const ways = () => [
  [
    'tray',
    'Bank files',
    'The easiest. PDF, Excel or CSV from your bank, card or fund house. Many at once is fine.',
    chooser('Choose files', 'id="files"'),
  ],
  [
    'camera',
    'Pictures',
    'Screenshot of a bank app, photo of a passbook or paper. You check every line first.',
    chooser('Choose pictures', 'accept="image/*"'),
  ],
  [
    'grid',
    'Ready-made sheet',
    `One Excel file, a sheet for every kind of money, with examples. Fill it and drop it back.`,
    '<button class="primary" data-tpl="all.xlsx">Get the Excel file</button><button data-go="#sheets">See all sheets</button>',
  ],
  [
    'pen',
    'Fill it here',
    'Type it in the app, or copy cells from Excel and paste them. Nothing to download.',
    `<button class="primary" data-fill="${data.tx.length && !data.sample ? 'invest' : 'income'}">Start filling</button>`,
  ],
];

const counts = id => {
  const l = data.tx.filter(x => x.a === id),
    off = l.filter(x => x.off).length;
  return `${l.length - off} payments${off ? `, ${off} deleted` : ''}`;
};
function accountsCard() {
  if (data.sample || (!data.accounts.length && !data.funds.length)) return '';
  const { today } = now(),
    dates = data.accounts.map(a => a.from).sort(),
    from = Date.parse(dates[0]),
    span = Math.max(Date.parse(today) - from, 1);
  const rows = data.accounts
    .map((a, i) => {
      const gaps = holes(a),
        old = daysBetween(a.to, today);
      return `<div><span class="ico">${icon(a.kind === 'card' ? 'card' : 'bank')}</span><span class="grow"><b>${esc(accountName(a))}</b> <button class="link" ${opens({ account: a.id })}>${counts(a.id)}</button>
      <div class="cover">${a.periods.map(([f, t]) => `<i style="left:${((Date.parse(f) - from) / span) * 100}%;width:${Math.max(((Date.parse(t) - Date.parse(f)) / span) * 100, 1)}%"></i>`).join('')}</div>
      <span class="dim">${niceDate(a.from)} to ${niceDate(a.to)}</span>${gaps.map(([f, t]) => ` <span class="chip warn">Missing ${niceDate(f)} to ${niceDate(t)}</span>`).join('')}${old > 35 ? ` <span class="chip warn">${old} days old</span>` : ''}</span>
      <button data-drop-account="${i}">Remove</button></div>`;
    })
    .join('');
  const funds = [...new Set(data.funds.map(f => f.source))]
    .map(source => {
      const list = data.funds.filter(f => f.source === source),
        date = list[0].date,
        old = date ? daysBetween(date, today) : 0;
      return `<div><span class="ico">${icon('up')}</span><span class="grow"><b>${esc(list.length === 1 ? list[0].name : `${list.length} mutual funds`)}</b> <span class="dim">${rs(list.reduce((s, f) => s + f.value, 0))}</span><br><span class="dim">${date ? `As on ${niceDate(date)}` : 'From your file'}</span>${old > 45 ? ` <span class="chip warn">${old} days old</span>` : ''}</span><button data-drop-funds="${esc(source)}">Remove</button></div>`;
    })
    .join('');
  return section(12, 'What is in here now', `<div class="list">${rows}${funds}</div>`);
}

function addPage() {
  // Files that went well fold into one line; anything that needs a look stays open.
  const cards = jobs.map((j, i) => ({ j, html: jobCard(j, i) })).reverse(),
    good = cards.filter(
      ({ j }) =>
        j.state === 'same' ||
        (j.state === 'funds' &&
          (j.got.adds || j.got.checked) &&
          !(j.got.date && daysBetween(j.got.date, now().today) > 100)) ||
        (j.state === 'ok' && j.got.list.length && j.got.adds !== false && !j.got.skipped.length),
    );
  const look = cards.filter(c => !good.includes(c)),
    paid = good.filter(({ j }) => j.state === 'ok'),
    sure = new Set(paid.filter(({ j }) => j.got.adds).map(({ j }) => accountName(j.got))).size;
  const total = paid.reduce((s, { j }) => s + j.added, 0),
    funds = good.filter(({ j }) => j.state === 'funds').at(-1);
  const summary =
    [total && `${total.toLocaleString('en-IN')} payments`, funds && `${funds.j.got.funds.length} funds`]
      .filter(Boolean)
      .join(' and ') || 'All of it was here already, so nothing was counted twice';
  const files =
    look.map(c => c.html).join('') +
    (good.length > 1
      ? `<div class="job"><span class="ico good">${icon('shield')}</span><div class="grow"><b>${good.length} files read. ${summary}.</b>${sure ? `<p><span class="chip good">✓ ${sure === 1 ? 'The bank account adds' : `${sure} bank accounts add`} up to the last rupee</span></p>` : ''}<details><summary>See each file</summary>${good.map(c => c.html).join('')}</details></div></div>`
      : good.map(c => c.html).join(''));
  return `${warning ? `<div class="note">${warning}</div>` : ''}<div class="grid">
    <section class="card s12 dropzone start"><div class="head"><div><div class="big">Bring in your money, any way you like</div><p>Drop files anywhere on this window, or pick a way below. You can mix them.</p></div></div>
      <div class="ways">${ways()
        .map(
          ([ico, title, text, act]) =>
            `<div class="way"><span class="ico big-ico">${icon(ico)}</span><b>${title}</b><span class="dim">${text}</span><p>${act}</p></div>`,
        )
        .join('')}</div>
      <p class="safe">${icon('shield')}Read on ${HERE} only. The app is not able to send anything anywhere. You can switch off Wi-Fi and it still works.</p></section>
    ${fresh ? '<div class="note good s12">The made-up family is gone. From here on this is your own money.</div>' : ''}
    ${files ? section(12, 'Your files', `<div class="jobs">${files}</div>`) : ''}
    ${questionCard()}${accountsCard()}
    ${templateCard()}
    ${help()
      .map(
        ([ico, title, why, steps]) =>
          `<section class="card s3 help"><div class="head"><h2><span class="ico">${icon(ico)}</span>${title}</h2></div><p class="dim">${why}</p><ol>${steps.map(s => `<li>${s}</li>`).join('')}</ol></section>`,
      )
      .join('')}
    <section class="card s12" id="settings"><div class="head"><h2>Settings and backup</h2></div><div class="settings">${currencyPicker()}<button data-tour>Show me around again</button><button data-hello>Show the welcome again</button><label class="toggle"><input type="checkbox" data-sound ${soundOn() ? 'checked' : ''}>Welcome sound</label></div>
      <div class="settings"><button data-act="export">Save backup file</button><label class="btn pick">Restore a backup<input type="file" accept=".json"></label><button data-act="empty">Clear everything</button></div>${lockSettings()}
      <p class="dim">Everything is saved only on ${HERE}. ${inMac() ? 'It also keeps a copy of each of the last 14 days you used it: menu File, “Go Back to an Earlier Day”. ' : ''}A backup file holds your payments, so keep it private.</p></section>
  </div>`;
}

// ---- drop anywhere in the window ----
let hovering = 0;
addEventListener('dragenter', e => {
  e.preventDefault();
  hovering++;
  document.body.classList.add('dropping');
});
addEventListener('dragleave', () => {
  if (--hovering <= 0) {
    hovering = 0;
    document.body.classList.remove('dropping');
  }
});
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => {
  e.preventDefault();
  hovering = 0;
  document.body.classList.remove('dropping');
  takeFiles(e.dataTransfer.files);
});
