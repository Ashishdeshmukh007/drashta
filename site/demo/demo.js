// Only in the live demo on the website: a bar on top that says what this is and where the real app lives, and a shorter welcome.
// The rest of this page is exactly the app in src/, with the invented family from samples/family.js.
document.documentElement.style.setProperty('--strip', '46px');
const bar = document.createElement('div');
bar.className = 'demobar noprint';
bar.innerHTML = `<style>
  .demobar { position:fixed; inset:0 0 auto; z-index:6; height:46px; box-sizing:border-box; display:flex; align-items:center; gap:10px; padding:0 14px 0 18px; background:#14224a; color:#fff; font-weight:500; }
  .demobar span { flex:1; min-width:0; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .demobar a { flex:none; padding:5px 13px; border-radius:99px; color:#fff; text-decoration:none; font-weight:600; border:1px solid rgba(255,255,255,.4); }
  .demobar a.get { background:#ffb51f; border-color:#ffb51f; color:#14224a; }
  .demobar a:focus-visible { outline:3px solid #fff; outline-offset:2px; }
  #welcome .dots { display:none; }
  @media (max-width:640px) { .demobar { padding:0 8px 0 12px; gap:6px; } .demobar i { display:none; } .demobar a { padding:5px 10px; } }
</style>
<span>Live demo<i style="font-style:normal">. The family is invented, and a file you open here stays in your browser.</i></span>
<a class="get" href="../">Get the Mac app</a><a href="https://github.com/Ashishdeshmukh007/drashta">GitHub</a>`;
document.body.prepend(bar);
// The welcome asks only for the currency here. One click, and the page you came for is open.
box.addEventListener(
  'click',
  e => {
    if (!e.target.closest('[data-w=next]')) return;
    e.stopImmediatePropagation();
    box.close();
  },
  true,
);
