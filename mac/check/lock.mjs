// The lock, used like a person would: node mac/check/lock.mjs a|b|c|d
import { start, FAMILY, url, wait } from './app.mjs';
import { copyFileSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
const part = process.argv[2],
  c = await start(1280, 0, { empty: true });
let bad = 0;
const ok = (name, good, more = '') => {
  if (!good) bad++;
  console.log(good ? 'ok  ' : 'BAD ', name, more);
};
const title = () => c.run(`document.getElementById('doortitle')?.textContent || ''`),
  note = () => c.run(`document.querySelector('.doornote')?.textContent || ''`);
const press = sel =>
  c.run(
    `(()=>{const b=document.querySelector(${JSON.stringify(sel)});for(const t of ['pointerdown','mousedown','pointerup','mouseup'])b.dispatchEvent(new (t[0]==='p'?PointerEvent:MouseEvent)(t,{bubbles:true,cancelable:true}));b.click()})()`,
  ); // like a real mouse
const { until } = c;
const click = async sel => {
  await until(`document.querySelector(${JSON.stringify(sel)})`);
  await press(sel);
  await wait(120);
};
const finger = await c.run('hasFinger()'),
  noFinger = () => console.log('NOT CHECKED: this Mac has no fingerprint key');
const calmPad = `document.getElementById('door').hidden || document.getElementById('door').classList.contains('leaving') || !document.querySelector('.pins i.on') && !document.querySelector('#doorstep.wrong')`;
const type = async pin => {
  await until(calmPad);
  for (const n of pin) await press(`[data-pin="${n}"]`);
  await wait(80);
  await until(calmPad, 6000);
  await wait(120);
};
const prove = async pin => {
  await wait(700);
  if ((await title()) === 'Type your PIN') await type(pin);
}; // the fingerprint may have answered already
const store = () =>
  readdirSync(c.folder)
    .filter(f => f.endsWith('.json'))
    .map(f => readFileSync(c.folder + '/' + f, 'utf8'))
    .join() +
  (existsSync(c.folder + '/Copies')
    ? readdirSync(c.folder + '/Copies')
        .map(f => readFileSync(c.folder + '/Copies/' + f, 'utf8'))
        .join()
    : '');
const again = async () => {
  await c.send('Page.reload');
  await wait(500);
};
await c.send('Page.navigate', { url });
await wait(500);
await c.run(`localStorage.setItem('finance-app-seen','yes'),localStorage.setItem('finance-app-sound','off')`);
await again();
await c.run(
  `(()=>{const d=parseData(${JSON.stringify(FAMILY)});d.sample=false;d.accounts[0].bank='MARKERBANK';d.incomes.push({name:'MARKERPAY',amount:777,hand:1});data=d;retake();drafts.income=[['MARKERDRAFT','5']];keepDrafts();render()})()`,
);
await wait(300);
ok(
  'before the lock the numbers can be read in the file',
  /MARKERBANK/.test(await store()) && /MARKERDRAFT/.test(await store()),
);
const before = await c.run('JSON.stringify(data)');
const setPin = async pin => {
  await click('#lock');
  await until(`document.getElementById('doortitle')?.textContent==='Choose a PIN'`);
  await type(pin);
  await until(`document.getElementById('doortitle')?.textContent==='Type it once more'`);
  await type(pin);
  await until(`document.querySelector('.code')`);
  const code = await c.run(`[...document.querySelectorAll('.code b')].map(b=>b.textContent).join('-')`);
  await click('#wrote');
  await click('[data-door=done]');
  if (finger) await click('[data-door=yes]');
  await until(`document.getElementById('door').hidden`);
  await wait(200);
  return code;
};
const PIN = '481592';
if (part === 'a') {
  writeFileSync(c.folder + '/unreadable-1700000000.json', '{"finance-app":"MARKERBANK'); // a damaged file from before the lock
  // Shown, read and tapped in one go, because it leaves by itself after 1.5 seconds.
  const [still, hello, left] = await c.run(
    `(()=>{greet();const d=document.getElementById('door'),t=document.getElementById('doortitle')?.textContent||'';d.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));return [calm.matches,t,d.classList.contains('leaving')]})()`,
  );
  if (still) ok('no greeting, because Reduce Motion is on in System Settings', !hello && !left, hello);
  else {
    ok('the greeting is shown', /^Good/.test(hello), hello);
    ok('and goes away with a tap', left && (await until(`document.getElementById('door').hidden`)));
  }
  await click('#lock');
  ok('the padlock asks for a PIN', (await title()) === 'Choose a PIN', await note());
  await type('123456');
  ok('an easy PIN is refused', /Too easy/.test(await note()), await note());
  await type(PIN);
  ok('asks again', (await title()) === 'Type it once more');
  await type('481593');
  ok('two different ones start over', /not the same/.test(await note()), await note());
  await type(PIN);
  await type(PIN);
  ok(
    'the paper code is shown',
    (await title()) === 'Write this on paper',
    await c.run(`document.querySelector('.code').innerText.replace(/\\s+/g,'-')`),
  );
  ok(
    'nothing is locked before the code is written down',
    !(await c.run(`localStorage.getItem('finance-app-lock')`)) &&
      (await c.run(`document.querySelector('[data-door=done]').disabled`)),
  );
  await click('#wrote');
  await click('[data-door=done]');
  if (finger) {
    await until(`document.querySelector('[data-door=yes]')`);
    ok('offers the fingerprint', /fingerprint/.test(await title()));
    await click('[data-door=yes]');
  } else noFinger();
  ok('the door opens again', await until(`document.getElementById('door').hidden`));
  await wait(300);
  ok(
    'nothing readable is left on the disk',
    !/MARKER/.test(await store()),
    `${(await store()).length} letters checked`,
  );
  await c.run(`data.incomes.push({name:'SECONDMARK',amount:5,hand:1}),save()`);
  await wait(200);
  const full = await c.run('JSON.stringify(data)');
  await again();
  ok(
    'after a restart the door is shut',
    /^Good (morning|afternoon|evening)$/.test(await title()),
    (await title()) + '. ' + (await note()),
  );
  ok(
    'the real numbers are not in memory',
    !(await c.run(`JSON.stringify(data)+document.body.innerText`)).includes('MARK') && (await c.run('locked')),
  );
  ok(
    'the app behind is not visible',
    (await c.run(`getComputedStyle(document.querySelector('.app')).visibility`)) === 'hidden',
  );
  await c.run(`dispatchEvent(new KeyboardEvent('keydown',{key:'k',metaKey:true,bubbles:true}))`);
  ok('search does not open behind the door', !(await c.run(`panel.open`)));
  const sealed = await c.run(`localStorage.getItem('finance-app')`);
  await c.run(`data.incomes=[],save(),keepDrafts()`);
  ok('nothing can be written while it is shut', (await c.run(`localStorage.getItem('finance-app')`)) === sealed);
  await type('111222');
  ok('a wrong PIN stays out', (await c.run('locked')) && /not it/.test(await note()), await note());
  for (const n of PIN) await c.run(`dispatchEvent(new KeyboardEvent('keydown',{key:'${n}',bubbles:true}))`);
  await until(`document.getElementById('door').hidden`);
  await wait(200);
  ok('the right PIN, typed on the keyboard, opens it', !(await c.run('locked')));
  ok('every number is back exactly', (await c.run('JSON.stringify(data)')) === full);
  ok('the half-filled sheet is back', (await c.run(`drafts.income?.[0]?.[0]`)) === 'MARKERDRAFT');
  ok('wrong tries are forgotten', !(await c.run(`localStorage.getItem('finance-app-tries')`)));
}
if (part === 'b') {
  const code = await setPin(PIN),
    old = c.folder + '/Copies/2026-01-01.json';
  copyFileSync(c.folder + '/data.json', old);
  await again();
  for (let i = 0; i < 5; i++) await type('90210' + i);
  await wait(300);
  ok('five wrong tries cost a minute', /Wait [01]:\d\d/.test(await note()), await note());
  await again();
  await wait(300);
  ok('a restart does not shorten it', /Wait/.test(await note()), await note());
  await type(PIN);
  ok('even the right PIN waits', await c.run('locked'));
  await click('[data-door=forgot]');
  ok('forgot the PIN', (await title()) === 'Type your paper code');
  const say = t =>
    c.run(`(()=>{const i=document.getElementById('papercode');i.value=${JSON.stringify(t)};i.form.requestSubmit()})()`);
  await say('AAAA-BBBB-CCCC-DDDD');
  ok('a wrong code stays out', await until(`/does not fit/.test(document.querySelector('.doornote')?.textContent)`));
  await say(code.toLowerCase().replaceAll('-', ' '));
  ok(
    'the code works in small letters too',
    await until(`document.getElementById('doortitle')?.textContent==='Choose a PIN'`),
  );
  await type('739164');
  await type('739164');
  await until(`document.getElementById('door').hidden`);
  ok('open again, numbers the same', (await c.run('JSON.stringify(data)')) === before);
  ok('no copy is left that opens with the forgotten PIN', !existsSync(old));
  await again();
  await type(PIN);
  ok('the old PIN is dead', await c.run('locked'));
  await type('739164');
  await until('!locked');
  ok('the new PIN works', !(await c.run('locked')));
  // Unfinished files: the door closes in front of them, without a restart.
  await c.run(`jobs.push({state:'password',name:'half.pdf'}),window.sameWindow=1,lockNow()`);
  await wait(700);
  ok(
    'with an unfinished file it only closes the door',
    (await c.run('window.sameWindow')) === 1 && (await c.run('locked')),
  );
  await type('739164');
  await until('!locked');
  ok('and the file is still waiting', (await c.run(`jobs.at(-1).name`)) === 'half.pdf');
  await c.run(`jobs.pop()`);
  await c.run(`lastTouch=Date.now()-6*60000,dispatchEvent(new PointerEvent('pointermove'))`);
  await wait(900);
  ok('locks by itself after five quiet minutes', await until('locked'));
  await wait(300);
  await type('739164');
  await until('!locked');
  await c.run(`document.getElementById('lock').click()`);
  await wait(900);
  ok('the padlock locks at once', await c.run('locked'));
}
if (part === 'c') {
  await setPin(PIN);
  await c.run(`location.hash='#add'`);
  await wait(500);
  ok(
    'settings show the lock',
    /Locked with your PIN/.test(await c.run(`document.querySelector('.lockrow').innerText`)),
    (await c.run(`document.querySelector('.lockrow').innerText`)).replace(/\s+/g, ' ').slice(0, 260),
  );
  await click('[data-lock=pin]');
  await prove(PIN);
  await type('602847');
  await type('602847');
  await until(`document.getElementById('door').hidden`);
  await again();
  await type('602847');
  await until('!locked');
  ok('a changed PIN works', !(await c.run('locked')) && (await c.run('JSON.stringify(data)')) === before);
  if (finger) await byFinger();
  else noFinger();
  await c.run(`location.hash='#add'`);
  await wait(500);
  await click('[data-lock=off]');
  await prove('602847');
  await until(`document.getElementById('door').hidden`);
  ok(
    'switched off: readable again',
    /MARKERBANK/.test(await store()) && !(await c.run(`localStorage.getItem('finance-app-lock')`)),
  );
  await again();
  ok(
    'no door after that',
    (await c.run(`document.getElementById('door').hidden`)) && (await c.run('JSON.stringify(data)')) === before,
  );
  await setPin(PIN);
  await again();
  await click('[data-door=forgot]');
  await click('[data-door=lost]');
  ok('no code: start again', /empty app/.test(await title()));
  await click('[data-door=erase]');
  await wait(900);
  ok(
    'erased, open and empty',
    !(await c.run('locked')) &&
      (await c.run('data.tx.length+data.incomes.length+data.assets.length')) === 0 &&
      !/MARKER/.test(await store()),
  );
}
async function byFinger() {
  await again();
  await click('[data-door=finger]');
  ok('the fingerprint key opens it', await until('!locked'));
  ok('numbers the same by fingerprint', (await c.run('JSON.stringify(data)')) === before);
  await c.run(`location.hash='#add'`);
  await wait(500);
  await click('[data-lock=nofinger]');
  await again();
  ok('fingerprint can be switched off', !(await c.run(`Boolean(document.querySelector('[data-door=finger]'))`)));
  await type('602847');
  await until('!locked');
  await c.run(`location.hash='#add'`);
  await wait(500);
  await click('[data-lock=finger]');
  await type('602847');
  await until(`document.getElementById('door').hidden`);
  ok('and on again', await c.run('Boolean(lockInfo().finger)'));
  await c.run(`setInfo({...lockInfo(),finger:lockInfo().finger.slice(0,-12)+'AAAAAAAAAAA='})`);
  await again();
  await click('[data-door=finger]');
  await wait(700);
  ok(
    'a dead fingerprint key falls back to the PIN',
    (await c.run('locked')) && !(await c.run('Boolean(lockInfo().finger)')),
    await note(),
  );
  await type('602847');
  await until('!locked');
}
if (part === 'd') {
  const code = await setPin(PIN),
    slot = async () => Object.keys(await c.run('lockInfo().pin')).join();
  if (!(await c.run('DRASHTA.chip'))) {
    console.log('NOT CHECKED: this Mac has no security chip');
    process.exit(0);
  }
  ok('the PIN is tied to the security chip', (await slot()) === 'salt,chip', await slot());
  await again();
  await type(PIN);
  ok('and opens the app', await until('!locked'));
  // A lock from before the chip was used for the PIN, in the file and in a daily copy.
  for (const [way, open] of [
    ['the PIN', () => type(PIN)],
    ...(finger ? [['the finger', () => click('[data-door=finger]')]] : []),
  ]) {
    const old = c.folder + '/Copies/2026-01-01.json';
    await c.run(
      `openPin(lockInfo().pin,'${PIN}').then(raw=>slotFor('${PIN}',raw,'pin')).then(pin=>setInfo({...lockInfo(),pin}))`,
    );
    await wait(300);
    copyFileSync(c.folder + '/data.json', old);
    ok(
      '(an older lock is in place)',
      (await slot()) === 'salt,key' && /"finance-app-lock"/.test(readFileSync(old, 'utf8')),
    );
    await again();
    await open();
    ok(way + ' opens an older lock', await until('!locked'));
    ok('from then on it is tied too', (await slot()) === 'salt,chip', await slot());
    ok('and that is said', await until(`/only on this Mac/.test(document.getElementById('toast').innerText)`));
    ok('no copy is left that the PIN alone opens', await until(() => !existsSync(old)));
  }
  await again();
  await type(PIN);
  ok('it opens again, numbers the same', (await until('!locked')) && (await c.run('JSON.stringify(data)')) === before);
  // The file on another Mac: that chip has never seen the key.
  await c.run(`setInfo({...lockInfo(),pin:{...lockInfo().pin,chip:'AAAA'+lockInfo().pin.chip.slice(4)}})`);
  await again();
  await type(PIN);
  ok(
    'on another Mac the PIN does not open it',
    (await c.run('locked')) && /another Mac/.test(await note()),
    await note(),
  );
  ok('and that is no wrong try', !(await c.run(`localStorage.getItem('finance-app-tries')`)));
  await click('[data-door=forgot]');
  await c.run(`(()=>{const i=document.getElementById('papercode');i.value='${code}';i.form.requestSubmit()})()`);
  await until(`document.getElementById('doortitle')?.textContent==='Choose a PIN'`);
  await type('739164');
  await type('739164');
  ok('the paper code does', (await until('!locked')) && (await c.run('JSON.stringify(data)')) === before);
  await again();
  await type('739164');
  ok('and the new PIN works there', await until('!locked'));
}
ok('no errors', !c.errors.length, JSON.stringify(c.errors.slice(0, 3)));
console.log(part, 'bad', bad, '| web requests', c.requests.filter(r => /^http/.test(r)).length);
c.stop();
process.exit(0);
