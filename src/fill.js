// "Fill it here": the same sheets as the Excel files, inside the app. Nothing counts until the blue button.
const DRAFT_KEY = 'finance-app-draft';
let fillTab = 'quick';
let fillTwins = true; // leave out lines the bank files already have
const blankLine = key => SHEETS[key].cols.map(() => '');
// Half-filled sheets survive a closed window.
const readDrafts = text => {
  try {
    return Object.fromEntries(
      Object.entries(JSON.parse(text) || {})
        .filter(([k, l]) => SHEETS[k] && Array.isArray(l))
        .map(([k, l]) => [
          k,
          l.slice(0, 1000).map(r => blankLine(k).map((_, i) => String(r?.[i] ?? '').slice(0, 120))),
        ]),
    );
  } catch {
    return {};
  }
};
let drafts = readDrafts(readNote(DRAFT_KEY));
const keepDrafts = () => keepSafe(DRAFT_KEY, JSON.stringify(drafts));
const filled = r => r.some(v => v !== '');
// The lines on screen: a draft if there is one, else what is in the app now. Always with a few empty lines at the end.
// It becomes a draft with the first change, so a sheet nobody touched never goes stale.
function fillLines(key, change) {
  const lines = drafts[key] || linesOf(data, key).map(r => r.map(String));
  while (lines.length < 5 || filled(lines.at(-1)) || filled(lines.at(-2))) lines.push(blankLine(key));
  if (change) drafts[key] = lines;
  return lines;
}
const realToday = () => {
  const a = now().today,
    b = localDay();
  return a > b ? a : b;
};
const readFill = key => readSheet([SHEETS[key].cols.map(c => c[0]), ...fillLines(key)], realToday());

function fillRow(key, r, n) {
  const cells = SHEETS[key].cols
    .map((c, i) => {
      const at = `data-cell="${n}.${i}" aria-label="${c[0]}, line ${n + 1}"`,
        list = listOf(c[4]);
      if (list)
        return `<td><select ${at}><option value=""></option>${[...new Set(Object.values(list))].map(w => `<option ${w === r[i] || (pick(list, r[i]) && list[pick(list, r[i])] === w) ? 'selected' : ''}>${esc(w)}</option>`).join('')}</select></td>`;
      const type =
        {
          day: 'type="date" max="2099-12-31"',
          later: 'type="date" max="2099-12-31"',
          text: 'type="text" maxlength="80"',
        }[c[4]] || 'type="text" inputmode="decimal" class="sumbox"';
      return `<td><input ${at} ${type} value="${esc(r[i])}" ${/^Account/.test(c[0]) ? 'list="myaccounts"' : ''}></td>`;
    })
    .join('');
  return `<tr data-line="${n}"><td class="dim">${n + 1}</td>${cells}<td><button class="round small" data-clear-line="${n}" aria-label="Remove line ${n + 1}">✕</button></td></tr>`;
}

function fillState(key) {
  const got = readFill(key),
    out = got.issues.filter(i => i.out),
    bank = !data.sample && data.tx.some(x => !x.a.startsWith('sheet:'));
  const twins = key === 'payments' && bank ? alreadyIn(data, got.list) : [],
    more = whatChanges(key, got.list, true);
  return {
    got,
    out,
    twins,
    html: `<div class="fillsum"><span class="ico ${out.length ? 'warn' : 'good'}">${icon(out.length ? 'drop' : 'shield')}</span><span class="grow"><b>${got.list.length ? SHEET_SUM[key](got.list) : 'Nothing filled in yet.'}</b>${more ? `<br><span class="dim">${more}</span>` : ''}
    ${got.issues.map(x => `<br><span class="${x.out ? 'no' : 'maybe'}">Line ${x.line - 1}: ${esc(x.why)}.</span>`).join('')}</span></div>${twinBox('fill', twins, fillTwins)}`,
  };
}

function fillSheet(key) {
  const { cols, name, why, ico } = SHEETS[key],
    lines = fillLines(key),
    eg = exampleRows(key)[0],
    bank = !data.sample && data.tx.some(x => !x.a.startsWith('sheet:'));
  const show = (c, v) =>
    typeof v === 'number' && c[4] === 'money'
      ? v.toLocaleString(coin.code === 'INR' ? 'en-IN' : 'en-GB')
      : String(v).replace(/^Example: /, '');
  const found = key === 'loans' ? data.debts.filter(d => d.auto).length : 0;
  return `<div class="grid"><section class="card s12"><div class="head"><h2><span class="ico">${icon(ico)}</span>${name}: ${why[0].toLowerCase()}${why.slice(1)}</h2><span class="tools"><button data-mine="${key}">Go on in Excel</button><button data-act="fill-clear">Clear these lines</button></span></div>
    <p class="plain">Type one thing on each line. Or copy cells in Excel and paste them into the first box. Nothing counts until you press the blue button.</p>
    ${bank && MONTHLY.includes(key) ? `<div class="note">Your bank files already show the ${key === 'income' ? 'income' : 'spending'} on those accounts. Fill in only money that is not in them, such as cash.</div>` : ''}
    ${found ? `<div class="note good"><span class="grow">${many(found, 'loan was', 'loans were')} found in your bank files. Fill in what is left on them in Loans, not here.</span><a class="btn" href="#debt">Open Loans</a></div>` : ''}
    <div class="scroll"><table class="fill"><thead><tr><th></th>${cols.map(c => `<th style="min-width:${Math.max(c[1] * 6.4, 118)}px">${c[0].replace(' (optional)', ' <i>optional</i>')}<span>${c[2]}</span></th>`).join('')}<th></th></tr>
      <tr class="eg"><td></td>${cols.map((c, i) => `<td>${i ? '' : '<b>Example</b> '}${esc(show(c, eg[i]))}</td>`).join('')}<td></td></tr></thead>
      <tbody id="filllines">${lines.map((r, n) => fillRow(key, r, n)).join('')}</tbody></table></div>
    <datalist id="myaccounts">${[...new Set([...data.accounts.map(a => a.bank), 'My bank', 'Cash'])]
      .filter(Boolean)
      .map(b => `<option value="${esc(b)}">`)
      .join('')}</datalist>
    <div id="fillstate" aria-live="polite">${fillState(key).html}</div>
    <div class="rvend"><span class="grow dim">Saved as you type. You can come back later.</span><button class="primary" data-act="fill-use">Use these numbers</button></div></section></div>`;
}

function fillPage() {
  const tabs = [['quick', 'Quick numbers', 'wallet'], ...Object.entries(SHEETS).map(([k, s]) => [k, s.name, s.ico])];
  const count = k => (k === 'quick' ? 0 : (drafts[k] ?? linesOf(data, k)).filter(filled).length);
  return `${banner()}<div class="filltabs" role="group" aria-label="What to fill in">${tabs.map(([k, t, ico]) => `<button data-fill="${k}" aria-pressed="${k === fillTab}">${icon(ico)}${t}${count(k) ? `<b>${count(k)}</b>` : ''}</button>`).join('')}</div>${fillTab === 'quick' ? quickNumbers() : fillSheet(fillTab)}`;
}

function redrawFill() {
  const { got, html } = fillState(fillTab),
    bad = new Set(got.issues.filter(i => i.out).map(i => i.line - 2));
  document.getElementById('fillstate').innerHTML = say(html);
  main.querySelectorAll('#filllines tr').forEach((tr, i) => tr.classList.toggle('bad', bad.has(i)));
}

function useFill() {
  const key = fillTab,
    { got, out } = fillState(key);
  if (out.length) {
    main.querySelector(`[data-line="${out[0].line - 2}"] input, [data-line="${out[0].line - 2}"] select`)?.focus();
    return toast(`Line ${out[0].line - 1} needs a look first.`);
  }
  if (!got.list.length && !linesOf(data, key).length) {
    main.querySelector('[data-cell]')?.focus();
    return toast('Fill in one line first.');
  }
  startReal();
  if (MONTHLY.includes(key) && data.tx.length) data.both = true; // the page said: only money that is not in the bank files
  putIn([got], fillTwins, true);
  delete drafts[key];
  keepDrafts();
  retake();
  render('swap');
  toast(got.list.length ? `Done. ${say(SHEET_SUM[key](got.list))}.` : 'Done. These lines are gone.', true);
}

function pasteLines(text, n, i) {
  const key = fillTab,
    { cols } = SHEETS[key];
  if (text.length > 2e5 || text.split('\n').length > 900)
    return toast('That is a lot of lines. Save them as an Excel or CSV file and drop the file on this window.');
  const lines = fillLines(key, true);
  const rows = text
    .replace(/\r/g, '')
    .replace(/\n+$/, '')
    .split('\n')
    .map(l => l.split('\t'))
    .filter(r => !cols.some((c, k) => k < 2 && pick({ c: c[0] }, r[k - i] ?? '')));
  let missed = 0;
  rows.forEach((r, a) =>
    r.forEach((v, b) => {
      const c = cols[i + b],
        word = v.trim();
      if (!c || !word) return;
      while (lines.length <= n + a) lines.push(blankLine(key));
      const list = listOf(c[4]),
        put = list ? list[pick(list, word)] : ['day', 'later'].includes(c[4]) ? readDate(word) : word.slice(0, 80);
      if (!put) missed++;
      lines[n + a][i + b] = put || '';
    }),
  );
  keepDrafts();
  render();
  toast(
    missed
      ? `${many(rows.length, 'line')} pasted. ${many(missed, 'box', 'boxes')} stayed empty, because I did not know the word or date.`
      : `${many(rows.length, 'line')} pasted.`,
  );
}

// ---- wiring ----
document.addEventListener('input', e => {
  if (!e.target.dataset.cell) return;
  const [n, i] = e.target.dataset.cell.split('.'),
    lines = fillLines(fillTab, true),
    was = lines.length;
  lines[n][i] = e.target.value;
  fillLines(fillTab); // keeps two empty lines at the end
  const body = document.getElementById('filllines');
  for (let k = was; k < lines.length; k++) body.insertAdjacentHTML('beforeend', say(fillRow(fillTab, lines[k], k)));
  keepDrafts();
  redrawFill();
});
document.addEventListener('paste', e => {
  const at = e.target.dataset?.cell;
  if (!at) return;
  const [n, i] = at.split('.').map(Number),
    text = e.clipboardData.getData('text/plain');
  if (!/[\t\n]/.test(text.trim()) && !['day', 'later'].includes(SHEETS[fillTab].cols[i][4])) return; // one plain word: the box can do that itself
  e.preventDefault();
  pasteLines(text, n, i);
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || !e.target.dataset?.cell || e.target.matches('select')) return;
  const [n, i] = e.target.dataset.cell.split('.');
  main.querySelector(`[data-cell="${+n + 1}.${i}"]`)?.focus(); // down, as in Excel
});
document.addEventListener('change', e => {
  const id = e.target.dataset?.twins;
  if (id === 'fill') {
    fillTwins = e.target.checked;
    redrawFill();
  } else if (id !== undefined) jobs[id].twins = e.target.checked;
});
document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  const { fill, mine, clearLine, once, act, go } = b.dataset;
  if (fill) {
    fillTab = fill;
    if (location.hash === '#money') {
      render('swap');
      main.querySelector(`[data-fill="${fill}"]`)?.focus();
    } else location.hash = '#money';
  } else if (mine)
    downloadSheets(mine, 'xlsx', {
      [mine]: fillLines(mine)
        .filter(filled)
        .map(r =>
          r.map((v, i) =>
            ['money', 'count', 'rate'].includes(SHEETS[mine].cols[i][4]) && readMoney(v)
              ? readMoney(v).n * (readMoney(v).side === 'dr' ? -1 : 1)
              : v,
          ),
        ),
    });
  else if (clearLine) {
    fillLines(fillTab, true).splice(clearLine, 1);
    keepDrafts();
    render();
    main.querySelector(`[data-line="${clearLine}"] [data-cell]`)?.focus();
  } else if (once) {
    const [i, v] = once.split('.');
    jobs[i].once = Boolean(v);
    render();
  } else if (act === 'fill-clear') {
    drafts[fillTab] = [];
    keepDrafts();
    render('swap');
  } else if (act === 'fill-use') useFill();
  else if (go)
    main.querySelector(go)?.scrollIntoView({ behavior: calm.matches ? 'instant' : 'smooth', block: 'start' });
});
