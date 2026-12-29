// PIN, paper code and fingerprint. One random key scrambles the data. The PIN, the paper code and the fingerprint each only open a sealed copy of that key,
// so a new PIN never touches the data, and without one of the three nobody can read it.
const LOCK_KEY = 'finance-app-lock',
  TRIES_KEY = 'finance-app-tries',
  SEALED = 'sealed:',
  PIN_SIZE = 6,
  ROUNDS = 600000;
const CODE_SIGNS = '23456789ACDEFHJKLMNPRTUWXY'; // no look-alikes: 0 O Q, 1 I, 2 Z, 5 S, 6 G, 8 B, U V

const utf = text => new TextEncoder().encode(text);
const random = n => crypto.getRandomValues(new Uint8Array(n));
const toBytes = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));
function toText(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
}
const aesKey = raw => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
// `name` is sealed in too, so one piece cannot be put in the place of another.
async function seal(key, bytes, name) {
  const iv = random(12),
    shut = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: utf(name) }, key, bytes)),
    all = new Uint8Array(12 + shut.length);
  all.set(iv);
  all.set(shut, 12);
  return toText(all);
}
// Nothing comes back when the key is wrong or a single letter was changed.
async function unseal(key, text, name) {
  try {
    const all = toBytes(text);
    return new Uint8Array(
      await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: all.subarray(0, 12), additionalData: utf(name) },
        key,
        all.subarray(12),
      ),
    );
  } catch {
    return null;
  }
}
async function secretKey(secret, salt) {
  const base = await crypto.subtle.importKey('raw', utf(secret), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: toBytes(salt), iterations: ROUNDS },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}
async function slotFor(secret, raw, name) {
  const salt = toText(random(16));
  return { salt, key: await seal(await secretKey(secret, salt), raw, name) };
}
const openSlot = async (slot, secret, name) => unseal(await secretKey(secret, slot.salt), slot.key, name);

// A PIN has only a million possibilities. On a Mac with a security chip its slot is therefore wrapped by that chip as well,
// so nobody can copy the file and try them all on another computer. The paper code is too long for that and works on every Mac.
const untie = async slot => (slot.chip ? askMac('untie', { blob: slot.chip }).catch(() => '') : slot.key);
async function tied(slot) {
  const chip = slot.key && globalThis.DRASHTA?.chip ? await askMac('tie', { key: slot.key }).catch(() => '') : '';
  return chip && (await untie({ chip })) === slot.key ? { salt: slot.salt, chip } : slot; // trusted only when it gives the same back
}
const pinSlot = async (pin, raw) => tied(await slotFor(pin, raw, 'pin'));
// null: a wrong PIN. undefined: the chip refuses, because the PIN was set on another Mac.
async function openPin(slot, pin) {
  const key = await untie(slot);
  return key ? openSlot({ salt: slot.salt, key }, pin, 'pin') : undefined;
}

// 2^32 is not a multiple of the 26 signs, so 22 of them come up 1 time in 165 million more often. That takes nothing from the 75 bits.
const newCode = () =>
  [...crypto.getRandomValues(new Uint32Array(16))]
    .map((n, i) => (i && i % 4 === 0 ? '-' : '') + CODE_SIGNS[n % CODE_SIGNS.length])
    .join('');
const plainCode = text =>
  String(text)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
const COMMON = ['112233', '123321', '147258', '258369', '159753', '159357', '123654', '456123', '789456', '102030']; // what thieves try first, after the rows and repeats
const weakPin = pin =>
  /^(\d{1,3})\1+$/.test(pin) || '0123456789012'.includes(pin) || '9876543210987'.includes(pin) || COMMON.includes(pin);
const waitAfter = n => (n < 5 ? 0 : [1, 5, 15, 60][Math.min(n - 5, 3)] * 60000); // every wrong try from the fifth on costs time

// ---- what is kept ----
const lockInfo = () => {
  try {
    return JSON.parse(localStorage.getItem(LOCK_KEY));
  } catch {
    return null;
  }
};
const tries = () => {
  try {
    return JSON.parse(localStorage.getItem(TRIES_KEY)) || { n: 0, until: 0 };
  } catch {
    return { n: 0, until: 0 };
  }
};
const canLock = () => Boolean(globalThis.crypto?.subtle);
const NOT_SAVING = 'Your changes are not being saved. Save a backup before you close.';
let vault = null; // the open key, only while a PIN is set and the app is open
let locked = typeof document !== 'undefined' && Boolean(lockInfo());
if (locked) document.documentElement.classList.add('shut'); // before the first picture on screen
const turns = {};
let writing = Promise.resolve();

// Everything private goes through here. With a PIN it is scrambled first. While the door is shut nothing is written, because the real data is not here.
function keepSafe(key, text) {
  if (locked) return;
  const put = t => {
    try {
      localStorage.setItem(key, t);
      if (key === KEY && warning === NOT_SAVING) warning = '';
    } catch {
      if (key === KEY) warning = NOT_SAVING;
    }
  };
  if (!vault) return put(text);
  const turn = (turns[key] = (turns[key] || 0) + 1);
  writing = Promise.all([
    writing,
    seal(vault, utf(text), key).then(t => {
      const before = warning;
      if (turn === turns[key]) put(SEALED + t); // a newer one is on its way otherwise
      if (warning !== before) render('swap');
    }),
  ]);
}
async function kept(key) {
  const raw = localStorage.getItem(key);
  if (!raw?.startsWith(SEALED)) return raw;
  const bytes = await unseal(vault, raw.slice(SEALED.length), key);
  return bytes ? new TextDecoder().decode(bytes) : raw; // damaged: the app reports it and keeps a copy
}
const setInfo = info => localStorage.setItem(LOCK_KEY, JSON.stringify(info));

// ---- the Mac app around the page ----
const askMac = (what, more = {}) => globalThis.webkit.messageHandlers.drashta.postMessage({ what, ...more });
const inMac = () => Boolean(globalThis.DRASHTA);
const HERE = inMac() ? 'this Mac' : 'this device'; // the live demo also runs on phones and Windows
const hasFinger = () => Boolean(globalThis.DRASHTA?.finger);
// Its file could not be written (a full disk, for example), or can be again.
function notSaved(bad) {
  if (bad === (warning === NOT_SAVING)) return;
  warning = bad ? NOT_SAVING : '';
  render('swap');
}
// Files dropped on the Dock icon or picked in the menu. They wait while the door is shut.
const fromMac = [];
function takeFromMac(list) {
  fromMac.push(...list.map(([name, text]) => new File([toBytes(text)], name)));
  if (locked || !fromMac.length) return;
  if (box.open) box.close();
  location.hash = '#add';
  takeFiles(fromMac.splice(0));
}
const freshCopies = () => {
  if (inMac()) askMac('copies').catch(() => {});
}; // older copies would still open with the old PIN, or with none

// ---- the door ----
// Fingerprint lines: Lucide icons, ISC licence.
const FINGER = [
  'M12 10a2 2 0 0 0-2 2c0 1.020-.1 2.510-.26 4',
  'M14 13.120c0 2.380 0 6.380-1 8.880',
  'M17.290 21.020c.12-.6.43-2.300.5-3.020',
  'M2 12a10 10 0 0 1 18-6',
  'M2 16h.01',
  'M21.800 16c.2-2 .131-5.354 0-6',
  'M5 19.500C5.500 18 6 15 6 12a6 6 0 0 1 .34-2',
  'M8.650 22c.21-.66.45-1.320.57-2',
  'M9 6.800a6 6 0 0 1 9 5.200v2',
];
const fingerArt = () => {
  const lines = FINGER.map((d, i) => `<path pathLength="1" style="--i:${i}" d="${d}"/>`).join('');
  return `<svg class="finger" viewBox="0 0 24 24" aria-hidden="true"><g>${lines}</g><g class="scan">${lines}</g></svg>`;
};
let doorKeys = null; // who gets the keyboard while the door is shown
const doorShown = () => {
  const door = document.getElementById('door');
  return !door.hidden && !door.classList.contains('leaving');
};

function showDoor(html) {
  const door = document.getElementById('door');
  if (!doorShown()) {
    clearTimeout(door.timer);
    document.querySelectorAll('dialog[open]').forEach(d => d.close());
    door.innerHTML = `<div class="aurora" aria-hidden="true"><i></i><i></i><i></i></div><div class="doorbox"><div class="halo">${eye(0)}</div><div id="doorstep"></div></div>`;
    door.className = '';
    door.onpointerdown = null; // only the short greeting goes away with a tap
    door.hidden = false;
    document.documentElement.classList.add('shut');
  }
  const step = document.getElementById('doorstep');
  step.className = '';
  step.innerHTML = html;
  void step.offsetWidth; // starts the entrance again for every question
  step.className = 'arrive';
  return step;
}
function hideDoor() {
  const door = document.getElementById('door');
  doorKeys = door.onpointerdown = null;
  openEye(door.querySelector('.eye'), 1);
  door.classList.add('leaving');
  document.documentElement.classList.remove('shut');
  door.timer = setTimeout(
    () => {
      door.hidden = true;
      door.innerHTML = '';
    },
    calm.matches ? 0 : 700,
  );
}
const doorLinks = list =>
  `<p class="doorlinks">${list.map(([id, text]) => `<button class="link" data-door="${id}">${text}</button>`).join('')}</p>`;

// Six numbers. `check` says what is wrong with them, or nothing. Gives back the numbers, or the name of the link that was tapped.
function askPin({ title, note = '', check = () => '', finger = false, guard = false, links = [] }) {
  return new Promise(done => {
    let typed = '',
      busy = false,
      held = false;
    const step =
      showDoor(`<h2 id="doortitle">${title}</h2><p class="doornote" aria-live="polite">${note}</p><div class="pins" role="img" aria-label="Numbers typed">${'<i></i>'.repeat(PIN_SIZE)}</div>
      <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-pin="${n}">${n}</button>`).join('')}${finger ? `<button data-door="finger" aria-label="Use your fingerprint">${fingerArt()}</button>` : '<span></span>'}<button data-pin="0">0</button><button data-pin="back" aria-label="Remove the last number">${icon('erase')}</button></div>${doorLinks(links)}`);
    const pad = step.querySelector('.pad'),
      svg = document.querySelector('#door .eye'),
      dots = [...step.querySelectorAll('.pins i')],
      say = text => {
        step.querySelector('.doornote').textContent = text;
      };
    const draw = () => {
      dots.forEach((d, i) => d.classList.toggle('on', i < typed.length));
      step.querySelector('.pins').setAttribute('aria-label', `${typed.length} of ${PIN_SIZE} numbers typed`);
      openEye(svg, (typed.length / PIN_SIZE) * 0.45, 200);
    };
    const leave = value => {
      doorKeys = null;
      step.onclick = null;
      done(value);
    };
    const hold = () => {
      const left = Math.ceil((tries().until - Date.now()) / 1000);
      if (!guard || !pad.isConnected) return;
      if (left > 0) {
        held = true;
        say(`Too many wrong tries. Wait ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`);
        setTimeout(hold, 500);
      } else if (held) {
        held = false;
        say('You can try again.');
      }
      pad.classList.toggle('held', held);
    };
    const add = async sign => {
      if (busy || held) return;
      step.classList.remove('wrong');
      typed = sign === 'back' ? typed.slice(0, -1) : typed + sign;
      draw();
      if (typed.length < PIN_SIZE) return;
      busy = true;
      const wrong = await check(typed);
      if (!wrong) {
        step.classList.add('right');
        return leave(typed);
      }
      step.classList.add('wrong');
      say(wrong);
      openEye(svg, 0, 260);
      setTimeout(() => {
        typed = '';
        busy = false;
        step.classList.remove('wrong');
        draw();
        hold();
      }, 480);
    };
    step.onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.pin) add(b.dataset.pin);
      else if (b.dataset.door) leave(b.dataset.door);
    };
    doorKeys = e => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const sign = /^\d$/.test(e.key) ? e.key : e.key === 'Backspace' ? 'back' : '';
      if (!sign) return;
      e.preventDefault();
      const b = step.querySelector(`[data-pin="${sign}"]`);
      b.classList.add('down');
      setTimeout(() => b.classList.remove('down'), 120);
      add(sign);
    };
    draw();
    hold();
  });
}

function askCode(first) {
  return new Promise(done => {
    const step =
      showDoor(`<h2 id="doortitle">Type your paper code</h2><p class="doornote" aria-live="polite">The 16 letters and numbers you wrote down when you set the PIN.</p>
      <form class="codeform"><input id="papercode" aria-label="Paper code" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="24" placeholder="XXXX-XXXX-XXXX-XXXX"><button class="primary">Open</button></form>${doorLinks([['back', 'Back to the PIN'], ...(first ? [['lost', 'I do not have it']] : [])])}`);
    step.querySelector('form').onsubmit = async e => {
      e.preventDefault();
      const raw = await openSlot(lockInfo().code, plainCode(step.querySelector('input').value), 'code');
      if (raw) return done(raw);
      step.classList.remove('wrong');
      void step.offsetWidth;
      step.classList.add('wrong');
      step.querySelector('.doornote').textContent = 'That code does not fit. Check it letter by letter.';
    };
    step.onclick = e => {
      const go = e.target.closest('[data-door]')?.dataset.door;
      if (go) done(go);
    };
    step.querySelector('input').focus();
  });
}

function askLost() {
  return new Promise(done => {
    showDoor(`<h2 id="doortitle">Start again with an empty app?</h2><p class="doornote">Without the PIN and the paper code nobody can read these numbers, not even the maker of the app. If you once saved a backup file, you can bring it back after this.</p>
      <div class="doorrow"><button data-door="back">Go back</button><button class="danger" data-door="erase">Erase and start again</button></div>`).onclick =
      e => {
        const go = e.target.closest('[data-door]')?.dataset.door;
        if (go) done(go);
      };
  });
}

// After a start the fingerprint is asked for at once. After locking, only when somebody is at the Mac again.
const someoneHere = () =>
  performance.getEntriesByType('navigation')[0]?.type !== 'reload' && !covered
    ? Promise.resolve()
    : new Promise(ok =>
        setTimeout(
          () =>
            ['pointermove', 'keydown', 'focus'].forEach(t => addEventListener(t, ok, { once: true, capture: true })),
          4000,
        ),
      );

// Asks until the key to the data is there. Null when the person goes back.
async function askForKey(title, note, back = '') {
  const first = !back;
  for (let quiet = false; ;) {
    const info = lockInfo(),
      finger = Boolean(info.finger && hasFinger());
    let raw = null;
    const byFinger = async () => {
      try {
        return toBytes(await askMac('open', { blob: info.finger }));
      } catch (e) {
        // Fingerprints on the Mac were added or removed: the old key is dead for good.
        if (/gone/.test(e.message || e)) {
          setInfo({ ...info, finger: '' });
          note = 'The fingerprints on this Mac have changed. Type your PIN.';
          document.querySelector('.doornote')?.replaceChildren(note);
        }
        return null;
      }
    };
    const pin = askPin({
      title,
      note,
      finger,
      guard: true,
      links: [...(back ? [['back', back]] : []), ['forgot', 'Forgot the PIN?']],
      check: async typed => {
        raw = await openPin(info.pin, typed);
        if (raw) {
          localStorage.removeItem(TRIES_KEY);
          return '';
        }
        if (raw === undefined)
          return 'This PIN was set on another Mac. Tap “Forgot the PIN?” and type your paper code.';
        const n = tries().n + 1;
        try {
          localStorage.setItem(TRIES_KEY, JSON.stringify({ n, until: Date.now() + waitAfter(n) }));
        } catch {}
        return n < 3
          ? 'That is not it. Try again.'
          : n < 5
            ? `That is not it. ${5 - n} ${n === 4 ? 'try' : 'tries'} left before a pause.`
            : 'That is not it.';
      },
    });
    // Like a bank app: the fingerprint is asked for at once, and the PIN stays possible.
    let got;
    if (finger && !quiet) {
      got = await Promise.race([
        pin,
        (back ? Promise.resolve() : someoneHere()).then(byFinger).then(key => (key ? { key } : pin)),
      ]);
      if (got.key) return { raw: got.key };
      askMac('stop').catch(() => {});
    } else got = await pin;
    quiet = true;
    if (raw) return { raw };
    if (got === 'back') return null;
    if (got === 'finger') {
      const key = await byFinger();
      if (key) return { raw: key };
      continue;
    }
    for (let at = 'forgot'; got === 'forgot' && at !== 'back';) {
      const code = at === 'lost' ? await askLost() : await askCode(first);
      if (typeof code !== 'string') {
        localStorage.removeItem(TRIES_KEY);
        return { raw: code, byCode: true };
      }
      if (code === 'erase') {
        [KEY, DRAFT_KEY, KEY + '-unreadable', COLUMNS_KEY, LOCK_KEY, TRIES_KEY].forEach(k =>
          localStorage.removeItem(k),
        );
        freshCopies();
        location.reload();
        return new Promise(() => {});
      }
      at = at === 'lost' ? 'forgot' : code;
    }
  }
}

async function choosePin(stop = 'Not now') {
  const ask = 'Six numbers that only you know.';
  for (let note = ask; ;) {
    const pin = await askPin({
      title: 'Choose a PIN',
      note,
      check: p => (weakPin(p) ? 'Too easy to guess. Mix it more.' : ''),
      links: stop ? [['back', stop]] : [],
    });
    if (pin === 'back') return null;
    const again = await askPin({
      title: 'Type it once more',
      note: 'So you are sure of it.',
      links: [['back', 'Choose another']],
    });
    if (again === pin) return pin;
    note = again === 'back' ? ask : 'The two were not the same. Choose again.';
  }
}

function showCode(code) {
  return new Promise(done => {
    const step =
      showDoor(`<h2 id="doortitle">Write this on paper</h2><p class="doornote">If you forget the PIN${inMac() ? ' or move to another Mac' : ''}, this code is the only way in. Keep it with your important papers, not on ${HERE}.</p>
      <div class="code">${code
        .split('-')
        .map((part, i) => `<b style="--i:${i}">${part}</b>`)
        .join('')}</div>
      <label class="toggle"><input type="checkbox" id="wrote">I wrote it down</label><div class="doorrow"><button class="primary" data-door="done" disabled>Lock the app</button></div>`);
    openEye(document.querySelector('#door .eye'), 0.72, 700);
    step.querySelector('#wrote').onchange = e => {
      step.querySelector('[data-door]').disabled = !e.target.checked;
    };
    step.onclick = e => {
      if (e.target.closest('[data-door]')) done();
    };
  });
}
function askFinger() {
  return new Promise(done => {
    showDoor(`<h2 id="doortitle">Open it with your fingerprint?</h2><p class="doornote">Then you type the PIN only now and then. The fingerprint itself never leaves the security chip of this Mac.</p><div class="bigfinger">${fingerArt()}</div>
      <div class="doorrow"><button data-door="no">Only the PIN</button><button class="primary" data-door="yes">Use my fingerprint</button></div>`).onclick =
      e => {
        const go = e.target.closest('[data-door]')?.dataset.door;
        if (go) done(go === 'yes');
      };
  });
}
const fingerFor = raw => askMac('seal', { key: toText(raw) }).catch(() => '');

// ---- switching it on and off ----
async function setUpLock() {
  if (lockInfo()) return false; // a second lock over the first would throw away the only key to the numbers
  const pin = await choosePin();
  if (!pin) {
    hideDoor();
    return false;
  }
  const raw = random(32),
    code = newCode();
  await showCode(code);
  const info = {
    pin: await pinSlot(pin, raw),
    code: await slotFor(plainCode(code), raw, 'code'),
    finger: hasFinger() && (await askFinger()) ? await fingerFor(raw) : '',
    after: 5,
  };
  const broken = localStorage.getItem(KEY + '-unreadable');
  try {
    setInfo(info);
  } catch {
    hideDoor();
    toast('There is no room to save the lock. Nothing was changed.');
    return false;
  }
  vault = await aesKey(raw);
  lockAfter = info.after;
  save();
  keepDrafts();
  if (broken) keepSafe(KEY + '-unreadable', broken);
  await writing;
  if (!localStorage.getItem(KEY)?.startsWith(SEALED)) {
    vault = null;
    localStorage.removeItem(LOCK_KEY);
    hideDoor();
    toast('There is no room to lock this much data. Nothing was changed.');
    return false;
  }
  freshCopies();
  hideDoor();
  render();
  toast(info.finger ? 'Locked. Your fingerprint or your PIN opens it.' : 'Locked. Your PIN opens it.');
  return true;
}
async function changeLock(what) {
  const got = await askForKey(
    'Type your PIN',
    {
      pin: 'Then you choose a new one.',
      off: 'After this the app opens without a PIN.',
      finger: 'Then your fingerprint can open the app too.',
    }[what],
    'Cancel',
  );
  if (!got) return hideDoor();
  const info = lockInfo();
  if (what === 'off') {
    const broken = await kept(KEY + '-unreadable');
    await writing;
    vault = null;
    save();
    keepDrafts();
    if (broken) keepSafe(KEY + '-unreadable', broken);
    localStorage.removeItem(LOCK_KEY);
  } else if (what === 'finger') setInfo({ ...info, finger: await fingerFor(got.raw) });
  else {
    const pin = await choosePin('Keep the old one');
    if (pin) setInfo({ ...info, pin: await pinSlot(pin, got.raw) });
    else if (!got.byCode) return hideDoor();
  }
  freshCopies();
  hideDoor();
  render();
  toast(
    {
      off: 'The lock is off.',
      finger: lockInfo()?.finger
        ? 'Your fingerprint opens the app now.'
        : 'This Mac did not allow the fingerprint. The PIN still works.',
      pin: 'Your new PIN works from now on.',
    }[what],
  );
}

// ---- opening and closing ----
let lockAfter = 5,
  lastTouch = Date.now(),
  covered = false;
const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};
async function openDoor() {
  const finger = lockInfo().finger && hasFinger(),
    got = await askForKey(greeting(), finger ? 'Touch the fingerprint key, or type your PIN.' : 'Type your PIN.');
  vault = await aesKey(got.raw);
  const old = lockInfo().pin,
    pin = got.byCode ? await pinSlot(await choosePin(''), got.raw) : await tied(old); // a lock from before the chip was used
  if (pin !== old) {
    setInfo({ ...lockInfo(), pin });
    freshCopies();
  }
  const text = covered ? null : await kept(KEY),
    half = covered ? null : await kept(DRAFT_KEY);
  locked = false;
  lockAfter = lockInfo().after;
  lastTouch = Date.now();
  if (!covered) {
    drafts = readDrafts(half);
    comeIn(text);
  }
  covered = false;
  save(); // what was finished behind the door, or was not sealed yet
  document.body.classList.add('boot');
  setTimeout(() => document.body.classList.remove('boot'), 1200);
  chime();
  hideDoor();
  shownPage = null;
  render();
  if (pin.chip && !old.chip)
    toast('Your PIN now works only on this Mac. On another one, your paper code opens the app.');
  takeFromMac([]);
}
async function lockNow() {
  if (!vault || locked) return;
  document.activeElement?.blur(); // a half-typed box is saved first
  await writing;
  // A restart clears everything from memory. Files that still need an answer would be lost by it, so then the door only closes in front of them.
  if (!jobs.some(j => WAITING.includes(j.state))) return location.reload();
  locked = covered = true;
  openDoor();
}
if (typeof document !== 'undefined') {
  const idle = () => vault && !locked && lockAfter && Date.now() - lastTouch > lockAfter * 60000;
  ['pointerdown', 'pointermove', 'keydown', 'wheel', 'focus'].forEach(t =>
    addEventListener(
      t,
      () => {
        if (idle()) lockNow();
        else lastTouch = Date.now();
      },
      { passive: true, capture: true },
    ),
  );
  setInterval(() => {
    if (idle()) lockNow();
  }, 10000);
  // While the door is shown nothing behind it hears the keyboard or gets a file.
  ['keydown', 'paste', 'dragenter', 'drop'].forEach(t =>
    addEventListener(
      t,
      e => {
        if (!doorShown()) return;
        if (t === 'keydown') doorKeys?.(e);
        else if (t !== 'paste') e.preventDefault();
        e.stopImmediatePropagation();
      },
      true,
    ),
  );
  document.addEventListener('click', e => {
    const what = e.target.closest('[data-lock]')?.dataset.lock;
    if (!what) return;
    if (what === 'now') lockNow();
    else if (what === 'set') setUpLock();
    else if (what === 'nofinger') {
      setInfo({ ...lockInfo(), finger: '' });
      render();
      toast('Only the PIN opens the app now.');
    } else changeLock(what);
  });
  document.addEventListener('change', e => {
    if (e.target.dataset.lockafter === undefined) return;
    lockAfter = +e.target.value;
    setInfo({ ...lockInfo(), after: lockAfter });
  });
}

function lockSettings() {
  if (!canLock()) return '';
  const info = lockInfo(),
    after = [
      [1, 'after 1 minute'],
      [5, 'after 5 minutes'],
      [15, 'after 15 minutes'],
      [60, 'after 1 hour'],
      [0, 'only when I close it'],
    ];
  if (!info)
    return `<div class="lockrow"><span class="ico warn">${icon('unlock')}</span><p class="grow"><b>Anyone who uses ${HERE} can open your numbers.</b><br><span class="dim">Set a PIN of six numbers${hasFinger() ? ' and use your fingerprint' : ''}. Everything is then scrambled, not only hidden.</span></p><button class="primary" data-lock="set">Set a PIN</button></div>`;
  return `<div class="lockrow"><span class="ico good">${icon('lock')}</span><p class="grow"><b>Locked with your PIN${info.finger ? ' and fingerprint' : ''}.</b><br><span class="dim">Your numbers are scrambled on ${HERE}. A backup file is not: keep it in a safe place.</span></p>
    <label>Locks by itself<select data-lockafter>${after.map(([n, t]) => `<option value="${n}" ${n === info.after ? 'selected' : ''}>${t}</option>`).join('')}</select></label><button data-lock="now">Lock now</button></div>
    <div class="settings"><button data-lock="pin">Change PIN</button>${hasFinger() ? `<button data-lock="${info.finger ? 'nofinger' : 'finger'}">${info.finger ? 'Stop using the fingerprint' : 'Use my fingerprint'}</button>` : ''}<button data-lock="off">Switch the lock off</button></div>`;
}

if (typeof module !== 'undefined')
  module.exports = {
    aesKey,
    seal,
    unseal,
    slotFor,
    openSlot,
    tied,
    pinSlot,
    openPin,
    newCode,
    plainCode,
    weakPin,
    waitAfter,
    random,
    toText,
    toBytes,
    utf,
  };
