// The PDF asked for the very moment the report opens, and what stands on each page: node mac/check/pdf.mjs <how many times>
import { start, OUT } from './app.mjs';
import { readdirSync, rmSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const wait = ms => new Promise(r => setTimeout(r, ms)),
  c = await start(1280);
await c.run(`localStorage.setItem('finance-app-seen','yes'),localStorage.setItem('finance-app-sound','off')`);
await c.send('Page.reload');
await wait(500);
for (let i = 0; i < 200 && !(await c.run(`document.getElementById('door').hidden`)); i++) await wait(50);
const pdfs = () => readdirSync(c.folder).filter(x => x.endsWith('.pdf'));
let bad = 0;
const times = [];
for (let n = 0; n < +process.argv[2]; n++) {
  await c.run(`location.hash='#home'`);
  await wait(300);
  const t = Date.now();
  await c.run(
    n % 2
      ? `location.hash='#report';new Promise(r=>addEventListener('hashchange',()=>{document.querySelector('[data-act=paper-pdf]').click();r(1)},{once:true}))`
      : `location.hash='#report'`,
  );
  if (!(n % 2)) {
    for (
      let i = 0;
      i < 100 &&
      !(await c.run(`(()=>{const b=document.querySelector('[data-act=paper-pdf]');b?.click();return !!b})()`));
      i++
    )
      await wait(5);
  }
  let f;
  for (let i = 0; i < 600 && !(f = pdfs()[0]); i++) await wait(50);
  const took = Date.now() - t;
  if (!f) {
    bad++;
    console.log('BAD no file after', took, 'ms', await c.run(`document.getElementById('toast').textContent`));
    continue;
  }
  for (let i = 0, was = -1; i < 100; i++) {
    const s = statSync(c.folder + '/' + f).size;
    if (s === was && s > 0) break;
    was = s;
    await wait(120);
  }
  const text = execFileSync(OUT + '/pages', [c.folder + '/' + f, `${OUT}/q`, '', 'text'], {
    encoding: 'utf8',
    maxBuffer: 1e8,
  })
    .split('--- ')
    .slice(1)
    .map(p => p.length);
  if (text.length !== (await c.run(`document.querySelectorAll('.sheet').length`)) || Math.min(...text) < 400) {
    bad++;
    console.log('BAD thin', JSON.stringify(text));
  }
  times.push(took);
  rmSync(c.folder + '/' + f);
  await wait(300);
}
console.log('times', times.join(' '), 'bad', bad, c.errors);
c.stop();
process.exit(0);
