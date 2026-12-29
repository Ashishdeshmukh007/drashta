// Presses everything at random with real clicks and keys: node mac/check/robot.mjs <seed> <width> <start: family|empty|files> <seconds>
import { start, PROJECT, OUT } from './app.mjs';
import { rmSync } from 'node:fs';
const [seed, w, begin, secs] = [+process.argv[2], +process.argv[3], process.argv[4], +process.argv[5] || 45],
  P = PROJECT + '/samples/',
  S = OUT,
  wait = ms => new Promise(r => setTimeout(r, ms));
let s = seed;
const rnd = () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  },
  any = l => l[Math.floor(rnd() * l.length)];
const FILES = [
  '2 ICICI business account.xls',
  '3 SBI home account.csv',
  '5 Axis credit card.csv',
  '1 HDFC salary account (password demo123).pdf',
  'locked/ICICI business account, old Excel (password demo123).xls',
  'truth.json',
  '6 All mutual funds CAS (password demo123).pdf',
]
  .map(f => P + f)
  .concat(P + 'Payment app screenshot.png');
const c = await start(w, 0, { empty: begin !== 'family' });
await c.size(w, 860);
await c.run(`localStorage.setItem('finance-app-seen','yes'),localStorage.setItem('finance-app-sound','off')`);
await c.send('Page.reload');
await wait(900);
if (begin === 'files') {
  await c.ask('files', { paths: FILES.slice(0, 3) });
  await wait(2500);
}
let offWas = '';
const log = [],
  seen = new Set(),
  found = [];
let n = 0,
  stuck = 0;
const end = Date.now() + secs * 1000;
while (Date.now() < end) {
  const box =
    await c.run(`(()=>{const door=document.getElementById('door'), top=!door.hidden?door:[...document.querySelectorAll('dialog[open]')].at(-1)||document.body;
    const l=[...top.querySelectorAll('button,a[href],select,input:not([type=file]),textarea,label,summary,[data-only],[data-pick],.tap,rect,path,circle')].filter(e=>{const r=e.getBoundingClientRect();return r.width>3&&r.height>3&&getComputedStyle(e).visibility!=='hidden'&&!/copy|sound|hear|listen/i.test((e.textContent||'').slice(0,60)+(e.getAttribute('aria-label')||''))&&!e.closest('[data-sound],[data-copy]')});
    const good=l.filter(e=>e.matches('button,a,select,input,textarea,label,summary')); const e=(${rnd()}<.85&&good.length?good:l)[Math.floor(${rnd()}*(${rnd()}<.85&&good.length?good:l).length)]; if(!e) return null; e.scrollIntoView({block:'center',behavior:'instant'}); const r=e.getBoundingClientRect(), x=Math.max(2,Math.min(innerWidth-2,r.x+r.width/2)), y=Math.max(2,Math.min(innerHeight-2,r.y+r.height/2));
    return {x,y,name:e.tagName+' '+(e.id?'#'+e.id+' ':'')+(e.textContent||e.getAttribute('aria-label')||e.dataset.path||'').trim().replace(/\\s+/g,' ').slice(0,50),tag:e.tagName,type:e.type||'',at:location.hash,key:e.tagName+e.id+location.hash+(e.textContent||'').slice(0,30)}})()`);
  if (!box) {
    if (++stuck > 30) {
      found.push('nothing to press at ' + (await c.run('location.hash')));
      break;
    }
    await wait(150);
    continue;
  }
  stuck = 0;
  log.push(`${box.at} ${box.name}`);
  seen.add(box.key);
  await c.ask('pick', { paths: rnd() < 0.5 ? [any(FILES)] : [any(FILES), any(FILES)] });
  if (box.tag === 'SELECT')
    await c.run(
      `(()=>{const e=document.elementFromPoint(${box.x},${box.y})?.closest('select'); if(!e) return; e.selectedIndex=Math.floor(${rnd()}*e.options.length); e.dispatchEvent(new Event('input',{bubbles:true})); e.dispatchEvent(new Event('change',{bubbles:true}))})()`,
    );
  else await c.ask('click', { x: box.x, y: box.y });
  n++;
  if (['INPUT', 'TEXTAREA'].includes(box.tag) && !['checkbox', 'radio', 'range'].includes(box.type))
    for (const sign of any(['12', '0', '4500', 'Rent', '-3', '1,2', '99999999999']))
      await c.ask('key', { sign, code: 0, mods: 0 });
  const r = rnd();
  if (r < 0.05) await c.ask('key', { sign: 'z', code: 6, mods: 1048576 });
  else if (r < 0.08) await c.ask('key', { sign: 'k', code: 40, mods: 1048576 });
  else if (r < 0.13) await c.ask('key', { sign: '\u001b', code: 53, mods: 0 });
  else if (r < 0.16) await c.ask('key', { sign: '\r', code: 36, mods: 0 });
  else if (r < 0.17) {
    await c.send('Page.reload');
    await wait(500);
  }
  await wait(rnd() < 0.8 ? 40 : 350);
  if (/NaN|undefined|Infinity|\[object/.test((await c.run(`document.body.innerText`)) || '')) {
    found.push(
      'odd word on the page after: ' +
        log.slice(-3).join(' > ') +
        ' :: ' +
        (await c.run(`(document.body.innerText.match(/.{0,50}(NaN|undefined|Infinity|\\[object).{0,30}/)||[''])[0]`)),
    );
    if (found.length > 5) break;
    await c.run(`undo()`);
    await wait(200);
  }
  if (n % 6 === 0) {
    const off = await c.run(
      `(()=>{ const { plan } = now(); return selfCheck({ data, pic, plan, net: worth() }).filter(x=>!x.ok).map(x=>x.name+': '+x.text).join(' | ') })()`,
    );
    if (off && off !== offWas) found.push('sum check says ' + off + ' after: ' + log.slice(-7).join(' > '));
    offWas = off;
  }
  if (c.errors.length) {
    found.push(c.errors.splice(0).join(' ; ').slice(0, 300) + ' after: ' + log.slice(-4).join(' > '));
    if (found.length > 6) break;
  }
}
for (let i = 0; i < 100 && (await c.run('busy')); i++) await wait(150);
if (await c.run('busy')) found.push('still busy at the end');
console.log(
  `seed ${seed}, ${w} wide, ${begin}: ${n} presses, ${seen.size} different things, web requests ${c.requests.length}, problems ${found.length}`,
);
[...new Set(found)].forEach(f => console.log('  - ' + f));
c.stop();
await wait(200);
rmSync(c.folder, { recursive: true, force: true });
process.exit(0);
