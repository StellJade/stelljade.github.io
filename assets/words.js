/* 单词卡片 + 每日复习（间隔重复）。词库在 content/words.md，学习进度存在本机浏览器 / App 里 */
(function () {
  const INT = [0, 1, 2, 4, 7, 15, 30, 60];     // 第 n 级：隔几天再复习
  const MASTER = 5;                            // 到第 5 级（15 天）算记牢
  const esc = MD.esc;
  let ctx = null, st = null, decks = null, by = {}, sess = null, keyFn = null, audio = null;

  /* ---------- 日期、进度存取 ---------- */
  const dayNo = (t) => { t = t || Date.now(); return Math.floor((t - new Date(t).getTimezoneOffset() * 60000) / 86400000); };
  function load() {
    st = Object.assign({ p: {}, log: {}, nw: {}, per: 20, off: [], mine: [], mode: 'card', extra: null }, ctx.store.get('words') || {});
    return st;
  }
  function save() { ctx.store.set('words', st); }
  const keyOf = w => w.trim().toLowerCase();

  /* ---------- 词库 ---------- */
  function parseWords(text) {
    const out = [];
    let cur = null;
    text.replace(/\r\n?/g, '\n').split('\n').forEach(l => {
      const h = l.match(/^##\s+(.+?)\s*$/);
      if (h) { cur = { name: h[1], words: [] }; out.push(cur); return; }
      if (!cur || !l.includes('|') || /^\s*[>#]/.test(l)) return;
      const c = l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(x => x.trim());
      if (!c[0] || c[0] === '单词' || /^:?-+:?$/.test(c[0])) return;
      cur.words.push({ w: c[0], ipa: c[1] || '', m: c[2] || '', ex: c[3] || '', zh: c[4] || '' });
    });
    return out.filter(d => d.words.length);
  }
  async function ready(c) {
    ctx = c;
    load();
    const base = parseWords(await ctx.getText('content/words.md'));
    decks = base.concat([{ name: '我的生词', mine: true, words: st.mine }]);
    by = {};
    decks.forEach(d => d.words.forEach(x => { const k = keyOf(x.w); if (!by[k]) by[k] = { k, x, deck: d }; }));
  }

  /* ---------- 今天要学什么 ---------- */
  function plan() {
    const t = dayNo(), items = Object.values(by);
    const due = items.filter(i => st.p[i.k] && st.p[i.k].d <= t).sort((a, b) => st.p[a.k].d - st.p[b.k].d);
    const limit = st.per + (st.extra && st.extra.day === t ? st.extra.n : 0);
    const left = Math.max(0, limit - (st.nw[t] || 0));
    const pool = items.filter(i => !st.p[i.k] && !st.off.includes(i.deck.name));
    pool.sort((a, b) => (b.deck.mine ? 1 : 0) - (a.deck.mine ? 1 : 0));      // 自己加的生词优先
    return { due, fresh: pool.slice(0, left), pool };
  }
  function streak() {
    let t = dayNo(), n = 0;
    if (!st.log[t]) t--;                        // 今天还没学，不算断
    while (st.log[t]) { n++; t--; }
    return n;
  }
  const mastered = () => Object.keys(by).filter(k => st.p[k] && st.p[k].b >= MASTER).length;
  const learned = () => Object.keys(by).filter(k => st.p[k]).length;

  /* ---------- 评分：again 不认识 / hard 模糊 / good 认识 ---------- */
  function nextOf(p, r) {
    const b = p ? p.b : 0;
    if (r === 'again') return { b: 0, gap: 0 };
    if (r === 'hard') return { b: Math.max(1, b - 1), gap: 1 };
    const nb = Math.min(INT.length - 1, b + 1);
    return { b: nb, gap: INT[nb] };
  }
  function rate(item, r) {
    const t = dayNo(), p = st.p[item.k], n = nextOf(p, r);
    if (!p) st.nw[t] = (st.nw[t] || 0) + 1;
    st.p[item.k] = { b: n.b, d: t + n.gap, t: Date.now() };
    if (r !== 'again') st.log[t] = (st.log[t] || 0) + 1;
    save();
  }
  const gapText = g => g === 0 ? '马上再来' : g === 1 ? '明天' : `${g} 天后`;

  /* ---------- 发音：优先用系统自带英文语音，没有就用有道词典的在线发音 ---------- */
  function speak(w) {
    const syn = window.speechSynthesis;
    const vs = syn ? syn.getVoices().filter(v => /^en/i.test(v.lang)) : [];
    if (vs.length) {
      const u = new SpeechSynthesisUtterance(w);
      u.voice = vs.find(v => /en[-_]GB/i.test(v.lang)) || vs[0];
      u.lang = u.voice.lang; u.rate = 0.9;
      syn.cancel(); syn.speak(u);
      return;
    }
    if (audio) audio.pause();
    audio = new Audio('https://dict.youdao.com/dictvoice?type=1&audio=' + encodeURIComponent(w));
    audio.play().catch(() => toast('发音没加载出来，检查一下网络'));
  }
  function toast(msg) {
    let el = document.getElementById('w-toast');
    if (!el) { el = document.createElement('div'); el.id = 'w-toast'; document.body.appendChild(el); }
    el.textContent = msg; el.className = 'show';
    clearTimeout(el._t); el._t = setTimeout(() => { el.className = ''; }, 2200);
  }
  const spk = w => `<button class="w-spk" data-spk="${esc(w)}" aria-label="发音：${esc(w)}" title="发音"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/></svg></button>`;

  /* ---------- 单词首页 ---------- */
  function pageHome() {
    const el = ctx.app, pl = plan(), t = dayNo(), total = pl.due.length + pl.fresh.length;
    const week = Array.from({ length: 7 }, (_, i) => t - 6 + i);
    const mx = Math.max(1, ...week.map(d => st.log[d] || 0));
    const wd = d => '日一二三四五六'[new Date(d * 86400000).getUTCDay()];
    el.innerHTML = `
      <div class="page-head"><h1>雅思单词</h1><span class="grow"></span>${ctx.editBtn('words.md', '编辑词库')}</div>
      <div class="card w-today">
        <div class="w-num"><b>${total}</b><span>今天还要学</span></div>
        <div class="w-det"><span>复习 <b>${pl.due.length}</b></span><span>新词 <b>${pl.fresh.length}</b></span><span>已完成 <b>${st.log[t] || 0}</b></span><span>连续 <b>${streak()}</b> 天</span></div>
        <div class="w-act">${total ? '<a class="btn primary w-go" href="#/w/go">开始学习</a>'
        : `<span class="w-ok">今天的任务完成了 ✓</span>${pl.pool.length ? '<button class="btn" data-w="more">再学 10 个新词</button>' : ''}`}</div>
      </div>
      <div class="w-row">
        <div class="card w-set"><h3>学习方式</h3>
          <div class="seg" role="group"><a href="#" data-mode="card" class="${st.mode === 'card' ? 'on' : ''}">认词：看英文想中文</a><a href="#" data-mode="spell" class="${st.mode === 'spell' ? 'on' : ''}">拼写：看中文写英文</a></div>
          <label class="w-per">每天新词 <select data-w="per">${[5, 10, 20, 30, 50].map(n => `<option ${n === st.per ? 'selected' : ''}>${n}</option>`).join('')}</select> 个</label></div>
        <div class="card w-week"><h3>最近 7 天</h3><div class="w-bars">${week.map(d => { const n = st.log[d] || 0; return `<div><span>${n || ''}</span><i style="height:${n ? Math.max(6, n / mx * 52) : 3}px" class="${n ? 'has' : ''}"></i><em>${d === t ? '今' : wd(d)}</em></div>`; }).join('')}</div></div>
      </div>
      <h2 class="w-h2">词库 <span class="muted">共 ${Object.keys(by).length} 个 · 学过 ${learned()} · 记牢 ${mastered()}</span></h2>
      <div class="w-decks">${decks.map((d, i) => {
        const n = d.words.length, s = d.words.filter(x => st.p[keyOf(x.w)]).length, off = st.off.includes(d.name);
        return `<div class="card w-deck${off ? ' off' : ''}"><a href="#/w/d/${i}"><b>${esc(d.name)}</b><span class="muted">${n ? `${s} / ${n}` : '还没有'}</span></a>
          <div class="w-line"><i style="width:${n ? s / n * 100 : 0}%"></i></div>
          ${d.mine ? '' : `<label><input type="checkbox" data-deck="${esc(d.name)}" ${off ? '' : 'checked'}> 学这组新词</label>`}</div>`;
      }).join('')}</div>
      <div class="w-row">
        <form class="card w-add" id="w-add"><h3>加生词</h3>
          <input name="w" placeholder="单词或词组" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="60" required>
          <input name="m" placeholder="中文意思" autocomplete="off" maxlength="80" required>
          <input name="ex" placeholder="例句（可以不填）" autocomplete="off" maxlength="200">
          <button class="btn primary">加进「我的生词」</button></form>
        <div class="card w-bak"><h3>换设备、备份进度</h3>
          <p>进度和生词只存在这台设备里，网页和 App 也是分开的。要搬过去：这边点「复制」，那边粘贴后点「合并」。</p>
          <textarea id="w-io" rows="3" placeholder="把另一台设备复制的内容粘贴到这里" spellcheck="false"></textarea>
          <div class="w-bt"><button class="btn" data-w="copy">复制我的进度</button><button class="btn" data-w="merge">合并粘贴的进度</button></div></div>
      </div>`;
    window.scrollTo(0, 0);
  }

  /* ---------- 词表 ---------- */
  function pageDeck(i) {
    const d = decks[i];
    if (!d) return pageHome();
    const t = dayNo();
    const chip = k => { const p = st.p[k]; if (!p) return '<span class="chip">没学</span>'; if (p.b >= MASTER) return '<span class="chip lv1">记牢</span>'; return `<span class="chip lv2">${p.d <= t ? '今天复习' : gapText(p.d - t)}</span>`; };
    ctx.app.innerHTML = `<div class="page-head"><a class="btn" href="#/w">← 单词</a><h1>${esc(d.name)}</h1><span class="grow"></span><button class="btn" data-w="mask">遮住中文</button></div>
      <div class="w-list" id="w-list">${d.words.map((x, j) => `<div class="card w-item"><div class="w-hd"><b lang="en">${esc(x.w)}</b><span class="ipa">${esc(x.ipa)}</span>${spk(x.w)}<span class="grow"></span>${chip(keyOf(x.w))}${d.mine ? `<button class="w-del" data-del="${j}" aria-label="删除 ${esc(x.w)}">删除</button>` : ''}</div>
        <p class="m">${esc(x.m)}</p>${x.ex ? `<p class="ex" lang="en">${esc(x.ex)}</p>` : ''}${x.zh ? `<p class="zh">${esc(x.zh)}</p>` : ''}</div>`).join('') || '<div class="empty">还没有生词，回上一页的「加生词」里加。</div>'}</div>`;
    window.scrollTo(0, 0);
  }

  /* ---------- 学习 ---------- */
  function startSession() {
    const pl = plan();
    sess = { q: pl.due.concat(pl.fresh), done: 0, open: false, last: null, typed: '' };
    keyFn = e => {
      if (!sess || !sess.q.length || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target.closest && e.target.closest('input, textarea, select, button, a')) return;
      if (!sess.open) { if (st.mode === 'card' && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); sess.open = true; draw(); } }
      else if (st.mode === 'spell' && keyOf(sess.typed) !== sess.q[0].k) { if ('123 '.includes(e.key) || e.key === 'Enter') { e.preventDefault(); answer('again'); } }   // 拼错了只能重来
      else if (e.key === '1') answer('again');
      else if (e.key === '2') answer('hard');
      else if (e.key === '3' || e.key === ' ' || e.key === 'Enter') { e.preventDefault(); answer('good'); }
    };
    document.addEventListener('keydown', keyFn);
    draw();
  }
  function mark(ex, w) {                         // 例句里把这个词标出来（词尾变化也认）
    const stem = w.length > 5 ? w.slice(0, -1) : w;
    const re = new RegExp('(' + stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "[a-z]*)", 'i');
    const m = ex.match(re);
    return m ? esc(ex.slice(0, m.index)) + '<mark>' + esc(m[0]) + '</mark>' + esc(ex.slice(m.index + m[0].length)) : esc(ex);
  }
  function draw() {
    const el = ctx.app;
    if (!sess.q.length) {
      const pl = plan();
      el.innerHTML = `<div class="card w-end"><div class="big">✓</div><h1>今天的单词学完了</h1>
        <p class="muted">今天完成 ${st.log[dayNo()] || 0} 个，已经连续 ${streak()} 天。</p>
        <div class="w-bt"><a class="btn primary" href="#/w">回单词首页</a>${pl.pool.length ? '<button class="btn" data-w="more">再学 10 个新词</button>' : ''}${sess.last ? '<button class="btn" data-w="undo">撤销上一个</button>' : ''}</div></div>`;
      window.scrollTo(0, 0);
      return;
    }
    const it = sess.q[0], x = it.x, p = st.p[it.k], spell = st.mode === 'spell';
    const pct = sess.done / (sess.done + sess.q.length) * 100;
    const right = spell && sess.open && keyOf(sess.typed) === it.k;
    const front = spell
      ? `<div class="w-mean big">${esc(x.m)}</div>${sess.open ? '' : `<form id="w-sp"><input id="w-in" lang="en" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="写出英文" enterkeyhint="done"><button class="btn primary">检查</button></form><button class="btn w-link" data-w="giveup">想不起来，看答案</button>`}`
      : `<div class="w-word" lang="en">${esc(x.w)}</div><div class="w-ipa"><span class="ipa">${esc(x.ipa)}</span>${spk(x.w)}</div>`;
    const back = !sess.open ? '' : `<div class="w-back">
        ${spell ? `<div class="w-res ${right ? 'ok' : 'no'}">${right ? '拼对了' : sess.typed ? `你写的：<s>${esc(sess.typed)}</s>` : '记一下这个词'}</div><div class="w-word" lang="en">${esc(x.w)}</div><div class="w-ipa"><span class="ipa">${esc(x.ipa)}</span>${spk(x.w)}</div>` : `<div class="w-mean">${esc(x.m)}</div>`}
        ${x.ex ? `<p class="ex" lang="en">${mark(x.ex, x.w)}</p>` : ''}${x.zh ? `<p class="zh">${esc(x.zh)}</p>` : ''}</div>`;
    const rb = (r, t) => `<button class="w-r ${r}" data-r="${r}"><b>${t}</b><span>${gapText(nextOf(p, r).gap)}</span></button>`;
    const btns = !sess.open ? (spell ? '' : '<button class="btn primary w-flip" data-w="flip">看意思</button>')
      : spell && !right ? `<div class="w-rs one">${rb('again', '记住了，等下再考我')}</div>`
        : `<div class="w-rs">${rb('again', '不认识')}${rb('hard', '模糊')}${rb('good', '认识')}</div>`;
    el.innerHTML = `<div class="w-sess"><div class="w-top"><a class="btn" href="#/w">退出</a><div class="w-line"><i style="width:${pct}%"></i></div><span class="muted">剩 ${sess.q.length}</span></div>
      <div class="card w-card"><div class="w-tag"><span class="chip">${esc(it.deck.name)}</span><span class="chip ${p ? 'lv2' : 'lv1'}">${p ? '复习' : '新词'}</span></div>${front}${back}</div>
      <div class="w-foot">${btns}</div>${sess.last ? '<button class="btn w-link" data-w="undo">撤销上一个</button>' : ''}</div>`;
    window.scrollTo(0, 0);
    if (spell && !sess.open) { const inp = document.getElementById('w-in'); if (inp) inp.focus(); }
  }
  function answer(r) {
    const it = sess.q[0];
    sess.last = { st: JSON.stringify(st), q: sess.q.slice(), done: sess.done };
    rate(it, r);
    sess.q.shift();
    if (r === 'again') sess.q.splice(Math.min(4, sess.q.length), 0, it);     // 隔几个词再出现
    else sess.done++;
    sess.open = false; sess.typed = '';
    draw();
  }

  /* ---------- 备份合并 ---------- */
  function merge(text) {
    let o;
    try { o = JSON.parse(text); } catch (e) { return '这段内容不完整，重新复制一次再试'; }
    if (!o || o.app !== 'tothetop-words' || typeof o.p !== 'object') return '这不是单词进度，重新复制一次再试';
    let n = 0;
    Object.keys(o.p || {}).forEach(k => {
      const a = o.p[k], b = st.p[k];
      if (!a || !Number.isFinite(a.b) || !Number.isFinite(a.d)) return;
      if (!b || (a.t || 0) > (b.t || 0)) { st.p[k] = { b: Math.max(0, Math.min(INT.length - 1, Math.floor(a.b))), d: Math.floor(a.d), t: Number(a.t) || 0 }; n++; }
    });
    ['log', 'nw'].forEach(f => Object.keys(o[f] || {}).forEach(d => { const v = Number(o[f][d]); if (/^\d+$/.test(d) && v > 0) st[f][d] = Math.max(st[f][d] || 0, v); }));
    (Array.isArray(o.mine) ? o.mine : []).forEach(x => {
      if (x && typeof x.w === 'string' && x.w.trim() && !st.mine.some(y => keyOf(y.w) === keyOf(x.w))) { st.mine.push({ w: x.w, ipa: String(x.ipa || ''), m: String(x.m || ''), ex: String(x.ex || ''), zh: String(x.zh || '') }); n++; }
    });
    save();
    return `合并好了，更新了 ${n} 条`;
  }

  /* ---------- 事件（只绑一次） ---------- */
  let wired = false;
  function wire() {
    if (wired) return;
    wired = true;
    const el = ctx.app;
    el.addEventListener('click', async e => {
      const s = e.target.closest('[data-spk]');
      if (s) { e.preventDefault(); return speak(s.dataset.spk); }
      const md = e.target.closest('[data-mode]');
      if (md) { e.preventDefault(); st.mode = md.dataset.mode; save(); return pageHome(); }
      const r = e.target.closest('[data-r]');
      if (r && sess) return answer(r.dataset.r);
      const del = e.target.closest('[data-del]');
      if (del) {
        const x = st.mine[+del.dataset.del];
        if (x && confirm(`删除「${x.w}」和它的学习进度？`)) { st.mine.splice(+del.dataset.del, 1); const k = keyOf(x.w); await refresh(); if (!by[k]) { delete st.p[k]; save(); } pageDeck(decks.length - 1); }
        return;
      }
      const b = e.target.closest('button[data-w]');
      if (!b) return;
      const a = b.dataset.w;
      if (a === 'flip') { sess.open = true; draw(); }
      else if (a === 'giveup') { sess.open = true; sess.typed = ''; draw(); }
      else if (a === 'undo' && sess && sess.last) { st = JSON.parse(sess.last.st); save(); sess.q = sess.last.q; sess.done = sess.last.done; sess.last = null; sess.open = false; sess.typed = ''; draw(); }
      else if (a === 'more') {
        const t = dayNo(), used = st.nw[t] || 0;
        st.extra = { day: t, n: Math.max(0, used - st.per) + 10 };
        save();
        if (location.hash === '#/w/go') { leave(); startSession(); } else location.hash = '#/w/go';
      }
      else if (a === 'mask') { const on = document.getElementById('w-list').classList.toggle('mask'); b.textContent = on ? '显示中文' : '遮住中文'; }
      else if (a === 'copy') {
        const io = document.getElementById('w-io');
        io.value = JSON.stringify({ app: 'tothetop-words', p: st.p, log: st.log, nw: st.nw, mine: st.mine });
        io.select();
        let ok = false;
        try { await navigator.clipboard.writeText(io.value); ok = true; } catch (err) { try { ok = document.execCommand('copy'); } catch (e2) { } }
        toast(ok ? '已复制，发到另一台设备粘贴' : '没能自动复制，请手动全选框里的内容复制');
      }
      else if (a === 'merge') {
        const v = document.getElementById('w-io').value.trim();
        if (!v) return toast('先把内容粘贴到框里');
        const m = merge(v); await refresh(); pageHome(); toast(m);
      }
    });
    el.addEventListener('click', e => { const w = e.target.closest('.w-item'); if (w && w.parentElement.classList.contains('mask') && !e.target.closest('button')) w.classList.toggle('peek'); });
    el.addEventListener('change', e => {
      if (e.target.matches('select[data-w=per]')) { st.per = +e.target.value; save(); pageHome(); }
      else if (e.target.matches('[data-deck]')) { const n = e.target.dataset.deck; st.off = st.off.filter(x => x !== n); if (!e.target.checked) st.off.push(n); save(); const y = window.scrollY; pageHome(); window.scrollTo(0, y); }
    });
    el.addEventListener('submit', async e => {
      if (e.target.id === 'w-sp') { e.preventDefault(); const v = document.getElementById('w-in').value.trim(); if (!v) return; sess.typed = v; sess.open = true; draw(); }
      else if (e.target.id === 'w-add') {
        e.preventDefault();
        const f = new FormData(e.target), w = f.get('w').trim(), m = f.get('m').trim(), ex = f.get('ex').trim();
        if (!w || !m) return;
        if (by[keyOf(w)]) return toast(`「${w}」已经在「${by[keyOf(w)].deck.name}」里了`);
        st.mine.push({ w, ipa: '', m, ex, zh: '' }); save(); await refresh();
        const y = window.scrollY; pageHome(); window.scrollTo(0, y); toast(`已加入「${w}」`);
      }
    });
  }
  const refresh = () => { save(); return ready(ctx); };

  function leave() { if (keyFn) document.removeEventListener('keydown', keyFn); keyFn = null; sess = null; if (audio) audio.pause(); }

  async function page(c, sub, arg) {
    await ready(c);
    wire();
    if (sub === 'go') startSession();
    else if (sub === 'd') pageDeck(+arg);
    else pageHome();
  }
  async function summary(c) {
    await ready(c);
    const pl = plan();
    return { due: pl.due.length, fresh: pl.fresh.length, done: st.log[dayNo()] || 0, streak: streak(), total: Object.keys(by).length };
  }
  async function search(c, words) {
    await ready(c);
    return Object.values(by).filter(i => { const t = (i.x.w + ' ' + i.x.m).toLowerCase(); return words.every(w => t.includes(w)); }).slice(0, 12)
      .map(i => ({ href: '#/w/d/' + decks.indexOf(i.deck), where: '单词 · ' + i.deck.name, title: i.x.w, snip: esc(i.x.m), score: 8 }));
  }
  if (window.speechSynthesis) speechSynthesis.getVoices();        // 提前触发语音列表加载
  window.Words = { page, summary, search, leave, _test: { nextOf, parseWords, dayNo } };
})();
