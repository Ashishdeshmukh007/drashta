// Random people on every screen: broken words, amounts that stick out of their card, totals that do not add up. node mac/check/everyone.mjs <seed> <seconds> <width>
import { start, wait } from './app.mjs';
import { crowd } from './crowd.mjs';
const [seed = '1', secs = '25', wide = '1280'] = process.argv.slice(2);
const c = await start(+wide);
await c.run(`localStorage.setItem('finance-app-seen','yes'),localStorage.setItem('finance-app-sound','off')`);
await c.send('Page.reload');
await wait(600);
await c.run(crowd(seed));
await c.run(String.raw`document.head.insertAdjacentHTML('beforeend','<style>*,*::before,*::after{animation:none!important;transition:none!important}</style>');
window.num=t=>{const x=t.replace(/[^\d.−]/g,'');return /\d/.test(x)?(x[0]==='−'?-1:1)*Math.round(+x.replace(/−/g,'')*100):0};
window.lookAt=h=>{live(someone());const bad=[];render();
 {const say=(k,x)=>bad.push(h+' '+k+': '+x),t=main.innerText;
  const w=t.match(/.{0,30}(undefined|NaN|Infinity|\bnull\b|\[object).{0,30}/);if(w)say('word',w[0]);
  const minus=t.match(/.{0,20}([₹$€£¥][ ]?-\d|(^|\s)-\d+([.,]\d+)?( months| years|%)).{0,12}/m);if(minus)say('minus',minus[0]);
  if(document.documentElement.scrollWidth>innerWidth+1)say('page wider than the window',document.documentElement.scrollWidth+' of '+innerWidth);
  const out=[...main.querySelectorAll('.card')].flatMap(card=>{const edge=card.getBoundingClientRect().right+1;return [...card.querySelectorAll('*')].filter(e=>e.childElementCount===0&&e.textContent.trim()&&!e.closest('svg,.chart,.scroll,.bars,select,textarea,.card .card')&&e.getBoundingClientRect().right>edge&&e.getBoundingClientRect().width>0)});if(out.length)say('sticks out',out[0].tagName+'.'+out[0].className+' '+out[0].textContent.trim().slice(0,40));
  const torn=[...main.querySelectorAll('*')].find(e=>{if(e.childElementCount||e.closest('svg,select,textarea,.scroll'))return false;const x=e.textContent.trim();if(x.length<4||!/^[^a-z\s]*\d[^a-z\s]*$/i.test(x))return false;const r=document.createRange();r.selectNodeContents(e);return new Set([...r.getClientRects()].map(q=>Math.round(q.top/6))).size>1});if(torn)say('amount on two lines',torn.tagName+'.'+torn.className+' '+torn.textContent.trim());
  main.querySelectorAll('table').forEach(tb=>{const f=tb.tFoot?.rows[0];if(!f)return;[...f.cells].forEach((cell,k)=>{const said=cell.textContent;if(!k||!/\d/.test(said)||/%/.test(said))return;const rows=[...tb.tBodies[0].rows].filter(r=>!r.matches('.subtotal,.grouprow')),is=rows.reduce((a,r)=>a+num(r.cells[k]?.textContent||''),0),gap=Math.abs(is-num(said));if(gap>(/\.\d\d/.test(said)?0:rows.length*50+50))say('sum',(tb.tHead?.rows[0].cells[k]?.textContent||k)+' '+is/100+' is shown as '+said)})})}
 const off=selfCheck({data,pic,plan:now().plan,net:worth()}).filter(x=>!x.ok);if(off.length)bad.push('self-check '+off.map(x=>x.name+': '+x.text).join(' | '));
 return bad};0`);
const t0 = Date.now(),
  pages = (await c.run(`Object.keys(PAGES).join()`)).split(',').filter(h => h !== '#report');
let runs = 0;
const seen = new Map(); // people.mjs looks at the report
while (Date.now() - t0 < secs * 1000) {
  const h = pages[Math.floor(runs / 25) % pages.length];
  if (runs % 25 === 0) {
    await c.run(`location.hash='${h}'`);
    await wait(60);
  }
  const r = await c.run(
    `(()=>{const at=S;try{return {bad:lookAt(shownPage),at}}catch(e){return {bad:['stopped on '+location.hash+' '+e.message+' '+(e.stack||'').split('\\n').slice(0,3).join(' ')],at}}})()`,
  );
  runs++;
  (r?.bad || ['no answer']).forEach(b => {
    const k = b.replace(/[\d.,]+/g, '#').slice(0, 44);
    if (!seen.has(k)) seen.set(k, b + ' @' + r?.at);
  });
}
console.log(`seed ${seed}, ${wide} wide: ${runs} people on ${pages.length} screens, problems ${seen.size}`);
[...seen.values()].slice(0, 24).forEach(x => console.log('  ', x));
console.log('  errors', JSON.stringify(c.errors.slice(0, 3)), 'web', c.requests.length);
c.stop();
process.exit(0);
