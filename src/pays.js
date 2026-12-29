// The Payments page: every payment in one list. Its charts filter the list and each other, and any payment can be deleted and put back.
// The small helpers on top make the charts of every other page tappable too.
const NO_VIEW = { month: '', place: '', who: '', account: '', text: '' };
const PLACES = {
  out: 'Everything that went out',
  in: 'Everything that came in',
  spend: 'All spending',
  must: 'Must-pay spending',
  free: 'Fun and other spending',
  emi: 'Loan EMIs',
  invest: 'Invested',
  own: 'Only moved, not counted',
};
const FEW = 30; // rows before "Show more"
let view = { ...NO_VIEW },
  rowsShown = FEW,
  biggest = false,
  goneOpen = false;
let only = '',
  nextOnly = ''; // the part picked in a chart of this page, and of the page about to open
let spotAt = null; // the point picked on a line chart

const asked = v => esc(new URLSearchParams(v));
const opens = v => `data-view="${asked(v)}"`; // a tap shows these payments
const sets = v => `data-set="${asked(v)}"`; // a tap changes one filter, a second tap takes it off
const picks = part => `data-only="${esc(part)}" aria-pressed="${only !== '' && only === String(part)}"`; // a tap leaves only this part on the page
const onlyChip = name =>
  only
    ? `<button class="chip off" data-only="${esc(only)}" aria-label="Show everything again">Only ${esc(name || only)} ✕</button>`
    : '';

const placeName = p => PLACES[p] || CATEGORIES[p]?.name || IN_KINDS[p] || 'Other';
const placeColour = p =>
  `var(${{ emi: '--c2', invest: '--c4', own: '--other' }[p] || (p === 'in' || p in IN_KINDS ? '--c3' : '--c1')})`;
const FILTER_NAME = {
  month: v => (v.length === 4 ? `All of ${v}` : monthLabel(v)),
  place: placeName,
  who: v => v,
  account: v => accountName(data.accounts.find(a => a.id === v) || { bank: '' }),
  text: v => `“${v}”`,
};

// One line of a bar list. With go it can be tapped.
const barRow = (name, part, color, value, go = '') =>
  `<${go ? `button class="tap" ${go}` : 'div'}><span class="name">${name}</span><span class="meter"><i style="width:${part}%;background:${color}"></i></span><span class="num">${value}</span></${go ? 'button' : 'div'}>`;

// ---- one payment ----
// What a payment can be depends on its way: v is its amount, above zero for money that came in.
function kindNames(v) {
  const spends = Object.fromEntries(Object.entries(CATEGORIES).map(([k, c]) => [k, c.name])),
    moves = { transfer: 'My own account', cardpay: 'Card bill paid' };
  return v > 0
    ? { ...IN_KINDS, refund: 'Money back', emi: 'Loan I took', invest: 'Investment sold', ...moves, ...spends }
    : { ...spends, emi: 'Loan EMI', invest: 'Investment', ...moves };
}
function paymentRows(list) {
  const ways = [kindNames(-1), kindNames(1)];
  return list
    .map(x => {
      const names = ways[+(x.v > 0)];
      return `<div class="pay"><span class="dim num">${niceDate(x.d)}</span><span class="grow"><button class="namebtn" ${opens({ who: x.who })} title="Everything with this name">${esc(x.who)}</button><br><span class="dim tiny oneline" title="${esc(x.t)}">${esc(x.t)}</span></span><b class="num ${x.v > 0 ? 'yes' : ''}">${x.v > 0 ? '+' : ''}${cash2(Math.abs(x.v))}</b>
    <button class="bin" data-off="${x.i}" title="Delete this payment" aria-label="Delete this payment: ${esc(x.who)}, ${niceDate(x.d)}">${icon('bin')}</button>
    <select data-rule="${x.i}" aria-label="What ${esc(x.who)} is for">${options(x.kind in names ? names : { [x.kind]: 'Choose…', ...names }, x.kind)}</select></div>`;
    })
    .join('');
}

// Loan money is cash in the bank and a debt at the same time.
const loanHint = (kind, v) =>
  kind === 'emi' &&
  v > 0 &&
  toast(
    'A loan is not income, so it is not counted. Add it under Loans too, or your net worth looks too high.',
    true,
    '<a class="btn" href="#debt">Loans</a>',
  );

// What a payment was for. Every payment with the same name follows, unless the user says: only this one.
function setKind(i, kind) {
  const x = data.tx[i],
    who = payee(x.t),
    key = ruleKey(who, x.v),
    same = pic.list.filter(y => ruleKey(y.who, y.v) === key && !y.one).length;
  if (x.one) {
    x.k = kind;
    retake();
    return;
  }
  setRule(key, kind);
  if (same > 1)
    toast(
      `All ${same} payments named ${esc(who)} now count as ${esc(kindNames(x.v)[kind])}.`,
      true,
      `<button data-lone="${i}|${esc(kind)}">Only this one</button>`,
    );
  else loanHint(kind, x.v);
}
function onlyThis(i, kind) {
  undo(); // the others go back to what they were
  Object.assign(data.tx[i], { k: kind, one: 1 });
  retake();
  render('swap');
  toast(`Only this payment counts as ${esc(kindNames(data.tx[i].v)[kind])}.`, true);
}

// A deleted payment stays in the data with a mark: the same file cannot bring it back, but you can.
function setOff(list, off) {
  list.forEach(i => {
    if (off) data.tx[i].off = 1;
    else delete data.tx[i].off;
  });
  retake();
  render('swap');
}

// ---- the page ----
function showPayments(v) {
  view = { ...NO_VIEW, ...v };
  rowsShown = FEW;
  if (panel.open) panel.close();
  if (shownPage !== '#payments') {
    location.hash = '#payments';
    return;
  }
  render('swap');
  scrollTo(0, 0);
}
function setView(v) {
  const on = Object.entries(v).every(([k, x]) => view[k] === x);
  Object.keys(v).forEach(k => {
    view[k] = on ? '' : v[k];
  });
  rowsShown = FEW;
  render('swap');
}

function paymentsPage() {
  if (!pic)
    return `${banner()}<div class="grid">${startCard('list', 'Every payment, in one list', 'Add a bank file first. Then you can filter by month, shop or kind, change what a payment was for, or delete it.')}</div>`;
  const pick = (pairs, chosen) =>
      pairs.map(([k, t]) => `<option value="${esc(k)}" ${k === chosen ? 'selected' : ''}>${esc(t)}</option>`).join(''),
    group = (name, pairs) => (pairs.length ? `<optgroup label="${name}">${pick(pairs, view.place)}</optgroup>` : '');
  const keys = Object.keys(pic.months).sort().reverse(),
    years = [...new Set(keys.map(k => k.slice(0, 4)))],
    kinds = new Set(pic.list.map(x => (placeOf(x) === 'in' ? inKind(x) : placeOf(x))));
  if (view.place && !(view.place in PLACES)) kinds.add(view.place);
  const named = test =>
    [...kinds]
      .filter(test)
      .map(k => [k, placeName(k)])
      .sort((a, b) => a[1].localeCompare(b[1]));
  return `${banner()}<div class="grid" style="margin-bottom:16px"><section class="card s12 filters"><div class="fields">
    <label>Search<input type="search" data-v="text" autocomplete="off" placeholder="Shop, person or amount" value="${esc(view.text)}"></label>
    <label>Month<select data-v="month">${pick([['', 'All months'], ...years.flatMap(y => [...(years.length > 1 ? [[y, `All of ${y}`]] : []), ...keys.filter(k => k.startsWith(y)).map(k => [k, monthLabel(k)])])], view.month)}</select></label>
    <label>What for<select data-v="place">${pick([['', 'Everything']], view.place)}${group(
      'Groups',
      Object.keys(PLACES)
        .filter(p => p === view.place || pic.list.some(x => inPlace(x, p)))
        .map(p => [p, PLACES[p]]),
    )}${group(
      'Spending',
      named(k => k in CATEGORIES),
    )}${group(
      'Money in',
      named(k => k in IN_KINDS),
    )}</select></label>
    ${data.accounts.length > 1 ? `<label>Account<select data-v="account">${pick([['', 'All accounts'], ...data.accounts.map(a => [a.id, accountName(a)])], view.account)}</select></label>` : ''}</div></section></div>
    <div id="results">${paymentResults()}</div>`;
}

function paymentResults() {
  const hits = sift(pic.list, view).sort(
      (a, b) => (biggest ? Math.abs(b.v) - Math.abs(a.v) : 0) || (a.d < b.d ? 1 : a.d > b.d ? -1 : b.i - a.i),
    ),
    n = hits.length,
    t = sumUp(hits),
    set = Object.entries(view).filter(([, v]) => v);
  // The bar lists show one side of the money, or a salary would make every shop look like nothing.
  const side = view.place === 'own' ? 'own' : view.place === 'in' || view.place in IN_KINDS ? 'in' : 'out',
    sideOf = l => {
      const mine = l.filter(x => inPlace(x, side));
      return mine.length ? mine : l;
    };
  const chart = (title, field, skip, key, name, colour) => {
    const all = piles(sideOf(sift(pic.list, view, skip)), key),
      top = Math.abs(all[0]?.v || 0) || 1,
      shown = all.filter((b, i) => i < 8 || b.k === view[field]),
      more = all.length - shown.length;
    return `<section class="card"><div class="head"><h2>${title}</h2></div><div class="gantt ${shown.some(b => b.k === view[field]) ? 'picked' : ''}">${shown.map(b => barRow(esc(name(b.k)), (Math.abs(b.v) / top) * 100, colour(b.k), `${b.v > 0 && side === 'out' ? '+' : ''}${short(Math.abs(b.v))}`, `${sets({ [field]: b.k })} aria-pressed="${b.k === view[field]}"`)).join('') || '<p class="dim">Nothing here.</p>'}</div>${more > 0 ? `<p class="dim">and ${more} smaller</p>` : ''}</section>`;
  };
  const bars = monthsOf(sift(pic.list, view, 'month')),
    real = Object.values(bars).some(m => m.in || m.spend || m.emi || m.invest);
  if (real)
    Object.values(bars).forEach(m => {
      m.own = 0;
    }); // not counted, so no bar, unless it is all there is
  // A colour narrows the list only when no kind is picked yet; otherwise the tap is about the month.
  const tap = (k, s) => sets({ month: k, ...(s && ['', 'out'].includes(view.place) ? { place: s } : {}) });
  const chips = set
    .map(
      ([k, v]) =>
        `<button class="chip off" ${sets({ [k]: v })} aria-label="Remove this filter: ${esc(FILTER_NAME[k](v))}">${esc(FILTER_NAME[k](v))} ✕</button>`,
    )
    .join('');
  const total = (label, v, tone = '') =>
      `<div><span class="dim">${label}</span><b class="big ${tone}">${cash2(Math.abs(v))}</b></div>`,
    months = new Set(hits.map(x => x.d.slice(0, 7))).size,
    days = hits.map(x => x.d).sort();
  const totals = !n
    ? ''
    : `<div class="sum">${t.out ? total('Paid', t.out) : ''}${t.in ? total(side === 'out' && view.place ? 'Came back' : 'Got', t.in, 'yes') : ''}${t.in && t.out ? total(t.net < 0 ? 'Paid more than you got' : 'Got more than you paid', t.net, t.net < 0 ? '' : 'yes') : ''}${!t.in && !t.out ? total('Moved', t.own) : ''}
    <p>${n} payment${n > 1 ? 's' : ''}, ${niceDate(days[0])}${days[0] === days.at(-1) ? '' : ` to ${niceDate(days.at(-1))}`}.${months > 1 && (t.in || t.out) && set.length ? ` About ${rs(Math.abs(t.net) / months)} in each of ${months} months.` : ''}${t.own && (t.in || t.out) ? ` ${rs(t.own)} only went between your own accounts and is not counted.` : ''}</p></div>`;
  const sideTab = (p, name) =>
      `<button ${p ? sets({ place: p }) : `data-set="place="`} aria-pressed="${view.place === p}">${name}</button>`,
    order = (o, name) => `<button data-order="${o}" aria-pressed="${biggest === (o === 'big')}">${name}</button>`;
  return `<div class="grid pays-page">
    <section class="card s12 monthcard"><div class="head"><h2>Tap a month, a colour or a bar. Everything below follows.</h2>${chips ? `<span class="chips">${chips}<button class="link" data-view="">Clear all</button></span>` : ''}</div>${monthBars(bars, view.month, tap, Object.keys(pic.months))}</section>
    <div class="s5 side paycharts">${chart('What it was for', 'place', view.place in PLACES ? '' : 'place', x => (placeOf(x) === 'in' ? inKind(x) : placeOf(x)), placeName, placeColour)}${chart(
      'Who',
      'who',
      'who',
      x => x.who,
      v => v,
      () => (side === 'out' ? 'var(--c1)' : placeColour(side)),
    )}</div>
    <section class="card s7 paylist"><div class="head"><div class="seg">${sideTab('', 'All')}${sideTab('out', 'Went out')}${sideTab('in', 'Came in')}</div><div class="seg">${order('new', 'Newest')}${order('big', 'Biggest')}</div></div>
      ${totals || '<p>Nothing fits these filters. <button class="link" data-view="">Show everything</button></p>'}<div class="payrows">${paymentRows(hits.slice(0, rowsShown))}</div>
      ${n > rowsShown || (set.length && n > 1) ? `<div class="rvend">${n > rowsShown ? `<button data-more>Show ${Math.min(n - rowsShown, 50)} more of ${n - rowsShown}</button>` : ''}<span class="grow"></span>${set.length && n > 1 ? `<button class="danger" data-wipe>${icon('bin')}Delete these ${n}</button>` : ''}</div>` : ''}</section>
    ${
      pic.gone.length
        ? `<details class="card s12 gone" ${goneOpen ? 'open' : ''}><summary>Deleted payments: ${pic.gone.length}</summary><p class="dim">They count nowhere, and the same file cannot bring them back. Your bank balance stays as the bank printed it.</p>
      ${[...pic.gone]
        .reverse()
        .map(
          x =>
            `<div class="pay out"><span class="dim num">${niceDate(x.d)}</span><span class="grow"><b>${esc(x.who)}</b><br><span class="dim tiny">${esc(x.t)}</span></span><b class="num">${x.v > 0 ? '+' : ''}${cash2(Math.abs(x.v))}</b><button data-on="${x.i}">Put back</button></div>`,
        )
        .join(
          '',
        )}${pic.gone.length > 1 ? '<div class="rvend"><button data-on="all">Put all back</button></div>' : ''}</details>`
        : ''
    }
  </div>`;
}

// ---- taps ----
const inUrl = text => Object.fromEntries(new URLSearchParams(text));
function showOnly(value) {
  const [page, part] = value.startsWith('#') ? value.split('|') : [shownPage, value];
  if (page !== shownPage) {
    nextOnly = part;
    location.hash = page;
    return;
  }
  only = only === part ? '' : part;
  render('swap');
}
document.addEventListener('click', e => {
  if (e.target.closest('nav a[href="#payments"]')) {
    view = { ...NO_VIEW };
    rowsShown = FEW;
    if (shownPage === '#payments') render('swap');
    return;
  } // the menu always opens the whole list
  const b = e.target.closest(
    '[data-view], [data-set], [data-go], [data-only], [data-off], [data-on], [data-lone], [data-wipe], [data-more], [data-order]',
  );
  if (!b) return;
  const d = b.dataset,
    again =
      d.set !== undefined
        ? ['set', d.set]
        : d.only !== undefined
          ? ['only', d.only]
          : d.order
            ? ['order', d.order]
            : null;
  if (d.view !== undefined) showPayments(inUrl(d.view));
  else if (d.go) location.hash = d.go;
  else if (d.set !== undefined) setView(inUrl(d.set));
  else if (d.only !== undefined) showOnly(d.only);
  else if (d.order) {
    biggest = d.order === 'big';
    render('swap');
  } else if (d.more !== undefined) {
    rowsShown += 50;
    refresh();
  } else if (d.lone) onlyThis(...d.lone.split('|'));
  else if (d.off !== undefined) {
    const x = data.tx[d.off];
    b.closest('.pay').classList.add('leaving');
    setTimeout(() => {
      setOff([d.off], true);
      toast(`Deleted: ${esc(payee(x.t))}, ${cash2(Math.abs(x.v))}. It counts nowhere now.`, true);
    }, 180);
  } else if (d.on !== undefined) {
    const list = d.on === 'all' ? pic.gone.map(x => x.i) : [d.on];
    goneOpen = pic.gone.length > list.length;
    setOff(list, false);
    toast(list.length > 1 ? `${list.length} payments count again.` : 'It counts again.', true);
  } else if (d.wipe !== undefined) {
    const list = sift(pic.list, view).map(x => x.i);
    if (
      !confirm(
        `Delete these ${list.length} payments? They stop counting everywhere. You can put them back at the bottom of this page.`,
      )
    )
      return;
    setOff(list, true);
    toast(`${list.length} payments deleted.`, true);
  }
  // The keyboard stays on the bar that was tapped.
  if (again)
    [...main.querySelectorAll(`[data-${again[0]}]`)]
      .find(x => x.dataset[again[0]] === again[1])
      ?.focus({ preventScroll: true });
});
document.addEventListener(
  'toggle',
  e => {
    if (e.target.classList?.contains('gone')) goneOpen = e.target.open;
  },
  true,
);
document.addEventListener('input', e => {
  if (e.target.dataset.v === 'text') {
    view.text = e.target.value;
    rowsShown = FEW;
    refresh();
  }
});
document.addEventListener('change', e => {
  const k = e.target.dataset.v;
  if (k && k !== 'text') {
    view[k] = e.target.value;
    rowsShown = FEW;
    refresh();
  }
});
