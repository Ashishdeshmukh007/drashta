// Random people, some with far too much and some with almost nothing: does every report still fit its sheets? node mac/check/people.mjs <seed> <seconds>
import { start } from './app.mjs';
import { crowd } from './crowd.mjs';
const [seed = '1', secs = '25'] = process.argv.slice(2),
  wait = ms => new Promise(r => setTimeout(r, ms));
const c = await start(1280);
await c.run(`localStorage.setItem('finance-app-seen','yes'),localStorage.setItem('finance-app-sound','off')`);
await c.send('Page.reload');
await wait(600);
await c.run(`location.hash='#report'`);
await wait(500);
await c.run(crowd(seed));
await c.run(`window.tryOne=()=>{const s=someone();onePage=rnd(6)===0;leftOut.clear();if(rnd(5)===0)Object.keys(CHAPTERS).forEach(k=>rnd(2)&&leftOut.add(k));if(leftOut.size===Object.keys(CHAPTERS).length)leftOut.clear();live(s);render();
 const sheets=[...document.querySelectorAll('.sheet')],bad=[];if(!sheets.length&&!nothingYet())bad.push('no sheet');
 sheets.forEach((x,i)=>{const b=x.querySelector('.body');if(!b)return;const box=x.getBoundingClientRect(),l=b.lastElementChild;if(!l)bad.push('empty sheet '+(i+1)+' '+x.dataset.part);else if(l.offsetTop+l.offsetHeight>b.clientHeight+1)bad.push('too tall '+(i+1)+' '+x.dataset.part+' '+Math.round((l.offsetTop+l.offsetHeight)/b.clientHeight*100)+'% '+l.className+' '+(l.querySelector('h3')?.textContent||''));
  const wide=[...x.querySelectorAll('.body *, .band *')].filter(e=>!e.closest('.art')&&!e.closest('svg')&&e.getBoundingClientRect().right>box.right-50);if(wide.length)bad.push('too wide '+(i+1)+' '+x.dataset.part+' '+wide[0].tagName+'.'+wide[0].className+' '+wide[0].textContent.slice(0,40))});
 const t=document.getElementById('pages')?.innerText||'',w=t.match(/.{0,25}(undefined|NaN|Infinity|null|\\[object).{0,25}/);if(w)bad.push('word '+w[0]);const minus=t.match(/.{0,20}[₹$€£¥][ ]?-.{0,12}/);if(minus)bad.push('minus '+minus[0]);
 const shares=[...document.querySelectorAll('.sheet table')].flatMap(tb=>{const f=tb.tFoot?.rows[0];if(!f||/^(One by one)/.test(tb.closest('.piece')?.querySelector('h3')?.textContent||'')||tb.classList.contains('long')&&/continued/.test(tb.closest('.piece')?.querySelector('h3')?.textContent||''))return[];const k=[...f.cells].findIndex(z=>z.textContent==='100%');if(k<0)return[];const s=[...tb.tBodies[0].rows].reduce((a,r)=>a+(parseFloat(r.cells[k].textContent)||0),0);return s===100?[]:['shares '+s]});
 // Like a reader with a calculator: every column with a total is added up from what is printed, also over a page break.
 const books=new Map(),num=t=>{const x=t.replace(/[^\\d.−–]/g,'');return /\\d/.test(x)?(x[0]==='−'?-1:1)*Math.round(+x.replace(/[−–]/g,'')*100):0};
 document.querySelectorAll('.sheet .piece, .sheet .ringrow').forEach(p=>[...p.querySelectorAll('table')].forEach((t,i)=>{const h=(p.querySelector('h3')?.textContent||'kinds').replace(/, continued/g,'')+' '+i,b=books.get(h)||{rows:[],foot:null,head:t.tHead?.rows[0]};b.rows.push(...t.tBodies[0].rows);if(t.tFoot)b.foot=t.tFoot.rows[0];books.set(h,b)}));
 const sums=[...books].flatMap(([h,b])=>b.foot?[...b.foot.cells].flatMap((f,k)=>{const said=f.textContent;if(!k||!/\\d/.test(said)||/%/.test(said))return[];const is=b.rows.reduce((a,r)=>a+num(r.cells[k]?.textContent||''),0);return is===num(said)?[]:['sum '+h+' / '+b.head.cells[k].textContent+': '+is/100+' is printed as '+said]}):[]);
 return {n:sheets.length,bad:[...bad,...shares,...sums],code:s.code}};0`);
const t0 = Date.now();
let runs = 0,
  pages = 0,
  most = 0;
const seen = new Map();
while (Date.now() - t0 < secs * 1000) {
  const r = await c.run(
    `(()=>{const at=S;try{return {...tryOne(),at}}catch(e){return {n:0,bad:['stopped '+e.message+' '+(e.stack||'').split('\\n').slice(0,3).join(' ')],at}}})()`,
  );
  runs++;
  pages += r?.n || 0;
  most = Math.max(most, r?.n || 0);
  (r?.bad || ['no answer']).forEach(b => {
    const k = b.replace(/\d+/g, '#').slice(0, 60);
    if (!seen.has(k)) seen.set(k, b + ' @' + r?.at);
  });
}
console.log(`seed ${seed}: ${runs} people, ${pages} sheets, the longest report ${most}, problems ${seen.size}`);
[...seen.values()].slice(0, 14).forEach(x => console.log('  ', x));
console.log('  errors', JSON.stringify(c.errors.slice(0, 3)), 'web', c.requests.length);
c.stop();
process.exit(0);
