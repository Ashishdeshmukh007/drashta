// Pictures and filled templates: shown to the user first, counted only after a yes. Reading is in photo.js and sheets.js.
const PICTURE = /\.(png|jpe?g|webp|heic|heif|bmp|gif|tiff?)$/i;
const progress = (job, text) => {
  job.note = text;
  const el = document.getElementById('reading-' + jobs.indexOf(job));
  if (el) el.textContent = text;
};

async function readImage(job) {
  let picture;
  try {
    picture = await createImageBitmap(job.file);
  } catch {
    return { type: /\.hei[cf]$/i.test(job.name) ? 'heic' : 'photo' };
  }
  progress(job, 'Reading the picture. About 5 to 15 seconds.');
  return fromPictures(
    [await readPicture(picture, picture.width, picture.height)],
    [URL.createObjectURL(job.file)],
    job.name,
  );
}

// A scanned PDF is a stack of photos.
async function readScan(job, doc) {
  const pages = [],
    shots = [],
    count = Math.min(doc.numPages, 30); // shortcut: 30 pages, raise it if someone scans a whole year at once
  for (let n = 1; n <= count; n++) {
    progress(job, `This file is a scan. Reading page ${n} of ${count}.`);
    const page = await doc.getPage(n),
      at = page.getViewport({ scale: 1 }),
      viewport = page.getViewport({ scale: Math.min(2200 / Math.max(at.width, at.height), 4) });
    const canvas = Object.assign(document.createElement('canvas'), {
      width: Math.round(viewport.width),
      height: Math.round(viewport.height),
    });
    await page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport }).promise;
    pages.push(await readPicture(canvas, canvas.width, canvas.height));
    shots.push(URL.createObjectURL(await new Promise(done => canvas.toBlob(done, 'image/jpeg', 0.8))));
  }
  return { ...fromPictures(pages, shots, job.name), cut: doc.numPages > count ? doc.numPages : 0 };
}

function fromPictures(pages, shots, name) {
  const { today } = now(),
    items = pages.map(p => p.items),
    table = readPdf(items, name);
  if (table?.type === 'funds' && table.adds) return table; // its own numbers prove it
  const screens = pages.map(p => readScreen(p.items, today)).filter(Boolean),
    lists = screens.filter(s => s.type === 'payments');
  const rows = lists.flatMap(s => s.list),
    things = screens.filter(s => s.type === 'things').flatMap(s => s.list);
  const signs = pages.reduce((s, p) => s + p.signs, 0);
  if (
    table?.type === 'payments' &&
    (table.list.some(p => p.balance !== null) || table.list.length >= Math.max(rows.length * 0.6, 1))
  ) {
    const shaky = new Set(
      items
        .flat()
        .filter(i => /\d/.test(i.s) && (i.c < 60 || oddCommas(i.s)))
        .map(i => cents(readMoney(i.s)?.n ?? -1)),
    );
    table.list.forEach((p, i, l) => {
      const should =
        i && p.balance !== null && l[i - 1].balance !== null ? cents(p.balance) - cents(l[i - 1].balance) : null;
      p.doubt = should === null ? shaky.has(cents(Math.abs(p.value))) || p.date > today : should !== cents(p.value);
      if (p.doubt && should) p.hint = should / 100;
    });
    return { ...table, type: 'review', rows: reviewRows(table.list), shots, proved: table.adds };
  }
  if (rows.length)
    return { ...lists[0], type: 'review', rows: reviewRows(rows), shots, lost: Math.max(signs - rows.length, 0) };
  if (things.length)
    return {
      type: 'review',
      things: true,
      shots,
      rows: things.map(t => ({
        ...t,
        on: !data.funds.some(f => !data.sample && f.name.toLowerCase() === t.name.toLowerCase()),
        kind: guessAsset(t.name) === 'other' ? 'fund' : guessAsset(t.name),
      })),
    };
  shots.forEach(URL.revokeObjectURL);
  return { type: 'photo' };
}

function reviewRows(list) {
  return list.map(p => {
    const twin =
      !data.sample &&
      data.tx.some(x => cents(x.v) === cents(p.value) && Math.abs(daysBetween(x.d, p.date || '1990-01-01')) <= 1);
    return { ...p, value: Math.abs(p.value), inn: p.value > 0, twin, on: !twin && !p.off };
  });
}

// ---- the check screen ----
const readyRow = (r, things) =>
  things ? r.name.trim() && r.value > 0 : r.date && r.date <= now().today && r.value > 0;
function reviewTotals(job) {
  const { rows, things } = job.got,
    on = rows.filter(r => r.on),
    bad = on.filter(r => !readyRow(r, things)).length,
    sum = l => cash2(l.reduce((s, r) => s + cents(r.value), 0) / 100);
  if (!on.length) return 'Nothing is ticked.';
  const text = things
    ? `${on.length} ticked, worth ${sum(on)}.`
    : `${on.length} ticked. Out ${sum(on.filter(r => !r.inn))}, in ${sum(on.filter(r => r.inn))}.`;
  return (
    text +
    (bad
      ? ` <b class="no">${bad} still need${bad === 1 ? 's' : ''} a ${things ? 'name or an amount' : 'date or an amount'}.</b>`
      : '')
  );
}

function reviewCard(j, i) {
  const g = j.got,
    doubts = g.rows.filter(r => r.doubt).length,
    twins = g.rows.filter(r => r.twin).length;
  const box = (r, n, field, value, type = 'text', label = field) =>
    `<input data-rv="${i}.${n}.${field}" type="${type}" ${type === 'number' ? 'min="0" step="0.01" inputmode="decimal" data-amount' : ''} value="${esc(value)}" aria-label="${label}, line ${n + 1}">`;
  const rows = g.rows
    .map(
      (
        r,
        n,
      ) => `<div class="rv ${g.things ? 'things' : ''} ${r.doubt ? 'doubt' : ''} ${r.on ? '' : 'off'}"><input type="checkbox" data-rv="${i}.${n}.on" ${r.on ? 'checked' : ''} aria-label="Count line ${n + 1}">
    ${
      g.things
        ? `${box(r, n, 'name', r.name, 'text', 'Name')}${box(r, n, 'value', r.value, 'number', 'Worth now')}${box(r, n, 'cost', r.cost || '', 'number', 'You put in')}`
        : `${box(r, n, 'date', r.date, 'date', 'Date')}${box(r, n, 'text', r.text, 'text', 'Name')}${box(r, n, 'value', r.value, 'number', 'Amount')}<select data-rv="${i}.${n}.inn" aria-label="In or out, line ${n + 1}"><option value="">Out</option><option value="1" ${r.inn ? 'selected' : ''}>In</option></select>`
    }
    ${r.twin ? '<span class="chip">Already here</span>' : r.off ? '<span class="chip warn">Did not go through</span>' : r.doubt ? `<span class="chip warn">Please check${r.hint ? `: the balance says ${cash2(Math.abs(r.hint))} ${r.hint > 0 ? 'in' : 'out'}` : ''}</span>` : ''}</div>`,
    )
    .join('');
  const same = data.sample ? [] : data.accounts,
    mine =
      same.find(a => g.last4 && a.last4 === g.last4) ||
      (g.bank && same.find(a => a.bank === g.bank && a.kind === g.kind));
  return `<div class="review"><div class="head"><div><b>${g.proved ? 'Read, and the balance proves every line' : 'Please compare with your picture'}</b><p class="dim">${g.proved ? 'Have a quick look, then add them.' : `Reading a picture can go wrong. ${doubts ? `I am not sure about ${doubts} line${doubts > 1 ? 's' : ''}, marked in yellow.` : 'Nothing looks doubtful, but your eyes are better than mine.'}`}${twins ? ` ${twins} ${twins === 1 ? 'is' : 'are'} here already, so unticked.` : ''}</p></div><span class="dim fname">${esc(j.name)}</span></div>
    ${g.lost ? `<div class="note">I saw about ${g.lost} more amount${g.lost > 1 ? 's' : ''} that I could not read. Please look for missing lines.</div>` : ''}${g.cut ? `<div class="note">This scan has ${g.cut} pages. Only the first 30 were read.</div>` : ''}
    <div class="sideby"><div class="shots" tabindex="0" aria-label="Your picture">${g.shots.map(s => `<img src="${s}" alt="The picture you added">`).join('')}</div><div class="rvs"><div class="rv rvhead ${g.things ? 'things' : ''}"><span></span>${(g.things ? ['Name', 'Worth now', 'You put in'] : ['Date', 'Name', 'Amount', 'In or out']).map(t => `<span>${t}</span>`).join('')}</div>${rows}</div></div>
    <div class="rvend"><span class="grow" id="rvsum-${i}" aria-live="polite">${reviewTotals(j)}</span>
      ${g.things ? '' : `<label>Which account?<select id="rvacc-${i}">${same.map(a => `<option value="${esc(a.id)}" ${a === mine ? 'selected' : ''}>${esc(accountName(a))}</option>`).join('')}<option value="new" ${mine ? '' : 'selected'}>${g.bank ? esc(accountName(g)) : 'A new account'}</option></select></label>`}
      <button data-rvno="${i}">Do not use</button><button class="primary" data-rvyes="${i}">Yes, these are right</button></div></div>`;
}

function editReview(el) {
  const [i, n, key] = el.dataset.rv.split('.'),
    job = jobs[i],
    r = job.got.rows[n];
  r[key] =
    key === 'on'
      ? el.checked
      : key === 'inn'
        ? Boolean(el.value)
        : ['value', 'cost'].includes(key)
          ? amountOf(el.value)
          : el.value;
  el.closest('.rv').classList.toggle('off', !r.on);
  document.getElementById('rvsum-' + i).innerHTML = reviewTotals(job);
}

function finishReview(i, yes) {
  const job = jobs[i],
    g = job.got,
    on = g.rows.filter(r => r.on);
  if (yes && (!on.length || on.some(r => !readyRow(r, g.things)))) {
    const at = g.rows.findIndex(r => r.on && !readyRow(r, g.things));
    return main
      .querySelector(
        at < 0
          ? `[data-rv="${i}.0.on"]`
          : `[data-rv="${i}.${at}.${g.things ? (g.rows[at].name.trim() ? 'value' : 'name') : g.rows[at].value > 0 ? 'date' : 'value'}"]`,
      )
      ?.focus();
  }
  g.shots.forEach(URL.revokeObjectURL);
  if (!yes) {
    jobs.splice(i, 1);
    return render('swap');
  }
  if (g.things) {
    startReal();
    const { today } = now();
    on.forEach(r => {
      const was = data.funds.find(f => f.source === 'Picture' && f.name.toLowerCase() === r.name.trim().toLowerCase()),
        f = {
          name: r.name.trim().slice(0, 80),
          units: 0,
          nav: 0,
          value: r.value,
          cost: r.cost,
          date: today,
          source: 'Picture',
        };
      if (was) Object.assign(was, f);
      else data.funds.push(f);
    });
    Object.assign(job, { state: 'funds', got: { type: 'funds', checked: true, funds: on, date: today } });
    retake();
    return render('swap');
  }
  // Newest-first screens are turned round, so payments of one day keep their order.
  const list = on.map(r => ({
    date: r.date,
    text: r.text.trim() || 'No description',
    value: r.inn ? r.value : -r.value,
    balance: r.balance,
    own: r.own,
    shop: r.shop,
    ref: r.ref,
  }));
  if (list[0].date > list.at(-1).date) list.reverse();
  list.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const proof =
    list.every(p => p.balance !== null) && list.length > 1
      ? list.filter((p, k) => k && cents(list[k - 1].balance) + cents(p.value) !== cents(p.balance)).length
      : null;
  const into = document.getElementById('rvacc-' + i).value;
  job.got = {
    ...g,
    type: 'payments',
    rows: undefined,
    shots: undefined,
    bank: g.bank || 'From pictures',
    list,
    checked: true,
    adds: proof === null ? null : !proof,
    jumps: proof || 0,
    from: list[0].date,
    to: list.at(-1).date,
  };
  offer(job, into === 'new' ? (g.bank ? undefined : 'new') : into);
  render('swap');
}

// ---- the ready-made sheets ----
const FORMATS = { xlsx: 'Excel', ods: 'OpenDocument', csv: 'CSV' };
function saveFile(name, content, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
// lines: what is already filled in the app, to go on in Excel.
async function downloadSheets(key, kind, lines = {}) {
  try {
    await lib('vendor/xlsx.js');
  } catch {
    return alert('The “vendor” folder must stay next to index.html.');
  }
  const keys = key === 'all' ? Object.keys(SHEETS) : [key],
    file = key === 'all' ? 'My money' : `My money - ${say(SHEETS[key].name)}`;
  if (kind === 'xlsx')
    return saveFile(
      `${file}.xlsx`,
      zipFiles(XLSX, excelFiles(keys, lines)),
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
  const made = (rows, widths) => {
    const s = XLSX.utils.aoa_to_sheet(rows);
    s['!cols'] = widths.map(wch => ({ wch }));
    return s;
  };
  // The mark in front tells Excel that the text has special letters in it.
  // Excel in countries with a decimal comma splits a CSV at semicolons.
  if (kind === 'csv')
    return saveFile(
      `${file}.csv`,
      '\ufeff' +
        XLSX.utils.sheet_to_csv(made(sheetRows(key, lines[key]), []), {
          FS: ['EUR', 'CHF', 'SEK', 'PLN'].includes(coin.code) ? ';' : ',',
        }),
      'text/csv',
    );
  const book = XLSX.utils.book_new(),
    choices = choiceRows();
  XLSX.utils.book_append_sheet(
    book,
    made([['How to fill this file'], ...HOWTO().map((t, i) => [`${i + 1}. ${t}`])], [140]),
    'Read me first',
  );
  keys.forEach(k =>
    XLSX.utils.book_append_sheet(book, made(sheetRows(k, lines[k]), sheetWidths(k)), say(SHEETS[k].name).slice(0, 31)),
  );
  XLSX.utils.book_append_sheet(
    book,
    made(
      choices,
      choices[0].map(() => 36),
    ),
    'Choices',
  );
  saveFile(`${file}.${kind}`, XLSX.write(book, { type: 'array', bookType: kind }), 'application/octet-stream');
}

const templateCard =
  () => `<section class="card s12" id="sheets"><div class="head"><h2>Ready-made sheets: one for every kind of money</h2><span class="dim">Works in Excel, Numbers and Google Sheets</span></div>
  <p class="plain">Every sheet has an example line, a “How to fill” column and lists to pick from. Fill it, save it, drop it on this window. You check every total before it counts.</p>
  <div class="tpls"><div class="tpl main"><span class="ico big-ico">${icon('grid')}</span><b>Everything in one file</b><span class="dim">All ${Object.keys(SHEETS).length} sheets. Fill only the ones you want.</span><p><button class="primary" data-tpl="all.xlsx">Excel</button> <button data-tpl="all.ods">OpenDocument</button></p></div>
  ${Object.entries(SHEETS)
    .map(
      ([k, s]) =>
        `<div class="tpl"><b><span class="ico">${icon(s.ico)}</span>${s.name}</b><span class="dim">${s.why}</span><p><button data-tpl="${k}.xlsx" aria-label="${s.name} for Excel">Excel</button><button data-fill="${k}">Fill it here</button></p><p class="more"><button data-tpl="${k}.ods" aria-label="${s.name} as OpenDocument">OpenDocument</button><button data-tpl="${k}.csv" aria-label="${s.name} as CSV">CSV</button></p></div>`,
    )
    .join('')}</div></section>`;

// ---- checking a filled sheet ----
const plusAll = l => cash2(l.reduce((s, v) => s + cents(v || 0), 0) / 100);
const SHEET_SUM = {
  payments: l => {
    const days = l.map(p => p.date).sort();
    return `${many(l.length, 'payment')}, ${niceDate(days[0])} to ${niceDate(days.at(-1))}. Out ${plusAll(l.filter(p => p.value < 0).map(p => -p.value))}, in ${plusAll(l.filter(p => p.value > 0).map(p => p.value))}`;
  },
  income: l => `${many(l.length, 'income')}, ${plusAll(l.map(r => r.amount))} in one month`,
  spending: l => `${many(l.length, 'spend')}, ${plusAll(l.map(r => r.amount))} in one month`,
  loans: l => `${many(l.length, 'loan')}, you pay ${plusAll(l.map(r => r.min))} a month`,
  invest: l => `${many(l.length, 'line')}, worth ${plusAll(l.map(r => r.value))}`,
  things: l => `${many(l.length, 'thing')}, worth ${plusAll(l.map(r => r.value))}`,
  owe: l => `${many(l.length, 'line')}, you owe ${plusAll(l.map(r => r.value))}`,
  policies: l => `${many(l.length, 'policy', 'policies')}, ${plusAll(l.map(r => r.premium))} a year`,
};
const MONTHLY = ['income', 'spending'];
// What this sheet changes in rows that are here already, in one line.
function whatChanges(key, list, all) {
  if (data.sample) return '';
  if (key === 'payments') {
    const n = data.tx.filter(x => x.a.startsWith('sheet:')).length;
    return n && !all ? `Takes the place of ${many(n, 'payment')} from the sheet before.` : '';
  }
  const { gone, stay } = earlier(data, key, list, all),
    known = key === 'loans' ? list.filter(l => knownLoan(data, l)).length : 0,
    names = l =>
      l
        .slice(0, 4)
        .map(r => esc(r.name))
        .join(', ') + (l.length > 4 ? ` and ${l.length - 4} more` : '');
  return [
    gone.length && !all ? `Takes the place of ${many(gone.length, 'line')} from before: ${names(gone)}.` : '',
    stay.length ? `Already here and stays: ${names(stay)}.` : '',
    known
      ? `${many(known, 'loan')} matched with your bank file, so ${known === 1 ? 'it is' : 'they are'} counted once.`
      : '',
  ]
    .filter(Boolean)
    .join(' ');
}
const twinBox = (id, twins, on) =>
  twins.length
    ? `<div class="note"><div class="grow"><label class="toggle"><input type="checkbox" data-twins="${id}" ${on ? 'checked' : ''}>Leave out ${many(twins.length, 'line')} that your bank files already have</label><details><summary>See ${twins.length === 1 ? 'it' : 'them'}</summary>${twins
        .slice(0, 20)
        .map(
          p => `<p>${niceDate(p.date)}, ${esc(p.text)}, ${cash2(Math.abs(p.value))} ${p.value < 0 ? 'out' : 'in'}</p>`,
        )
        .join('')}</details></div></div>`
    : '';
// The same money may come twice: as payments and as a monthly number.
const sameAsks = sheets =>
  sheets.some(s => MONTHLY.includes(s.key) && s.list.length) &&
  (sheets.some(s => s.key === 'payments' && s.list.length) || (!data.sample && data.tx.length > 0));

function checkCard(j, i) {
  const { sheets } = j.got,
    issues = sheets.flatMap(s => s.issues.map(x => issueText(s.key, x))),
    asks = sameAsks(sheets),
    once = j.once ?? !data.both,
    pays = sheets.find(s => s.key === 'payments'),
    twins = pays && !data.sample ? alreadyIn(data, pays.list) : [];
  return `<div class="review"><div class="head"><div><b>Is this what you filled in?</b><p class="dim">Compare the totals with your sheet. Nothing is counted yet.</p></div><span class="dim fname">${esc(j.name)}</span></div>
    <div class="list">${sheets
      .filter(s => s.list.length)
      .map(s => {
        const out = asks && once && MONTHLY.includes(s.key),
          more = out ? 'Left out, because your payments already hold this money.' : whatChanges(s.key, s.list);
        return `<div class="${out ? 'leftout' : ''}"><span class="ico ${out ? '' : 'good'}">${icon(SHEETS[s.key].ico)}</span><span class="grow"><b>${SHEETS[s.key].name}</b><br>${SHEET_SUM[s.key](s.list)}${more ? `<br><span class="dim">${more}</span>` : ''}</span></div>`;
      })
      .join('')}</div>
    ${asks ? `<div class="note"><div class="grow"><b>You have payments, and also income or spending by the month. Is it the same money?</b><p class="choices"><button data-once="${i}.1" aria-pressed="${once}">Same money. Count it once</button><button data-once="${i}." aria-pressed="${!once}">Different money. Count both</button></p></div></div>` : ''}
    ${twinBox(i, twins, j.twins !== false)}
    ${
      issues.length
        ? `<div class="note"><div><b>${many(issues.length, 'line needs', 'lines need')} a look</b>${issues
            .slice(0, 30)
            .map(t => `<br>${esc(t)}`)
            .join('')}${issues.length > 30 ? `<br>and ${issues.length - 30} more` : ''}</div></div>`
        : ''
    }
    <div class="rvend"><span class="grow dim">${issues.length ? 'Best: correct the file and drop it again.' : 'Every line was understood.'}</span><button data-sheetno="${i}">Do not use</button><button class="primary" data-sheetyes="${i}">Yes, use it</button></div></div>`;
}
function finishSheets(i, yes) {
  const job = jobs[i];
  if (!yes) {
    jobs.splice(i, 1);
    return render('swap');
  }
  const asks = sameAsks(job.got.sheets),
    once = job.once ?? !data.both;
  startReal();
  job.state = putIn(
    asks && once ? job.got.sheets.filter(s => !MONTHLY.includes(s.key)) : job.got.sheets,
    job.twins !== false,
  )
    ? 'sheets-ok'
    : 'sheets-none';
  if (asks && !once) data.both = true;
  retake();
  render('swap');
}
// Shared by dropped files and the form in the app. Returns false when nothing was left to add.
function putIn(sheets, skipTwins, all = false) {
  const list = sheets.map(s => {
    const twins = s.key === 'payments' && skipTwins ? alreadyIn(data, s.list) : [];
    return { ...s, list: s.list.filter(p => !twins.includes(p)) };
  });
  useSheets(data, list, all, now().next);
  return all || list.some(s => s.list.length);
}
