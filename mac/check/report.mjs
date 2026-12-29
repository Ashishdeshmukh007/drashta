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
const { until } = c,
  click = s => c.run(`document.querySelector(${JSON.stringify(s)}).click()`),
  sheets = () => c.run(`document.querySelectorAll('.sheet').length`),
  shown = async () => (await c.run(`document.getElementById('pages').innerText`)).replace('₹100 you earn', ''),
  said = re => until(`${re}.test(document.getElementById('toast').innerText)`);
let whole; // how many pages a full report has. Paper and letters differ a little from Mac to Mac.
const full = async () => {
  await until(`document.querySelectorAll('.sheet').length>1`);
  await wait(600);
  whole = await sheets();
  ok('16 pages, one more or less', Math.abs(whole - 16) < 2, whole);
};
if (part === 'a') {
  const real = await c.run('cash(worth().net)'); // what the family is worth, before it is hidden
  await c.run(`hideAmounts(true),location.hash='#report'`);
  await full();
  let t = await shown();
  ok('hidden amounts are dots on the sheets', /••••/.test(t) && !/₹\d/.test(t), (t.match(/₹\d.{0,20}/) || [''])[0]);
  await click('[data-act=paper-pdf]');
  ok('the PDF is made', (await until(() => pdfs().length === 1)) && (await said(/Open it/)));
  await wait(4000);
  ok('the message stays long enough to press "Open it"', await said(/Open it/));
  let p = text(pdfs()[0]);
  ok('the PDF has the real amounts', real.length > 6 && p.includes(real) && !/••••/.test(p), p.length + ' letters');
  t = await shown();
  ok('and the screen is dots again', /••••/.test(t) && !/₹\d/.test(t));
  ok(
    'every page has its number',
    Array.from({ length: whole - 1 }, (_, i) => `Page ${i + 2} of ${whole}`).every(x => p.includes(x)),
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
  ok('the printer gets every page', p.includes(`pages ${whole} `), p.slice(0, 40));
  await c.run(`hideAmounts(false)`);
  rmSync(c.folder + '/print.pdf');
  await c.run(
    `(()=>{const x=document.getElementById('paperpass');x.value='Müller';x.dispatchEvent(new Event('input',{bubbles:true}))})()`,
  );
  await click('[data-act=paper-pdf]');
  ok(
    'a password a PDF cannot have is refused',
    (await said(/letters A to Z/)) && pdfs().length === 0 && (await c.run(`document.activeElement.id`)) === 'paperpass',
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
  ok('a place that cannot be written is said', await said(/could not be saved/));
} else {
  await c.run(`location.hash='#report'`);
  await full();
  const other = `DRASHTA.letter=!DRASHTA.letter,fillPaper()`; // A4, or the shorter American paper
  await c.run(other);
  const least = await c.run(
    `(()=>{const last={};document.querySelectorAll('.sheet[data-part]').forEach(s=>last[s.dataset.part]=s.querySelector('.body'));return Math.min(...Object.values(last).map(b=>(b.lastElementChild.offsetTop+b.lastElementChild.offsetHeight)/b.clientHeight))})()`,
  );
  ok(
    'on the other paper no chapter ends with an almost empty page',
    least > 0.33 && Math.abs((await sheets()) - 16) < 2,
    least,
  );
  await c.run(other);
  await click('[data-chapter=where]');
  await wait(300);
  ok(
    'a chapter left out',
    [2, 3, 4].includes(whole - (await sheets())) &&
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
  ok('all back', (await sheets()) === whole, await sheets());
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
  ok('⌘E from Home makes the PDF', (await until(() => pdfs().length === 1)) && (await said(/Open it/)), pdfs()[0]);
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
