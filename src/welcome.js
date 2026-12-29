// First visit: pick a currency, then a walk through the real screens. Both can be opened again any time.
const SEEN = 'finance-app-seen';
const seen = () => {
  try {
    return localStorage.getItem(SEEN);
  } catch {
    return 'yes';
  }
};
const markSeen = () => {
  try {
    localStorage.setItem(SEEN, 'yes');
  } catch {}
};

// Changes the sign and the way numbers are written. Real amounts are never converted: they already are in the user's own money.
function useCurrency(code) {
  if (data.sample) {
    setCoin(code);
    data = sampleIn(coin.code);
  } else {
    setCoin(code);
    data.currency = coin.code;
  }
  retake();
  render('swap');
}
const currencyPicker = () =>
  `<label>Currency<select data-currency>${Object.entries(CURRENCIES)
    .map(([k, c]) => `<option value="${k}" ${k === coin.code ? 'selected' : ''}>${c.sign.trim()} ${c.name}</option>`)
    .join('')}</select></label>`;

const box = document.getElementById('welcome');
const WELCOME = {
  money:
    () => `<h3 id="hello">Which money do you use?</h3><p class="dim">Every screen will show it. You can change it later.</p>
    <div class="coins" role="radiogroup" aria-labelledby="hello">${Object.entries(CURRENCIES)
      .map(
        ([k, c]) =>
          `<label class="coinpick"><input type="radio" name="coin" value="${k}" ${k === coin.code ? 'checked' : ''}><b>${c.sign.trim()}</b><span>${c.name}</span></label>`,
      )
      .join('')}</div>
    <div class="rvend"><span class="grow"></span><button class="primary" data-w="next">Continue</button></div>`,
  lock: () => `<div class="lockask"><div class="bigfinger">${hasFinger() ? fingerArt() : icon('lock')}</div><div><h3 id="hello">For your eyes only</h3><p>Choose a PIN of six numbers${hasFinger() ? ', then open Drashta with your fingerprint' : ''}. Everything you add is scrambled with it, so nobody else who uses ${HERE} can read it.</p></div></div>
    <div class="rvend"><button data-w="next">Not now</button><span class="grow"></span><button class="primary" data-w="pin">Set a PIN</button></div>`,
  ready: () => `<h3 id="hello">You are ready</h3>
    <ol class="steps3"><li><span class="ico">${icon('tray')}</span><b>Give it your numbers</b><span class="dim">Bank file, photo, Excel sheet, or type them</span></li><li><span class="ico">${icon('shield')}</span><b>It stays here</b><span class="dim">Read on ${HERE}, never sent anywhere</span></li><li><span class="ico">${icon('up')}</span><b>See what to do</b><span class="dim">Safe to spend, loans, net worth</span></li></ol>
    <div class="rvend"><button data-w="skip">Skip, let me explore</button><span class="grow"></span><button class="primary" data-w="tour">Show me around, 1 minute</button></div>`,
};
function welcomeStep(at) {
  const body = box.querySelector('.wbody'),
    all = ['money', ...(canLock() ? ['lock'] : []), 'ready'];
  body.dataset.at = at;
  body.innerHTML = `<div class="arrive">${WELCOME[at]()}</div>`;
  box.querySelector('.dots').innerHTML = all.map(k => `<i class="${k === at ? 'on' : ''}"></i>`).join('');
  (body.querySelector('input:checked') || body.querySelector('.primary')).focus({ preventScroll: true });
}
let hush = () => {}; // fades the welcome sound out
// The first time the eye wakes up, blinks and opens, and the name appears. Any tap or key goes straight on.
function openWelcome(at = 'money') {
  box.innerHTML = `<div class="aurora" aria-hidden="true"><i></i><i></i><i></i></div><div class="scene"><div class="hello"><div class="halo">${eye(0)}</div><h2 aria-label="Drashta">${[...'Drashta'].map((c, i) => `<i style="--i:${i}" aria-hidden="true">${c}</i>`).join('')}</h2>
    <p class="tag"><span>See it all.</span> <span>Stay free.</span></p><p class="deva"><i lang="sa">द्रष्टा</i> is Sanskrit for the one who sees.</p></div><div class="wbody card"></div><div class="dots" aria-hidden="true"></div></div>`;
  if (!box.open) box.showModal();
  welcomeStep(at);
  const scene = box.querySelector('.scene'),
    svg = box.querySelector('.eye');
  if (at !== 'money' || calm.matches) return openEye(svg, 1, 700);
  const hero = scene.firstElementChild.getBoundingClientRect();
  scene.style.setProperty('--lift', `${Math.max(innerHeight / 2 - hero.top - hero.height / 2, 0)}px`);
  scene.classList.add('intro');
  hush = chime(true);
  const go = quick => {
    if (quick) hush();
    plan.forEach(clearTimeout);
    box.onpointerdown = box.onkeydown = null;
    scene.classList.remove('intro');
    if (!svg.classList.contains('wide')) openEye(svg, 1, 300);
  };
  const plan = [
    [400, () => openEye(svg, 0.42, 360)],
    [860, () => openEye(svg, 0.1, 220)],
    [1120, () => openEye(svg, 1, 1000)],
    [3100, () => go()],
  ].map(([t, act]) => setTimeout(act, t));
  box.onpointerdown = () => go(true);
  box.onkeydown = e => {
    if (e.key !== 'Escape' && !e.metaKey) {
      e.preventDefault();
      go(true);
    }
  };
}
// Coming back without a PIN: a short hello while the eye opens. Any tap or key goes straight in.
function greet() {
  if (calm.matches) return;
  showDoor(
    `<h2 id="doortitle">${greeting()}</h2><p class="doornote">${new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</p>`,
  );
  const svg = document.querySelector('#door .eye'),
    stop = chime(),
    end = setTimeout(hideDoor, 1500);
  setTimeout(() => openEye(svg, 1, 800), 150);
  document.getElementById('door').onpointerdown = doorKeys = () => {
    clearTimeout(end);
    stop();
    hideDoor();
  };
}
box.addEventListener('change', e => {
  if (e.target.name !== 'coin') return;
  useCurrency(e.target.value);
});
box.addEventListener('click', async e => {
  const go = e.target.closest('[data-w]')?.dataset.w;
  if (!go) return;
  if (go === 'next')
    return welcomeStep(box.querySelector('.wbody').dataset.at === 'money' && canLock() && !vault ? 'lock' : 'ready');
  box.close();
  if (go === 'pin') {
    await setUpLock();
    openWelcome('ready');
  }
  if (go === 'tour') startTour();
});
box.addEventListener('close', () => {
  markSeen();
  hush();
});

// [screen, what to light up, title, text]
const TOUR = [
  [
    '#home',
    '.hero',
    'Start here every day',
    'This is what you can spend till month end. Bills, EMIs and savings are already taken out. Type a price to ask “Can I afford it?”',
  ],
  [
    '#home',
    '.step',
    'One next step',
    'The app looks at everything and picks the single best use of your money right now.',
  ],
  [
    '#spending',
    '.bars',
    'Where the money went',
    'Tap a month, then a line, to see its payments. If one is in the wrong place, change it once and the app remembers.',
  ],
  [
    '#payments',
    '.monthcard',
    'Every chart can be tapped',
    'Tap a month, a colour or a bar and the list follows. The bin beside a payment deletes it, and you can always put it back.',
  ],
  [
    '#debt',
    '.whatif',
    'When your loans end',
    'Move the slider to pay a little more, and watch the end date and the interest change.',
  ],
  [
    '#funds',
    '.kpi',
    'All your investments',
    'Funds, shares, gold, deposits, pension and more. See what you put in and what it is worth.',
  ],
  [
    '#worth',
    '.hero',
    'Your net worth',
    'Everything you own, minus everything you owe. Scroll down: each item is added one by one, with the total at the end.',
  ],
  ['#savings', '.kpi', 'A savings plan', 'How much to move each month, and when your safety money will be ready.'],
  [
    '#report',
    '.maker',
    'A report on paper',
    'Your whole money picture on a few pages, the way a good adviser hands it over. Save it as a PDF or print it.',
  ],
  [
    '#add',
    '.ways',
    'Now add your own',
    `Four ways: bank files, pictures, a ready-made Excel sheet, or typing it here. Nothing leaves ${HERE}.`,
  ],
  [
    '#add',
    '.tpls',
    'A sheet for every kind of money',
    'Payments, income, spending, loans, investments, property, debts and insurance. Each has an example line. You check the totals before anything counts.',
  ],
];
let step = -1;
const spot = document.getElementById('spot'),
  bubble = document.getElementById('bubble');
function startTour() {
  step = 0;
  showStep();
}
function endTour() {
  step = -1;
  spot.hidden = bubble.hidden = true;
  document.body.classList.remove('touring');
  main.querySelector('a, button, input')?.focus({ preventScroll: true });
}
// A page that is still empty has only its start card: that one is lit, and the words say what will come.
const litPart = () => main.querySelector(TOUR[step][1]) || main.querySelector('.dropzone, .card');
function showStep() {
  if (step < 0) return; // Esc was pressed while the screen was still drawing itself
  const [page, , title, text] = TOUR[step];
  if (location.hash !== page) {
    location.hash = page;
    return setTimeout(showStep, 60);
  } // the screen draws itself first
  document.body.classList.add('touring');
  spot.hidden = bubble.hidden = false;
  bubble.innerHTML = `<div class="dots" aria-hidden="true">${TOUR.map((_, i) => `<i class="${i === step ? 'on' : ''}"></i>`).join('')}</div><h2 id="tourtitle">${title}</h2><p>${say(text)}</p>${main.querySelector(TOUR[step][1]) ? '' : '<p class="dim" style="margin-top:8px">It fills in after your first file.</p>'}
    <div class="rvend"><button data-t="end">${step === TOUR.length - 1 ? 'Close' : 'Skip'}</button><span class="grow"></span>${step ? '<button data-t="back">Back</button>' : ''}<button class="primary" data-t="next">${step === TOUR.length - 1 ? 'Add my first file' : 'Next'}</button></div>`;
  litPart()?.scrollIntoView({ block: 'center', behavior: 'instant' });
  placeSpot();
  setTimeout(placeSpot, 480); // once more when the entrance movement has settled
  bubble.querySelector('.primary').focus({ preventScroll: true });
}
function placeSpot() {
  if (step < 0) return;
  const el = litPart(),
    r = el
      ? el.getBoundingClientRect()
      : { left: innerWidth / 2, top: innerHeight / 3, width: 0, height: 0, bottom: innerHeight / 3 };
  const top = Math.max(r.top - 8, 8),
    bottom = Math.min(r.top + r.height + 8, innerHeight - 8);
  Object.assign(spot.style, {
    left: r.left - 8 + 'px',
    top: top + 'px',
    width: r.width + 16 + 'px',
    height: Math.max(bottom - top, 0) + 'px',
  });
  const w = bubble.offsetWidth,
    h = bubble.offsetHeight,
    below = bottom + 14 + h < innerHeight,
    above = top - 14 - h > 0;
  bubble.style.top = (below ? bottom + 14 : above ? top - 14 - h : innerHeight - h - 20) + 'px';
  bubble.style.left = Math.min(Math.max(r.left, 12), innerWidth - w - 12) + 'px';
}
bubble.addEventListener('click', e => {
  const t = e.target.closest('[data-t]')?.dataset.t;
  if (!t) return;
  if (t === 'end' || (t === 'next' && step === TOUR.length - 1)) {
    endTour();
    if (t === 'next') scrollTo({ top: 0 });
    return;
  }
  step += t === 'next' ? 1 : -1;
  showStep();
});
addEventListener('keydown', e => {
  if (step < 0) return;
  if (e.key === 'Escape') endTour();
  if (e.key === 'Tab') {
    // stay inside the bubble while the rest is dimmed
    const all = [...bubble.querySelectorAll('button')],
      at = all.indexOf(document.activeElement);
    e.preventDefault();
    all[(at + (e.shiftKey ? -1 : 1) + all.length) % all.length].focus();
  }
});
addEventListener('resize', placeSpot);
addEventListener('scroll', placeSpot, { passive: true });

document.addEventListener('change', e => {
  if (e.target.dataset.currency !== undefined) useCurrency(e.target.value);
});
document.addEventListener('click', e => {
  if (e.target.closest('[data-tour]')) startTour();
});
document.addEventListener('click', e => {
  if (e.target.closest('[data-hello]')) openWelcome();
});
document.addEventListener('change', e => {
  if (e.target.dataset.sound === undefined) return;
  keepNote(SOUND_KEY, e.target.checked ? '' : 'off');
  if (e.target.checked) chime();
});
if (locked) openDoor();
else if (!seen()) openWelcome();
else if (performance.getEntriesByType('navigation')[0]?.type !== 'reload') greet();
