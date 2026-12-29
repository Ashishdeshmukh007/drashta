// Search, "How is this worked out?", hide amounts, undo, backup reminder, look ahead, month review, bad days and the family sheet.
const HIDE_KEY = 'finance-app-hide',
  BACKUP_KEY = 'finance-app-backup';
const keepNote = (key, value) => {
  try {
    localStorage.setItem(key, value);
  } catch {}
};
const readNote = key => {
  try {
    return localStorage.getItem(key) || '';
  } catch {
    return '';
  }
};
if (/^\{"[^#]/.test(readNote(COLUMNS_KEY))) keepNote(COLUMNS_KEY, ''); // before 1.0 the words of a file stood in it
const panel = document.getElementById('panel');
let badBill = null; // sudden bill on the Savings page, null = a normal example
let familySums = false; // amounts on the family sheet
let aheadFor = null,
  aheadIs = null;

// Worked out once per set of statements.
function lookAhead() {
  const key = `${JSON.stringify(data.rules)}|${data.tx.length}|${data.saved}`;
  if (aheadFor?.pic !== pic || aheadFor.key !== key) {
    aheadFor = { pic, key };
    aheadIs = forecast(data, pic);
  }
  return aheadIs;
}

// ---- how is this worked out ----
const how = key =>
  `<button class="whybtn" data-how="${key}" title="How is this worked out?" aria-label="How is this worked out?">How?</button>`;
function openPanel(html, wide = '') {
  panel.className = wide;
  panel.innerHTML = `<button class="shut" data-shut aria-label="Close">✕</button>${say(html)}`;
  if (!panel.open) panel.showModal();
  fitAmounts(panel);
}
function openHow(key) {
  const { plan, loans } = now(),
    w = workings(key, { data, pic, plan, loans, free: freeMoney(), ahead: lookAhead() });
  if (!w) return;
  const whole = w.blocks.every(b => b.rows.every(r => Number.isInteger(r[1]))),
    sum = v => `${v < 0 ? '−' : ''}${(whole ? cash : cash2)(Math.abs(v))}`;
  const blocks = w.blocks.map(
    (b, i) =>
      `<div class="work"><h3>${esc(b.title)}</h3>${b.rows.map(([name, v, note]) => `<div><span class="grow">${esc(name)}${note ? ` <span class="dim">${/^\d{4}-/.test(note) ? niceDate(note) : esc(note)}</span>` : ''}</span><b class="${v < 0 ? 'neg' : ''}">${sum(v)}</b></div>`).join('')}<div class="workend"><span class="grow">${b.total[0]}</span><b>${sum(b.total[1])}</b></div></div>`,
  );
  const [a, b, unit] = w.divide || [],
    top = w.blocks[a]?.total[1],
    low = w.blocks[b]?.total[1];
  const divide =
    w.divide && low
      ? `<div class="why">${icon('shield')}<span>${sum(top)} ÷ ${sum(low)} = ${unit === '%' ? Math.round((top / low) * 100) + '%' : Math.max(Math.round((top / low) * 10) / 10, 0).toFixed(1) + ' months'}</span></div>`
      : '';
  openPanel(
    `<h2>${w.title}</h2><p class="dim">${w.guess ? 'This one is a careful guess about the future. It is made like this:' : 'Every number below comes from your files or from what you typed.'}</p>${blocks.join('')}${divide}${w.say ? `<p class="dim">${w.say}</p>` : ''}`,
  );
}

function proofCard() {
  const { plan } = now(),
    list = selfCheck({ data, pic, plan, net: worth() }),
    bad = list.filter(x => !x.ok).length;
  return section(
    12,
    'The app checks its own sums',
    `<div class="proof">${list.map(x => `<div><span class="ico ${x.ok ? 'good' : 'warn'}">${icon(x.ok ? 'shield' : 'drop')}</span><span><b>${x.name}</b><br><span class="dim">${esc(x.text)}</span></span></div>`).join('')}</div>`,
    `<span class="chip ${bad ? 'warn' : 'good'}">${bad ? `${bad} to look at` : list.length > 1 ? `All ${list.length} are right` : 'Right'}</span>`,
  );
}

// ---- search ----
function openSearch() {
  if (!pic)
    return openPanel(
      '<h2>Search your payments</h2><p>Add a bank file first. Then you can ask “How much did I pay this shop?” and get the total at once.</p><a class="btn primary" href="#add" data-shut>Add a file</a>',
    );
  const by = {};
  pic.list
    .filter(x => x.v < 0 && !['transfer', 'cardpay', 'emi', 'invest'].includes(x.kind))
    .forEach(x => {
      by[x.who] = (by[x.who] || 0) + 1;
    });
  const often = Object.entries(by)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 7)
    .map(([who]) => `<button data-find="${esc(who)}">${esc(who)}</button>`)
    .join('');
  openPanel(
    `<label class="findbox">Search every payment<input id="find" type="search" autocomplete="off" placeholder="Shop, person, amount or month like 2026-11"></label><div class="kinds" id="often">${often}</div><div id="found" aria-live="polite"><p class="dim">Type a name, or tap one you pay often.</p></div>`,
    'wide',
  );
  document.getElementById('find').focus();
}
function showFound(text) {
  const box = document.getElementById('found'),
    got = findPayments(pic.list, text),
    ways = [kindNames(-1), kindNames(1)];
  if (!got) {
    box.innerHTML = '<p class="dim">Type a name, or tap one you pay often.</p>';
    return;
  }
  if (!got.hits.length) {
    box.innerHTML = '<p>Nothing found. Banks shorten names, so try only the first few letters.</p>';
    return;
  }
  const n = got.hits.length,
    per = got.out / got.months;
  box.innerHTML = `<div class="sum">${got.out ? `<div><span class="dim">You paid</span><b class="big">${cash2(got.out)}</b></div>` : ''}${got.in ? `<div><span class="dim">You got</span><b class="big yes">${cash2(got.in)}</b></div>` : ''}
    <p>${n} payment${n > 1 ? 's' : ''} from ${niceDate(got.hits.at(-1).d)} to ${niceDate(got.hits[0].d)}${got.out && got.months > 1 ? `, about ${rs(per)} in each of ${got.months} months` : ''}.</p></div>
    <p><button class="primary" ${opens({ text })}>${icon('list')}Open this list: filter, change or delete</button></p>
    <div class="pays">${got.hits
      .slice(0, 80)
      .map(
        x =>
          `<div class="pay found"><span class="dim num">${niceDate(x.d)}</span><span class="grow"><b>${esc(x.who)}</b> <span class="dim">${esc(ways[+(x.v > 0)][x.kind] || 'Not named yet')}</span><br><span class="dim tiny">${esc(x.t)}</span></span><b class="num ${x.v > 0 ? 'yes' : ''}">${x.v > 0 ? '+' : ''}${cash2(Math.abs(x.v))}</b></div>`,
      )
      .join('')}</div>${n > 80 ? `<p class="dim">The newest 80 are shown. All ${n} are in the total.</p>` : ''}`;
}

// ---- hide amounts ----
coin.hidden = readNote(HIDE_KEY) === 'yes';
function hideAmounts(on) {
  coin.hidden = on;
  keepNote(HIDE_KEY, on ? 'yes' : '');
  render();
}
// Things you copy, save or print on purpose carry the real numbers.
function openly(make) {
  const was = coin.hidden;
  coin.hidden = false;
  try {
    return make();
  } finally {
    coin.hidden = was;
  }
}

// ---- small message with Undo ----
let toastTimer = 0;
function toast(text, undoable = false, more = '') {
  const box = document.getElementById('toast');
  clearTimeout(toastTimer);
  box.innerHTML = `<span>${say(text)}</span>${more}${undoable ? '<button data-undo>Undo</button>' : ''}`;
  box.classList.add('on');
  toastTimer = setTimeout(
    () => {
      box.classList.remove('on');
      box.innerHTML = '';
    },
    undoable || more ? 9000 : 3000,
  );
}

// ---- backup reminder ----
const backedUp = () => {
  try {
    return JSON.parse(readNote(BACKUP_KEY)) || {};
  } catch {
    return {};
  }
};
let beforeBackup = '';
function saveBackup() {
  beforeBackup = JSON.stringify(backedUp());
  saveFile(`drashta-backup-${localDay()}.json`, JSON.stringify(data, null, 2), 'application/json');
  keepNote(BACKUP_KEY, JSON.stringify({ done: localDay() }));
}
function backupStopped() {
  // the Mac's Save window was cancelled, so there is no new copy
  keepNote(BACKUP_KEY, beforeBackup);
  render('swap');
}
function backupNote() {
  const { done, later } = backedUp(),
    old = done ? daysBetween(done, localDay()) : null;
  if (
    data.sample ||
    (!data.tx.length && !data.assets.length && !data.debts.length && !data.funds.length) ||
    (old !== null && old < 30) ||
    (later && later > localDay())
  )
    return '';
  return `<div class="note backup"><span class="grow"><b>${old === null ? 'Keep a copy of your work.' : `Your last copy is ${old} days old.`}</b> Everything lives only on ${HERE}. With a copy on a USB stick or in a cloud drive you still have it if this one breaks.</span><button class="primary" data-act="export">Save a copy</button><button data-act="later">Later</button></div>`;
}

// ---- look ahead ----
function aheadCard() {
  const a = lookAhead();
  if (!a) return '';
  const { plan } = now(),
    low = a.low.v,
    floor = a.path.map(p => Math.max(p.v, 0)),
    at = a.path.indexOf(a.low),
    day = d => new Date(d + 'T00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  const tone = low < 0 ? 'no' : low < plan.needs / 4 ? 'maybe' : 'yes',
    text =
      low < 0
        ? `<b class="no">You may run short around ${day(a.path.find(p => p.v < 0).d)}</b>, by about ${rs(-low)}. Move one payment to after your pay day, or keep more in the bank.`
        : at === 0
          ? '<b class="yes">Your balance should not fall below today’s.</b> Money coming in covers what goes out.'
          : `Lowest point: <b class="${tone}">about ${short(low)} around ${day(a.low.d)}</b>${tone === 'maybe' ? '. That is thin, so wait with big purchases.' : '. Enough for every bill on the way.'}`;
  const on = spotAt === null ? null : a.path[spotAt],
    row = (name, v) =>
      `<div><span class="grow">${name}</span><b class="num ${v > 0 ? 'yes' : ''}">${v > 0 ? '+' : v < 0 ? '−' : ''}${rs(Math.abs(v))}</b></div>`;
  const moves = on
    ? `<div class="list dayline"><b class="cap">${spotAt ? day(on.d) : `Today, ${day(on.d)}`}</b>${a.events
        .filter(e => e.d === on.d)
        .map(e => row(esc(e.who), e.v))
        .join(
          '',
        )}${spotAt ? row('Everyday spending, about', -a.perDay) : ''}${row('<b>In the bank then, about</b>', on.v).replace('>+', '>')}</div>`
    : '<p class="dim">Tap a day in the chart to see what moves on it.</p>';
  return section(
    7,
    'Your bank balance, next 5 weeks',
    `<p class="plain">${text}</p>${areaChart('ahead', {
      series: [{ name: 'Expected balance', color: low < 0 ? 'var(--c2)' : 'var(--c1)', values: floor }],
      real: [a.path.map(p => p.v)],
      point: at || undefined,
      marker: 'Lowest',
      height: 220,
      label: i => day(a.path[Math.round(i)].d),
      at: spotAt ?? -1,
      pick: i => {
        spotAt = spotAt === i ? null : i;
        render('swap');
      },
    })}${moves}<p class="dim">A guess from your last months. Without income that comes on no fixed day.</p>`,
    how('ahead'),
  );
}

// ---- month review ----
function reviewMonth(key) {
  const r = monthReview(pic, key);
  if (!r) return '';
  const name = k => CATEGORIES[k]?.name || 'Other',
    more = r.kept - r.wasKept,
    tile = (label, value, note, tone = '') =>
      `<div class="fact"><span class="dim">${label}</span><b class="big ${tone}">${value}</b><span>${note}</span></div>`;
  const step = feels(500),
    row = (x, up) =>
      `<button class="line" ${opens({ month: key, place: x.kind })}><span class="ico ${up ? 'warn' : 'good'}">${icon(up ? 'up' : 'out')}</span><span class="grow"><b>${esc(name(x.kind))}</b><br><span class="dim">${rs(x.now)} now, usually ${rs(x.was)}</span></span><b class="${up ? 'maybe' : 'yes'}">${up ? '+' : '−'}${short(Math.abs(x.diff))}</b></button>`;
  const ups = r.up.filter(x => x.diff >= step),
    downs = r.down.filter(x => -x.diff >= step);
  const same = ups.length || downs.length ? '' : '<p>Nothing big changed. That is a calm month.</p>';
  return section(
    12,
    `${monthLabel(key)} in one minute`,
    `<div class="facts">
      ${tile('You kept', `${r.kept < 0 ? '−' : ''}${rs(Math.abs(r.kept))}`, `${rs(Math.abs(more))} ${more >= 0 ? 'more' : 'less'} than usual`, r.kept < 0 ? 'no' : more >= 0 ? 'yes' : '')}
      ${tile('You spent', rs(r.spend), `usually ${rs(r.wasSpend)}`)}
      ${r.fresh ? tile('Biggest new name', rs(r.fresh.amount), `<button class="namebtn" ${opens({ who: r.fresh.who })}>${esc(r.fresh.who)}</button>`) : tile('New names', 'None', 'You paid only people and shops you know')}</div>
    <div class="moves"><div class="list">${ups.length ? '<b class="cap">Went up</b>' + ups.map(x => row(x, true)).join('') : ''}</div><div class="list">${downs.length ? '<b class="cap">Went down</b>' + downs.map(x => row(x, false)).join('') : ''}</div></div>${same}`,
    `<span class="dim">${r.upto < 31 ? `Up to the ${r.upto}th, compared with the same days of` : 'Compared with'} ${r.months === 1 ? 'the month before' : `the ${r.months} months before`}</span>`,
  );
}

// ---- bad days ----
const billNow = () => badBill ?? feels(100000);
function badResult() {
  const { plan, loans } = now(),
    s = stress({
      incomes: data.incomes,
      must: plan.must,
      emi: plan.emi,
      ready: readyCash(data),
      loans,
      bill: billNow(),
    });
  return `<div class="facts">
    ${s.top.amount ? fact('case', s.gap <= 0 || s.months >= 6 ? 'good' : 'warn', `If “${esc(s.top.name)}” stops`, s.gap <= 0 ? 'You are fine' : lasting(s.months), s.gap <= 0 ? 'Your other income still pays every must-pay cost and EMI.' : `is how long your ready money lasts. You would be short by ${rs(s.gap)} a month, paying only must-pay costs and EMIs.`) : ''}
    ${fact('drop', s.after < 0 || s.afterMonths < 1 ? 'warn' : 'good', `After a sudden bill of ${rs(s.bill)}`, s.after < 0 ? `${rs(-s.after)} short` : rs(s.after), s.after < 0 ? 'You would need to borrow. Build safety money first.' : Number.isFinite(s.afterMonths) ? `is left. That covers ${lasting(s.afterMonths)} of must-pay costs and EMIs.` : 'is left.')}
    ${s.rise.length ? fact('house', 'warn', 'If home loan interest goes up by 1%', `+${rs(s.rise.reduce((a, r) => a + r.more, 0))}`, 'more EMI every month, for the same number of months.') : ''}</div>`;
}
const badCard = () =>
  incomeTotal()
    ? section(
        12,
        'What if something goes wrong?',
        `<label class="billbox">Try a sudden bill (${coin.sign.trim()})<input type="number" min="0" inputmode="decimal" data-amount id="badbill" value="${billNow()}"></label><div id="badresult">${badResult()}</div>`,
        how('cover'),
      )
    : '';

// ---- family sheet ----
function familyPage() {
  const w = worth(),
    { loans } = now(),
    money = v => (familySums ? `<b>${rs(Math.abs(v))}</b>` : ''),
    day = d => (d ? niceDate(d) : ''),
    n = data.notes;
  const own = w.groups
    .filter(g => g.name !== 'You owe')
    .map(
      g =>
        `<h3>${g.name}</h3><table><tbody>${g.list.map(x => `<tr><td class="wrap">${esc(x.name)}${x.note && !/statement|typed/.test(x.note) ? ` <span class="dim">${esc(x.note)}</span>` : ''}</td><td>${money(x.value)}</td></tr>`).join('')}</tbody></table>`,
    )
    .join('');
  // A policy typed in and seen in the bank is one policy.
  const owe = loans.filter(l => l.pays && (l.balance > 0 || l.min)),
    policies = (
      pic ? [...new Map(pic.list.filter(x => x.kind === 'insurance' && x.v < 0).map(x => [x.who, x])).values()] : []
    ).filter(x => !data.policies.some(p => p.premium && Math.abs(p.premium + x.v) <= Math.max(1, p.premium * 0.02))),
    regular = (pic?.repeats || []).filter(
      r =>
        [
          'home',
          'help',
          'kids',
          'family',
          'bills',
          'energy',
          'subscriptions',
          'invest',
          'fitness',
          'learning',
          'giving',
        ].includes(r.kind) && daysBetween(r.last, pic.to) < 45,
    );
  const table = rows =>
    `<table><tbody>${rows.map(([a, b, c]) => `<tr><td class="wrap">${esc(a)}${b ? ` <span class="dim">${b}</span>` : ''}</td><td>${c || ''}</td></tr>`).join('')}</tbody></table>`;
  const area = (key, label, hint) =>
    `<label>${label}<textarea rows="3" maxlength="1000" data-path="notes.${key}" placeholder="${hint}">${esc(n[key])}</textarea></label>`;
  const said = (title, text) => (text ? `<h3>${title}</h3><p class="lines">${esc(text)}</p>` : '');
  return `<div class="noprint">${banner()}<div class="grid" style="margin-bottom:16px"><section class="card s12"><div class="head"><h2>If something happens to you, can your family find everything?</h2><a class="link" href="#worth">Back to net worth</a></div>
    <p class="plain">This page lists what you have and where. Fill three boxes, print it, and keep it with your papers. <b>Never write a password or PIN here.</b></p>
    <div class="fields">${area('papers', 'Where the papers are', 'Policies in the blue file, bedroom cupboard')}${area('people', 'Who to call first', 'Insurance agent, office HR, a trusted friend')}${area('other', 'Anything else they should know', 'Locker at the bank, rent agreement, nominee names')}</div>
    <p class="rvend"><button class="primary" data-act="print">Print or save as PDF</button><label class="toggle"><input type="checkbox" id="familysums" ${familySums ? 'checked' : ''}>Show amounts too</label></p></section></div></div>
    <section class="card paper"><div class="paperhead">${logoRow}</div><h2 class="papertitle">Our money: what we have and where</h2><p class="dim">Made on ${niceDate(now().today)}${data.sample ? ' from the made-up family' : ''}</p>
    ${vault ? '<h3>How to open the app</h3><p class="lines">Drashta is locked. The paper code opens it: tap “Forgot the PIN?” and type the code.</p>' : ''}${said('Where the papers are', n.papers)}${said('Who to call first', n.people)}${said('Good to know', n.other)}<div class="cols2"><div>${own || '<p class="dim">Nothing added yet.</p>'}</div><div>
    ${owe.length ? `<h3>Loans to keep paying</h3>${table(owe.map(l => [l.name || 'Loan', [`${rs(l.min)} a month`, l.left ? `${l.left} left` : ''].filter(Boolean).join(', '), familySums && l.balance ? `<b>${rs(l.balance)}</b>` : '']))}` : ''}
    ${data.policies.length ? `<h3>Insurance: what to claim</h3>${table(data.policies.map(p => [p.name, [COVERS[p.kind] || '', p.who && `for ${esc(p.who)}`, p.renew && `next payment ${day(p.renew)}`].filter(Boolean).join(', '), familySums && p.cover ? `<b>${rs(p.cover)}</b>` : '']))}` : ''}
    ${policies.length ? `<h3>${data.policies.length ? 'Other insurance' : 'Insurance'} paid from our accounts</h3>${table(policies.map(p => [p.who, `last paid ${day(p.d)}`, familySums ? `<b>${rs(-p.v)}</b>` : '']))}` : ''}
    ${regular.length ? `<h3>Paid every month</h3>${table(regular.map(r => [r.who, `around day ${r.day}`, familySums ? `<b>${rs(r.amount)}</b>` : '']))}` : ''}</div></div></section>`;
}

function saveCalendar() {
  const list = upcoming(data, pic, now().today).map(x => ({
    d: x.d,
    yearly: x.yearly,
    text: `${x.yearly ? 'Yearly bill' : 'Pay'}: ${x.who}`,
  }));
  saveFile('payment-reminders.ics', calendar(list, localDay()), 'text/calendar');
  toast('Saved. Open the file to add the reminders. It has names and days, no amounts.');
}

// ---- wiring ----
document.addEventListener('click', e => {
  const b = e.target.closest('button, [data-shut]');
  if (e.target === panel) return panel.close();
  if (!b) return;
  const { how: key, find, undo: back, act } = b.dataset;
  if (b.dataset.shut !== undefined) panel.close();
  else if (key) openHow(key);
  else if (find) {
    document.getElementById('find').value = find;
    showFound(find);
  } else if (back !== undefined) undo();
  else if (act === 'search') openSearch();
  else if (act === 'hide') hideAmounts(!coin.hidden);
  else if (act === 'calendar') saveCalendar();
  else if (act === 'later') {
    keepNote(BACKUP_KEY, JSON.stringify({ ...backedUp(), later: localDay(new Date(Date.now() + 7 * 864e5)) }));
    render();
  } else if (act === 'print')
    openly(() => {
      render();
      print();
    });
});
document.addEventListener('input', e => {
  if (e.target.id === 'find') showFound(e.target.value);
  if (e.target.id === 'badbill') {
    badBill = num(e.target.value);
    document.getElementById('badresult').innerHTML = say(badResult());
  }
});
document.addEventListener('change', e => {
  if (e.target.id === 'familysums') {
    familySums = e.target.checked;
    rerender('#familysums');
  }
});
const TYPING = 'input:not([type=checkbox]):not([type=range]):not([type=file]), textarea';
addEventListener('keydown', e => {
  if (!(e.metaKey || e.ctrlKey) || e.shiftKey || document.body.classList.contains('touring')) return;
  if (e.key === 'k') {
    e.preventDefault();
    openSearch();
  }
  // While typing in a box, the browser's own undo is the right one.
  if (e.key === 'z' && !e.target.matches(TYPING)) {
    e.preventDefault();
    undo();
  }
});
addEventListener('afterprint', () => render());
navigator.storage?.persist?.().catch(() => {});
