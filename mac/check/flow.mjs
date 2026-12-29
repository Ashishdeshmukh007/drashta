// The import journey a person would take, on the practice files.
import { readdirSync } from 'node:fs';
import { start, url, wait, PROJECT, OUT } from './app.mjs';
const c = await start(1440, 0, { empty: true });
const S = OUT;
let bad = 0;
const ok = (name, v) => {
  if (!v) bad++;
  console.log(v ? 'ok  ' : 'BAD ', name);
};
const idle = async () => {
  for (let i = 0; i < 100; i++) {
    await wait(150);
    if (!(await c.run('busy'))) return;
  }
};
const click = sel =>
  c.run(
    `(()=>{const b=document.querySelector(${JSON.stringify(sel)}); if(!b) return false; b.click(); return true})()`,
  );
await c.send('Page.navigate', { url: url + '#add' });
await wait(700);
await c.run(`localStorage.setItem('finance-app-seen','yes')`);
await c.send('Page.reload');
await wait(1000);
ok('the app starts empty', await c.run('!data.sample && !data.tx.length && !data.debts.length'));
const all = readdirSync(PROJECT + '/samples')
  .filter(f => /^\d /.test(f))
  .map(f => `${PROJECT}/samples/${f}`);
await c.files(all);
await wait(300);
await idle();
console.log(await c.run(`jobs.map(j=>j.state).join()`));
ok('the first files are in', await c.run('data.tx.length > 50'));
ok('two locked files wait for a password', await c.run(`jobs.filter(j=>j.state==='password').length===2`));
await c.shot(`${S}/f-password.png`);
await c.run(`document.querySelector('.pass input').value='wrong'; document.querySelector('.pass .primary').click()`);
await wait(200);
await idle();
ok('wrong password says so', await c.run(`main.innerText.includes('did not open it')`));
await c.run(`document.querySelector('.pass input').value='demo123'; document.querySelector('.pass .primary').click()`);
await wait(200);
await idle();
ok('one password opens both', await c.run(`jobs.every(j=>['ok','funds'].includes(j.state))`));
ok('password not saved', !(await c.run(`JSON.stringify(localStorage).includes('demo123')`)));
ok('5 accounts, 8 funds', await c.run(`data.accounts.length===5 && data.funds.length===8`));
await wait(400);
await c.shot(`${S}/f-quiz.png`);
console.log('questions', await c.run(`openQuestions().map(q=>q.id).join(' | ')`));
ok('answer a payee', (await click('[data-answer=work]')) && (await c.run(`Object.keys(data.rules).length===1`)));
await wait(200);
let guard = 0;
while ((await c.run(`openQuestions()[0]?.type==='who'`)) && guard++ < 20) {
  await click('[data-answer=other],[data-answer=otherin]');
  await wait(80);
}
ok('loan question comes', await c.run(`openQuestions()[0]?.type==='loan'`));
await c.shot(`${S}/f-loan.png`);
await click('[data-act=loan]');
ok('empty loan answer is not accepted', await c.run(`openQuestions()[0]?.type==='loan'`));
await c.run(`document.getElementById('q-left').value=100`);
await click('[data-act=loan]');
await wait(150);
ok('loan saved with months left', await c.run(`now().loans.some(d=>d.left===100 && d.balance>0)`));
guard = 0;
while ((await c.run('openQuestions().length')) && guard++ < 20) {
  await click('[data-answer=skip]');
  await wait(80);
}
ok('finish card', await c.run(`!!document.querySelector('.finish a')`));
await c.shot(`${S}/f-done.png`);
// same files again
const n = await c.run('data.tx.length');
await c.files(all.slice(0, 4));
await wait(300);
await idle();
ok(
  'same files add nothing',
  n === (await c.run('data.tx.length')) && (await c.run(`jobs.slice(-4).every(j=>j.state==='same')`)),
);
// survives reload
const before = await c.run(`JSON.stringify(now().plan)`);
await c.send('Page.reload');
await wait(1200);
ok('reload keeps everything', before === (await c.run(`JSON.stringify(now().plan)`)));
// drop event anywhere
await c.run(`location.hash='#home'`);
await wait(500);
await c.run(
  `(()=>{const d=new DataTransfer(); d.items.add(new File(['Date,Narration,Withdrawal Amt,Deposit Amt,Closing Balance\\n01/12/2026,UPI-RAMU-x,100.00,,900.00\\n02/12/2026,SALARY ACME,,5000.00,5900.00'],'mybank.csv')); d.items.add(new File(['hello'],'photo.jpg')); d.items.add(new File(['just words'],'notes.txt')); d.items.add(new File([new Uint8Array(30)],'broken.pdf')); dispatchEvent(new DragEvent('dragenter')); dispatchEvent(new DragEvent('drop',{dataTransfer:d,cancelable:true}))})()`,
);
await wait(400);
await idle();
console.log(await c.run(`location.hash+' '+jobs.map(j=>j.name+':'+j.state).join()`));
ok('unnamed bank asks which account', await c.run(`!!document.querySelector('[data-which]')`));
await click('[data-which$="|new"]');
await wait(200);
ok('new account made', await c.run('data.accounts.length===6'));
await c.shot(`${S}/f-odd.png`);
await click('[data-drop-account="5"]');
await wait(200);
ok('account removed after confirm', await c.run('data.accounts.length===5'));
// spending: change a category
await c.run(`location.hash='#spending'`);
await wait(500);
await click('[data-kind=impulse]');
await wait(200);
await c.shot(`${S}/f-open.png`);
const spend = await c.run(
  `(()=>{const s=document.querySelector('[data-rule]'); const x=data.tx[+s.dataset.rule], r=ruleKey(payee(x.t), x.v); s.value='kids'; s.dispatchEvent(new Event('change',{bubbles:true})); return data.rules[r]})()`,
);
ok('category change is remembered', spend === 'kids');
await click('[data-month="2026-10"]');
await wait(200);
ok('month picked', await c.run(`month==='2026-10' && main.innerText.includes('Oct 26:')`));
// home: afford
await c.run(`location.hash='#home'`);
await wait(500);
for (const v of [500, 60000, 250000, 5000000]) {
  await c.run(
    `wish_=document.getElementById('wish'); wish_.value=${v}; wish_.dispatchEvent(new Event('input',{bubbles:true}))`,
  );
  console.log(v, await c.run(`document.getElementById('verdict').innerText`));
}
// loans: typing
await c.run(`location.hash='#debt'`);
await wait(500);
await c.run(
  `(()=>{const i=document.querySelector('[data-path="debts.0.rate"]'); i.value=''; i.dispatchEvent(new Event('input',{bubbles:true}))})()`,
);
ok('empty interest means guess', await c.run(`data.debts[0].rate===null && now().loans[0].guessed`));
await c.run(
  `(()=>{const i=document.querySelector('[type=range]'); i.value=5000; i.dispatchEvent(new Event('input',{bubbles:true}))})()`,
);
ok('slider sets extra', await c.run('data.extra===5000'));
await click('[data-act=auto-extra]');
ok('back to automatic', await c.run('data.extra===null'));
// the page may not send anything
ok(
  'page cannot send data',
  await c.run(
    `Promise.all([fetch('https://example.com').then(()=>0,()=>1), new Promise(r=>{const i=new Image(); i.onload=()=>r(0); i.onerror=()=>r(1); i.src='https://example.com/x.png'})]).then(a=>a.every(Boolean))`,
  ),
);
// clear, then by hand
await c.run(`location.hash='#add'`);
await wait(400);
ok('clear button is there', await click('[data-act=empty]'));
await wait(400);
ok('cleared', await c.run(`data.accounts.length===0 && !data.sample && location.hash==='#add'`));
await c.run(`location.hash='#home'`);
await wait(400);
ok('empty home invites', await c.run(`main.innerText.includes('Start with one bank file')`));
await c.shot(`${S}/f-empty.png`);
for (const h of ['spending', 'debt', 'funds', 'savings', 'income', 'hustle', 'salary', 'money']) {
  await c.run(`location.hash='#${h}'`);
  await wait(250);
  if (await c.run(`/undefined|NaN/.test(main.innerText)`)) ok('empty ' + h, false);
}
await click('[data-add=incomes]');
await c.run(
  `(()=>{const t=(p,v)=>{const i=document.querySelector('[data-path="'+p+'"]'); i.value=v; i.dispatchEvent(new Event('input',{bubbles:true}))}; t('incomes.0.amount',60000); t('expenses',35000); t('saved',20000)})()`,
);
await c.run(`location.hash='#home'`);
await wait(400);
ok('typed numbers give a plan', await c.run(`now().plan.goal===25000 && now().plan.step.key==='cushion'`));
await c.shot(`${S}/f-hand.png`);
await c.run(`location.hash='#spending'`);
await wait(300);
await c.run(`document.getElementById('paste').value='Netflix 649\\nno amount here'`);
await click('[data-act=paste]');
await wait(200);
ok(
  'bad line stays in the box',
  await c.run(`document.getElementById('paste').value==='no amount here' && data.leaks.length===1`),
);
console.log(
  'dialogs',
  c.dialogs.length,
  'web requests',
  c.requests.filter(r => /^http/.test(r)),
  'errors',
  c.errors,
);
console.log(bad ? bad + ' FAILED' : 'all good');
c.stop();
process.exit(0);
