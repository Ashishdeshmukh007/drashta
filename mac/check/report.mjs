// How the report page behaves: node mac/check/report.mjs a|b
import { start, PROJECT, OUT } from './app.mjs';
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const wait = ms => new Promise(r => setTimeout(r, ms));
let bad = 0;
const ok = (n, good, more = '') => {
  if (!good) bad++;
  console.log(good ? 'ok  ' : 'BAD ', n, more);
};
const part = process.argv[2],
  c = await start(1280);
await c.run(`localStorage.setItem('finance-app-seen','yes'),localStorage.setItem('finance-app-sound','off')`);
await c.send('Page.reload');
await wait(700);
const pdfs = () => readdirSync(c.folder).filter(x => x.endsWith('.pdf')),
  text = f =>
    execFileSync(OUT + '/pages', [c.folder + '/' + f, OUT + '/zz', '', 'text'], { encoding: 'utf8', maxBuffer: 1e8 });
const until = async (js, ms = 40000) => {
  for (let i = 0; i < ms / 80; i++) {
    if (await (typeof js === 'function' ? js() : c.run(js))) return true;
    await wait(80);
  }
  return false;
};
const click = s => c.run(`document.querySelector(${JSON.stringify(s)}).click()`),
  sheets = () => c.run(`document.querySelectorAll('.sheet').length`),
  shown = async () => (await c.run(`document.getElementById('pages').innerText`)).replace('₹100 you earn', '');
if (part === 'a') {
  const real = await c.run('cash(worth().net)'); // what the family is worth, before it is hidden
  await c.run(`hideAmounts(true),location.hash='#report'`);
  await wait(900);
  let t = await shown();
  ok('hidden amounts are dots on the sheets', /••••/.test(t) && !/₹\d/.test(t), (t.match(/₹\d.{0,20}/) || [''])[0]);
  await click('[data-act=paper-pdf]');
  ok('the PDF is made', await until(() => pdfs().length === 1));
  await wait(900);
  let p = text(pdfs()[0]);
  ok('the PDF has the real amounts', real.length > 6 && p.includes(real) && !/••••/.test(p), p.length + ' letters');
  t = await shown();
  ok('and the screen is dots again', /••••/.test(t) && !/₹\d/.test(t));
  ok(
    'every page has its number',
    Array.from({ length: 15 }, (_, i) => `Page ${i + 2} of 16`).every(x => p.includes(x)),
  );
  ok(
    'the message stays long enough to press "Open it"',
    (await wait(3500), /Open it/.test(await c.run(`document.getElementById('toast').innerText`))),
  );
  pdfs().forEach(f => rmSync(c.folder + '/' + f));
  await click('[data-act=paper-print]');
  ok('it prints', await until(() => existsSync(c.folder + '/print.pdf')));
  await wait(1200);
  for (let i = 0; i < 100 && (await c.run('coin.hidden')) !== true; i++) await wait(100);
  await wait(600);
  p = text('print.pdf');
  ok('on paper the real amounts', real.length > 6 && p.includes(real) && !/••••/.test(p));
  t = await shown();
  ok('on the screen dots again', /••••/.test(t) && !/₹\d/.test(t));
  const n = (p.match(/pages (\d+)/) || [])[1];
  ok('the printer gets 16 pages', n === '16', n);
  await c.run(`hideAmounts(false)`);
  rmSync(c.folder + '/print.pdf');
  await c.run(
    `(()=>{const x=document.getElementById('paperpass');x.value='Müller';x.dispatchEvent(new Event('input',{bubbles:true}))})()`,
  );
  await click('[data-act=paper-pdf]');
  await wait(900);
  ok(
    'a password a PDF cannot have is refused',
    pdfs().length === 0 &&
      /letters A to Z/.test(await c.run(`document.getElementById('toast').innerText`)) &&
      (await c.run(`document.activeElement.id`)) === 'paperpass',
    await c.run(`document.getElementById('toast').innerText`),
  );
  await c.run(
    `(()=>{const x=document.getElementById('paperpass');x.value='';x.dispatchEvent(new Event('input',{bubbles:true}));document.getElementById('toast').innerHTML='';const h=webkit.messageHandlers.drashta,real=h.postMessage.bind(h);window.fake={};Object.defineProperty(h,'postMessage',{value:async m=>{const k=JSON.stringify(m);for(const [w,v] of Object.entries(fake))if(k.includes('"'+w+'"'))return v;return real(m)}});fake={where:false}})()`,
  );
  await click('[data-act=paper-pdf]');
  await wait(700);
  ok(
    'cancelled in the Save window: nothing happens',
    pdfs().length === 0 && !(await c.run(`document.getElementById('toast').innerText`)),
  );
  await c.run(`fake={where:true,pdf:false}`);
  await click('[data-act=paper-pdf]');
  await wait(700);
  ok(
    'a place that cannot be written is said',
    /could not be saved/.test(await c.run(`document.getElementById('toast').innerText`)),
  );
} else {
  await c.run(`location.hash='#report'`);
  await wait(900);
  ok('16 sheets', (await sheets()) === 16);
  await click('[data-chapter=where]');
  await wait(300);
  ok(
    'a chapter left out',
    (await sheets()) === 13 &&
      (await c.run(`document.activeElement.dataset.chapter`)) === 'where' &&
      (await c.run(`document.activeElement.getAttribute('aria-pressed')`)) === 'false',
    await sheets(),
  );
  ok(
    'the contents list follows',
    !/Where the money goes/.test(await c.run(`document.querySelector('.inside').innerText`)),
  );
  const list = await c.run(
      `[...document.querySelectorAll('.inside li')].map(l=>[l.querySelector('span').innerText,+l.querySelector('em').innerText])`,
    ),
    titles = await c.run(`[...document.querySelectorAll('.sheet')].map(s=>s.querySelector('.band h2')?.innerText)`);
  ok(
    'and every page number in it is right',
    list.every(([t, n]) => titles[n - 1] === t),
    JSON.stringify(list.map(x => x[1])),
  );
  for (const k of ['glance', 'flow', 'loans', 'worth', 'invest', 'guard', 'road', 'plan', 'method']) {
    await click(`[data-chapter=${k}]`);
    await wait(60);
  }
  ok('the last chapter stays', (await sheets()) === 2, await sheets());
  for (const k of ['glance', 'flow', 'where', 'loans', 'worth', 'invest', 'guard', 'road', 'plan']) {
    await click(`[data-chapter=${k}]`);
    await wait(60);
  }
  ok('all back', (await sheets()) === 16, await sheets());
  await click('[data-pages=one]');
  await wait(300);
  ok(
    'one page',
    (await sheets()) === 1 &&
      !(await c.run(`document.querySelectorAll('[data-chapter]').length`)) &&
      (await c.run(`document.getElementById('pagecount').innerText`)) === '1 page',
  );
  await click('[data-pages=""]');
  await wait(300);
  await c.run(
    `(()=>{const x=[...document.querySelectorAll('input')].find(i=>i.dataset.path==='who');x.focus();x.value='Asha & <i>Ravi</i>';x.dispatchEvent(new Event('input',{bubbles:true}))})()`,
  );
  await wait(500);
  ok(
    'the name stands on the cover at once',
    (await c.run(`document.querySelector('.titleblock h2').innerText`)) === 'Asha & <i>Ravi</i>' &&
      (await c.run(`document.activeElement.dataset.path`)) === 'who',
  );
  ok(
    'and is kept',
    (await c.run(`JSON.parse(localStorage.getItem('finance-app')).who`)) === 'Asha & <i>Ravi</i>' ||
      (await c.run('data.who')) === 'Asha & <i>Ravi</i>',
    await c.run('data.who'),
  );
  const swift = readFileSync(PROJECT + '/mac/Drashta.swift', 'utf8'),
    script = k => swift.match(new RegExp(`does\\(\\s*"${k}[^"]*",\\s*"\\w",\\s*"([^"]*)"`))[1];
  await c.run(`location.hash='#home'`);
  await wait(600);
  await c.run(script('Save the Money Report'));
  ok('⌘E from Home makes the PDF', await until(() => pdfs().length === 1), pdfs()[0]);
  await wait(800);
  ok('with the name in it', /Asha & <i>Ravi<\/i>/.test(text(pdfs()[0])));
  await c.run(`location.hash='#home'`);
  await wait(500);
  await c.run(script('Print the Money Report'));
  ok('⌘P from Home prints', await until(() => existsSync(c.folder + '/print.pdf')));
  await wait(900);
  await c.run(`data=emptyData(),nameOwn(data.own),pic=picture(data),known=null,render()`);
  await wait(400);
  ok(
    'nothing added yet: a clear message and a way to add',
    /nothing to put on paper yet/.test(await c.run(`document.querySelector('main').innerText`)) &&
      (await c.run(`document.querySelector('main a.primary').getAttribute('href')`)) === '#add',
  );
  await c.run(script('Save the Money Report'));
  await wait(900);
  ok('⌘E then does nothing bad', c.errors.length === 0);
}
console.log(
  bad ? 'bad ' + bad : 'all good',
  '| errors',
  JSON.stringify(c.errors.slice(0, 3)),
  '| web',
  c.requests.length,
);
c.stop();
process.exit(0);
