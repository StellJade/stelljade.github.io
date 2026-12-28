/* 雅思 = 一个背单词软件：学习 / 词库 / 备考 / 我的。
   词库在 content/words.md，备考笔记在 content/ielts.md，学习进度存在本机浏览器 / App 里 */
(function () {
  const INT = [0, 1, 2, 4, 7, 15, 30, 60];     // 第 n 级：隔几天再复习
  const MASTER = 5;                            // 到第 5 级（15 天）算记牢
  const BOOKS = ['var(--mm1)', 'var(--mm3)', 'var(--mm5)', 'var(--mm4)', 'var(--mm6)', 'var(--mm2)'];
  const MODES = [['choice', '选意思', '看词四选一'], ['listen', '听音', '听音四选一'], ['card', '认词', '想好再翻面'], ['spell', '拼写', '看中文写英文']];
  const NOTES = 'content/ielts.md';
  const esc = MD.esc;
  let ctx = null, st = null, decks = null, by = {}, sess = null, keyFn = null, audio = null;

  /* ---------- 日期、进度存取 ---------- */
  const dayNo = (t) => { t = t || Date.now(); return Math.floor((t - new Date(t).getTimezoneOffset() * 60000) / 86400000); };
  function load() {
    st = Object.assign({ p: {}, log: {}, nw: {}, per: 20, off: [], mine: [], star: [], mode: 'choice', auto: true, exam: '', extra: null }, ctx.store.get('words') || {});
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
  /* 收藏、错词本：从进度里现算，不单独存词 */
  const starred = () => st.star.filter(k => by[k]);
  const wrongs = () => Object.keys(by).filter(k => st.p[k] && st.p[k].x > 0 && st.p[k].b < MASTER).sort((a, b) => st.p[b].x - st.p[a].x);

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

  /* ---------- 评分：again 不认识 / hard 模糊 / good 认识 / easy 太简单 ---------- */
  function nextOf(p, r) {
    const b = p ? p.b : 0;
    if (r === 'again') return { b: 0, gap: 0 };
    if (r === 'hard') return { b: Math.max(1, b - 1), gap: 1 };
    const nb = r === 'easy' ? INT.length - 1 : Math.min(INT.length - 1, b + 1);
    return { b: nb, gap: INT[nb] };
  }
  function rate(item, r) {
    const t = dayNo(), p = st.p[item.k], n = nextOf(p, r);
    if (!p) st.nw[t] = (st.nw[t] || 0) + 1;
    st.p[item.k] = { b: n.b, d: t + n.gap, t: Date.now(), x: ((p && p.x) || 0) + (r === 'again' ? 1 : 0) };
    if (r !== 'again') st.log[t] = (st.log[t] || 0) + 1;
    save();
  }
  const gapText = g => g === 0 ? '等下再来' : g === 1 ? '明天复习' : `${g} 天后复习`;

  /* ---------- 发音：优先用系统自带英文语音，没有就用有道词典的在线发音 ---------- */
  function speak(w, quiet) {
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
    audio.play().catch(e => { if (!quiet && e.name !== 'AbortError') toast('发音没加载出来，检查一下网络'); });
  }
  function toast(msg) {
    let el = document.getElementById('w-toast');
    if (!el) { el = document.createElement('div'); el.id = 'w-toast'; document.body.appendChild(el); }
    el.textContent = msg; el.className = 'show';
    clearTimeout(el._t); el._t = setTimeout(() => { el.className = ''; }, 2200);
  }

  /* ---------- 界面零件 ---------- */
  const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const SPK = '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>';
  const spk = (w, big) => `<button class="w-spk${big ? ' w-listen' : ''}" data-spk="${esc(w)}" aria-label="播放发音" title="发音">${svg(SPK).replace('<svg ', big ? '<svg ' : '<svg width="18" height="18" ')}</button>`;
  const starBtn = k => `<button class="w-star${st.star.includes(k) ? ' on' : ''}" data-star="${esc(k)}" aria-label="收藏" title="收藏">${st.star.includes(k) ? '★' : '☆'}</button>`;
  const TABS = [
    ['home', '#/w', '学习', '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.500z"/><path d="M4 20.500A2.500 2.500 0 0 0 6.500 21H20"/>'],
    ['books', '#/w/books', '词库', '<path d="M4 4h4v16H4zM10 4h4v16h-4zM16.500 4.600l3.800-.9 3 15.200-3.800.9z" transform="translate(-1.500)"/>'],
    ['notes', '#/w/notes', '备考', '<path d="M6 3h9l4 4v14H6z"/><path d="M9 11h7M9 15h7M9 7h3"/>'],
    ['me', '#/w/me', '我的', '<circle cx="12" cy="8" r="4"/><path d="M4 21c.8-4 4-6 8-6s7.200 2 8 6"/>']
  ];
  /* 顶栏 + 内容 + 底部四个标签；back 有值表示二级页面 */
  function shell(title, body, tab, back, right) {
    ctx.app.innerHTML = `<div class="wapp${back ? ' sub' : ''}"><header class="wa-top"><a href="${back || '#/'}">‹ ${back ? '返回' : '首页'}</a><b>${esc(title)}</b><span>${right || ''}</span></header>${body}
      <nav class="wa-tabs" aria-label="背单词">${TABS.map(([id, h, n, d]) => `<a href="${h}"${id === tab ? ' class="on"' : ''}>${svg(d)}${n}</a>`).join('')}</nav></div>`;
    window.scrollTo(0, 0);
  }

  /* ---------- 学习 ---------- */
  function pageHome() {
    const pl = plan(), t = dayNo(), done = st.log[t] || 0, total = done + pl.due.length + pl.fresh.length;
    const C = 2 * Math.PI * 46, wd = d => '日一二三四五六'[new Date(d * 86400000).getUTCDay()];
    const left = st.exam ? dayNo(new Date(st.exam + 'T12:00').getTime()) - t : null;
    const exam = left == null ? '<b>雅思</b><a href="#/w/me">设一个考试日期</a>' : left > 0 ? `距离考试还有<b>${left} 天</b>` : left === 0 ? '<b>今天考试</b>加油，稳住' : '<b>考完了</b><a href="#/w/me">改考试日期</a>';
    shell('雅思单词', `
      <section class="wh"><div class="wh-r"><div class="wh-d">${exam}<div>连续学习 ${streak()} 天</div></div>
        <div class="ring"><svg viewBox="0 0 104 104"><circle cx="52" cy="52" r="46"/><circle cx="52" cy="52" r="46" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - (total ? done / total : 0))}"${done ? '' : ' style="stroke:none"'}/></svg><div><b>${done}/${total}</b>今日进度</div></div></div>
        <div class="wh-w">${Array.from({ length: 7 }, (_, i) => t - 6 + i).map(d => `<div class="${st.log[d] ? 'has' : ''}${d === t ? ' now' : ''}">${d === t ? '今天' : '周' + wd(d)}<i>${st.log[d] ? '✓' : new Date(d * 86400000).getUTCDate()}</i></div>`).join('')}</div></section>
      <div class="wb">${pl.fresh.length ? `<a href="#/w/learn"><b>学新词</b><span>${pl.fresh.length}</span><small> 个</small></a>`
        : pl.pool.length ? '<button data-w="more"><b>再学 10 个</b><small>今天的新词学完了</small></button>' : '<a class="off" href="#/w/books"><b>没有新词了</b><small>去词库勾选或添加</small></a>'}
        ${pl.due.length ? `<a href="#/w/review"><b>复习</b><span>${pl.due.length}</span><small> 个</small></a>` : '<a class="off" href="#/w/books"><b>复习</b><small>今天没有要复习的</small></a>'}</div>
      <section class="card wsec"><h3>学习方式</h3><div class="wmode">${MODES.map(([id, n, d]) => `<a href="#" data-mode="${id}"${st.mode === id ? ' class="on"' : ''}>${n}<small>${d}</small></a>`).join('')}</div></section>`, 'home');
  }

  /* ---------- 词库 ---------- */
  function wordItem(k, j) {
    const i = by[k], x = i.x, p = st.p[k], t = dayNo();
    const chip = !p ? '<span class="chip">没学</span>' : p.b >= MASTER ? '<span class="chip lv1">记牢</span>' : `<span class="chip lv2">${p.d <= t ? '今天复习' : gapText(p.d - t)}</span>`;
    return `<div class="card w-item"><div class="w-hd"><b lang="en">${esc(x.w)}</b><span class="ipa">${esc(x.ipa)}</span>${spk(x.w)}<span class="grow"></span>${p && p.x ? `<span class="chip lv3">错 ${p.x} 次</span>` : ''}${chip}${starBtn(k)}${j != null ? `<button class="w-del" data-del="${j}" aria-label="删除 ${esc(x.w)}">删除</button>` : ''}</div>
      <p class="m">${esc(x.m)}</p>${x.ex ? `<p class="ex" lang="en">${esc(x.ex)}</p>` : ''}${x.zh ? `<p class="zh">${esc(x.zh)}</p>` : ''}</div>`;
  }
  const mineIdx = () => decks.length - 1;
  function pageBooks() {
    shell('词库', `<input class="wfind" id="w-find" type="search" placeholder="查单词或中文意思" autocomplete="off" autocapitalize="off" spellcheck="false">
      <div id="w-hits" class="w-list" hidden></div>
      <div id="w-books"><div class="wspec"><a href="#/w/d/wrong"><b>${wrongs().length}</b>错词本</a><a href="#/w/d/star"><b>${starred().length}</b>收藏</a><a href="#/w/d/${mineIdx()}"><b>${st.mine.length}</b>我的生词</a></div>
      <div class="wbooks">${decks.map((d, i) => {
        if (d.mine) return '';
        const n = d.words.length, s = d.words.filter(x => st.p[keyOf(x.w)]).length, off = st.off.includes(d.name);
        return `<div class="card wbook${off ? ' off' : ''}"><span class="cv" style="background:${BOOKS[i % BOOKS.length]}">${esc([...d.name][0])}</span><div><a href="#/w/d/${i}">${esc(d.name)} <span class="muted">${s} / ${n}</span></a><div class="w-line"><i style="width:${s / n * 100}%"></i></div><label><input type="checkbox" data-deck="${esc(d.name)}" ${off ? '' : 'checked'}> 学这本的新词</label></div></div>`;
      }).join('')}</div></div>`, 'books', null, ctx.editBtn('words.md', '编辑').replace('class="btn"', ''));
  }
  function pageDeck(id) {
    let name, keys, empty;
    if (id === 'star') { name = '收藏'; keys = starred(); empty = '还没有收藏。背单词时点 ☆ 就会放到这里。'; }
    else if (id === 'wrong') { name = '错词本'; keys = wrongs(); empty = '还没有错词。答错过的词会自动放进来，记牢后自动移出。'; }
    else {
      const d = decks[+id];
      if (!d) return pageBooks();
      name = d.name; keys = d.words.map(x => keyOf(x.w)); empty = '还没有生词，在「我的」页面里加。';
    }
    const mine = +id === mineIdx();
    shell(`${name}（${keys.length}）`, `<div class="w-list" id="w-list">${keys.map((k, j) => wordItem(k, mine ? j : null)).join('') || `<div class="empty">${empty}</div>`}</div>`, 'books', '#/w/books', keys.length ? '<a href="#" data-w="mask">遮中文</a>' : '');
  }
  function find(q) {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean), hits = document.getElementById('w-hits');
    hits.hidden = !words.length; document.getElementById('w-books').hidden = !!words.length;
    if (!words.length) return;
    const r = Object.values(by).filter(i => { const t = (i.x.w + ' ' + i.x.m).toLowerCase(); return words.every(w => t.includes(w)); }).slice(0, 30);
    hits.innerHTML = r.map(i => wordItem(i.k)).join('') || '<div class="empty">词库里没有，可以在「我的」页面加成生词。</div>';
  }

  /* ---------- 备考笔记：content/ielts.md 每个二级标题一张卡片 ---------- */
  async function notes() {
    const text = (await ctx.getText(NOTES)).replace(/\r\n?/g, '\n'), { heads } = MD.parse(text), lines = text.split('\n');
    const h2 = heads.filter(h => h.level === 2);
    return { heads, secs: h2.map((h, i) => ({ h, text: h.text, src: lines.slice(h.line + 1, h2[i + 1] ? h2[i + 1].line : lines.length).join('\n'), subs: heads.filter(x => x.level === 3 && x.line > h.line && (!h2[i + 1] || x.line < h2[i + 1].line)).map(x => x.text) })) };
  }
  async function pageNotes() {
    const { secs } = await notes();
    shell('备考', `<div class="wnotes">${secs.map((s, i) => `<a href="#/w/n/${i}"><span class="n" style="background:${BOOKS[i % BOOKS.length]}">${esc([...s.text][0])}</span><div><b>${esc(s.text)}</b><small>${esc(s.subs.join(' · ') || MD.plain((s.src.split('\n').find(l => /^\s*-\s/.test(l)) || '').replace(/^\s*-\s+(\[.\]\s*)?/, '')))}</small></div><span class="muted">›</span></a>`).join('')}
      <a href="#/w/map"><span class="n" style="background:var(--mm2)">图</span><div><b>思维导图</b><small>把全部备考笔记画成一张图</small></div><span class="muted">›</span></a></div>`, 'notes', null, ctx.editBtn('ielts.md', '编辑').replace('class="btn"', ''));
  }
  async function pageNote(i) {
    const s = (await notes()).secs[i];
    if (!s) return pageNotes();
    shell(s.text, `<div class="card wart"><article class="md">${MD.parse(s.src).html}</article></div>`, 'notes', '#/w/notes', ctx.editBtn('ielts.md', '编辑').replace('class="btn"', ''));
  }
  async function pageMap() {
    const { heads, secs } = await notes();
    shell('思维导图', '<div id="mm"></div>', 'notes', '#/w/notes');
    MindMap.mount(document.getElementById('mm'), MindMap.fromHeads('雅思', heads), { full: true, onNavigate: id => { location.hash = '#/w/n/' + secOf(heads, secs, id); } });
  }
  const secOf = (heads, secs, id) => { const h = heads.find(x => x.id === id); let r = 0; if (h) secs.forEach((s, i) => { if (s.h.line <= h.line) r = i; }); return r; };

  /* ---------- 我的 ---------- */
  function pageMe() {
    const t = dayNo(), now = new Date(), y = now.getFullYear(), m = now.getMonth(), days = new Date(y, m + 1, 0).getDate();
    const first = dayNo(new Date(y, m, 1, 12).getTime()), total = Object.keys(st.log).length;
    shell('我的', `
      <section class="card wsec"><div class="wstat"><div><b>${learned()}</b>学过</div><div><b>${mastered()}</b>记牢</div><div><b>${streak()}</b>连续天数</div><div><b>${total}</b>累计天数</div></div></section>
      <section class="card wsec"><h3>${y} 年 ${m + 1} 月打卡</h3><div class="wcal">${[...'日一二三四五六'].map(d => `<span>${d}</span>`).join('')}${'<i class="nil"></i>'.repeat(new Date(y, m, 1).getDay())}${Array.from({ length: days }, (_, i) => { const d = first + i, n = st.log[d]; return `<i class="${n ? 'has' : ''}${d === t ? ' now' : ''}"${n ? ` title="完成 ${n} 个"` : ''}>${i + 1}</i>`; }).join('')}</div></section>
      <section class="card wsec"><h3>设置</h3><div class="wset">
        <label>考试日期 <input type="date" data-w="exam" value="${esc(st.exam)}"></label>
        <label>每天新词 <select data-w="per">${[5, 10, 20, 30, 50].map(n => `<option value="${n}"${n === st.per ? ' selected' : ''}>${n} 个</option>`).join('')}</select></label>
        <label>出现单词时自动发音 <input type="checkbox" data-w="auto" ${st.auto ? 'checked' : ''}></label>
        <div>深色 / 浅色 <button class="btn" data-w="theme">切换</button></div></div></section>
      <form class="card wsec w-add" id="w-add"><h3>加生词</h3>
        <input name="w" placeholder="单词或词组" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="60" required>
        <input name="m" placeholder="中文意思" autocomplete="off" maxlength="80" required>
        <input name="ex" placeholder="例句（可以不填）" autocomplete="off" maxlength="200">
        <button class="btn primary">加进「我的生词」</button></form>
      <section class="card wsec w-bak"><h3>换设备、备份进度</h3>
        <p>进度和生词只存在这台设备里，网页和 App 也是分开的。要搬过去：这边点「复制」，那边粘贴后点「合并」。</p>
        <textarea id="w-io" rows="3" placeholder="把另一台设备复制的内容粘贴到这里" spellcheck="false"></textarea>
        <div class="w-bt"><button class="btn" data-w="copy">复制我的进度</button><button class="btn" data-w="merge">合并粘贴的进度</button></div></section>`, 'me');
  }

  /* ---------- 答题 ---------- */
  function startSession(kind) {
    const pl = plan();
    sess = { q: kind === 'learn' ? pl.fresh : kind === 'review' ? pl.due : pl.due.concat(pl.fresh), kind, done: 0, res: {}, last: null };
    reset();
    keyFn = e => {
      if (!sess || !sess.q.length || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target.closest && e.target.closest('input, textarea, select, button, a')) return;
      const go = e.key === ' ' || e.key === 'Enter';
      if (!sess.open) {
        if (st.mode === 'card' && go) { e.preventDefault(); reveal(true); }
        else if (sess.opts && '1234'.includes(e.key) && sess.opts[+e.key - 1]) pick(+e.key - 1);
      } else if (go) { e.preventDefault(); answer(sess.right ? 'good' : 'again'); }
      else if (e.key === '1') answer('again');
      else if (sess.right && e.key === '2') answer('hard');
      else if (sess.right && e.key === '3') answer('good');
    };
    document.addEventListener('keydown', keyFn);
    draw();
  }
  /* 换到下一个词：清掉答题状态，四选一的选项这时定好，重画不会变 */
  function reset() {
    Object.assign(sess, { open: false, right: false, typed: '', pick: -1, opts: null, said: false });
    const it = sess.q[0];
    if (!it || (st.mode !== 'choice' && st.mode !== 'listen')) return;
    const pos = m => (m.match(/^[a-z]+/) || [''])[0], seen = new Set([it.x.m]);
    const others = Object.values(by).filter(i => i.k !== it.k).map(i => ({ m: i.x.m, s: Math.random() + (pos(i.x.m) === pos(it.x.m) ? 0 : 1) })).sort((a, b) => a.s - b.s);
    const opts = [it.x.m];
    for (const o of others) { if (opts.length >= 4) break; if (!seen.has(o.m)) { seen.add(o.m); opts.push(o.m); } }
    for (let i = opts.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [opts[i], opts[j]] = [opts[j], opts[i]]; }
    sess.opts = opts;
  }
  function reveal(right) { sess.open = true; sess.right = right; draw(); }
  function pick(i) { sess.pick = i; reveal(sess.opts[i] === sess.q[0].x.m); }
  function mark(ex, w) {                         // 例句里把这个词标出来（词尾变化也认）
    const stem = w.length > 5 ? w.slice(0, -1) : w;
    const m = ex.match(new RegExp('(' + stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[a-z]*)', 'i'));
    return m ? esc(ex.slice(0, m.index)) + '<mark>' + esc(m[0]) + '</mark>' + esc(ex.slice(m.index + m[0].length)) : esc(ex);
  }
  function drawEnd() {
    const pl = plan(), ks = Object.keys(sess.res), ok = ks.filter(k => sess.res[k]).length;
    ctx.app.innerHTML = `<div class="wapp"><div class="card w-end"><div class="big">✓</div><h1>${ks.length ? (sess.kind === 'review' ? '复习完成' : '这一组学完了') : '今天没有要学的了'}</h1>
      <p class="muted">${ks.length ? `这组 ${ks.length} 个，第一次就答对 ${ok} 个。` : ''}今天共完成 ${st.log[dayNo()] || 0} 个，连续 ${streak()} 天。</p>
      <div class="w-bt">${sess.kind === 'learn' && pl.due.length ? '<a class="btn primary" href="#/w/review">去复习</a>' : sess.kind === 'review' && pl.fresh.length ? '<a class="btn primary" href="#/w/learn">去学新词</a>' : ''}<a class="btn" href="#/w">完成</a>${pl.pool.length && !pl.fresh.length ? '<button class="btn" data-w="more">再学 10 个新词</button>' : ''}${sess.last ? '<button class="btn" data-w="undo">撤销上一个</button>' : ''}</div>
      ${ks.length ? `<ul class="wres">${ks.map(k => by[k] ? `<li class="${sess.res[k] ? '' : 'no'}"><b lang="en">${esc(by[k].x.w)}</b><span>${esc(by[k].x.m)}</span><i>${sess.res[k] ? '✓' : '✗'}</i></li>` : '').join('')}</ul>` : ''}</div></div>`;
    window.scrollTo(0, 0);
  }
  function draw() {
    if (!sess.q.length) return drawEnd();
    const it = sess.q[0], x = it.x, p = st.p[it.k], mode = st.mode, open = sess.open, right = sess.right;
    const pct = sess.done / (sess.done + sess.q.length) * 100;
    const word = `<div class="w-word" lang="en">${esc(x.w)}</div><div class="w-ipa"><span class="ipa">${esc(x.ipa)}</span>${spk(x.w)}</div>`;
    let front, back = '', foot = '';
    if (mode === 'spell') front = `<div class="w-mean big">${esc(x.m)}</div>${open ? `<div class="w-res ${right ? 'ok' : 'no'}">${right ? '拼对了' : sess.typed ? `你写的：<s>${esc(sess.typed)}</s>` : '记一下这个词'}</div>${word}` : '<form id="w-sp"><input id="w-in" lang="en" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="写出英文" enterkeyhint="done"><button class="btn primary">检查</button></form>'}`;
    else if (mode === 'listen' && !open) front = `${spk(x.w, true)}<p class="muted">听发音，选意思</p>`;
    else front = word;
    if (open) back = `<div class="w-back">${mode === 'spell' ? '' : `<div class="w-mean">${esc(x.m)}</div>`}${x.ex ? `<p class="ex" lang="en">${mark(x.ex, x.w)}</p>` : ''}${x.zh ? `<p class="zh">${esc(x.zh)}</p>` : ''}</div>`;
    const opts = sess.opts ? `<div class="wopts">${sess.opts.map((m, i) => `<button data-o="${i}"${open ? ` disabled class="${m === x.m ? 'yes' : i === sess.pick ? 'no' : ''}"` : ''}>${esc(m)}</button>`).join('')}</div>` : '';
    const rb = (r, t, main) => `<button class="w-r ${r}${main ? ' main' : ''}" data-r="${r}"><b>${t}</b><span>${gapText(nextOf(p, r).gap)}</span></button>`;
    if (open) foot = !right ? `<div class="w-rs one">${rb('again', '记住了，继续', true)}</div>` : mode === 'card' ? `<div class="w-rs">${rb('again', '不认识')}${rb('hard', '模糊')}${rb('good', '认识')}</div>` : `<div class="w-rs two">${rb('hard', '蒙的')}${rb('good', '认识，下一个', true)}</div>`;
    else if (mode === 'card') foot = '<button class="btn primary w-flip" data-w="flip">看意思</button>';
    const links = open ? '' : `${mode === 'card' ? '<span></span>' : '<button class="btn w-link" data-w="giveup">不认识，看答案</button>'}<button class="btn w-link" data-r="easy">太简单，跳过</button>`;
    ctx.app.innerHTML = `<div class="wapp"><div class="w-sess"><div class="w-top"><a class="btn" href="#/w">退出</a><div class="w-line"><i style="width:${pct}%"></i></div><span class="muted">剩 ${sess.q.length}</span></div>
      <div class="card w-card"><div class="w-tag"><span class="chip">${esc(it.deck.name)} · ${p ? '复习' : '新词'}</span>${starBtn(it.k)}</div>${front}${back}</div>
      ${open && sess.opts && right ? '' : opts}<div class="w-foot">${foot}</div><div class="wbar">${links}${sess.last && !open ? '<button class="btn w-link" data-w="undo">撤销上一个</button>' : ''}</div></div></div>`;
    window.scrollTo(0, 0);
    const inp = document.getElementById('w-in');
    if (inp) inp.focus();
    if (!sess.said && (mode === 'listen' || (st.auto && (mode !== 'spell' || open)))) { sess.said = true; speak(x.w, true); }
  }
  function answer(r) {
    const it = sess.q[0];
    sess.last = { st: JSON.stringify(st), q: sess.q.slice(), done: sess.done, res: Object.assign({}, sess.res) };
    if (!(it.k in sess.res)) sess.res[it.k] = r !== 'again';
    rate(it, r);
    sess.q.shift();
    if (r === 'again') sess.q.splice(Math.min(4, sess.q.length), 0, it);     // 隔几个词再出现
    else sess.done++;
    reset(); draw();
  }

  /* ---------- 备份合并 ---------- */
  function merge(text) {
    let o;
    try { o = JSON.parse(text); } catch (e) { return '这段内容不完整，重新复制一次再试'; }
    if (!o || o.app !== 'tothetop-words' || !o.p || typeof o.p !== 'object') return '这不是单词进度，重新复制一次再试';
    let n = 0;
    Object.keys(o.p).forEach(k => {
      const a = o.p[k], b = st.p[k];
      if (!a || !Number.isFinite(a.b) || !Number.isFinite(a.d)) return;
      if (!b || (a.t || 0) > (b.t || 0)) { st.p[k] = { b: Math.max(0, Math.min(INT.length - 1, Math.floor(a.b))), d: Math.floor(a.d), t: Number(a.t) || 0, x: Math.max(0, Math.floor(Number(a.x) || 0)) }; n++; }
    });
    ['log', 'nw'].forEach(f => Object.keys(o[f] || {}).forEach(d => { const v = Number(o[f][d]); if (/^\d+$/.test(d) && v > 0) st[f][d] = Math.max(st[f][d] || 0, v); }));
    (Array.isArray(o.mine) ? o.mine : []).forEach(x => {
      if (x && typeof x.w === 'string' && x.w.trim() && !st.mine.some(y => keyOf(y.w) === keyOf(x.w))) { st.mine.push({ w: x.w, ipa: String(x.ipa || ''), m: String(x.m || ''), ex: String(x.ex || ''), zh: String(x.zh || '') }); n++; }
    });
    (Array.isArray(o.star) ? o.star : []).forEach(k => { if (typeof k === 'string' && !st.star.includes(k)) { st.star.push(k); n++; } });
    if (!st.exam && /^\d{4}-\d\d-\d\d$/.test(o.exam || '')) st.exam = o.exam;
    save();
    return `合并好了，更新了 ${n} 条`;
  }

  /* ---------- 事件（只绑一次） ---------- */
  let wired = false;
  function wire() {
    if (wired) return;
    wired = true;
    const el = ctx.app;
    const keepY = f => { const y = window.scrollY; f(); window.scrollTo(0, y); };
    el.addEventListener('click', async e => {
      const hit = s => e.target.closest(s);
      let b;
      if ((b = hit('[data-spk]'))) return speak(b.dataset.spk);
      if ((b = hit('[data-star]'))) {
        const k = b.dataset.star, on = !st.star.includes(k);
        st.star = on ? st.star.concat(k) : st.star.filter(x => x !== k); save();
        b.classList.toggle('on', on); b.textContent = on ? '★' : '☆';
        return;
      }
      if ((b = hit('[data-mode]'))) { e.preventDefault(); st.mode = b.dataset.mode; save(); return keepY(pageHome); }
      if ((b = hit('[data-o]')) && sess && !sess.open) return pick(+b.dataset.o);
      if ((b = hit('[data-r]')) && sess) return answer(b.dataset.r);
      if ((b = hit('[data-del]'))) {
        const x = st.mine[+b.dataset.del];
        if (x && confirm(`删除「${x.w}」和它的学习进度？`)) { st.mine.splice(+b.dataset.del, 1); const k = keyOf(x.w); await refresh(); if (!by[k]) { delete st.p[k]; st.star = st.star.filter(y => y !== k); save(); } pageDeck(mineIdx()); }
        return;
      }
      if ((b = hit('.w-item')) && b.parentElement.classList.contains('mask')) return b.classList.toggle('peek');
      b = hit('button[data-w], a[data-w]');
      if (!b) return;
      const a = b.dataset.w;
      if (a === 'flip') reveal(true);
      else if (a === 'giveup') reveal(false);
      else if (a === 'undo' && sess && sess.last) { const l = sess.last; st = JSON.parse(l.st); save(); Object.assign(sess, { q: l.q, done: l.done, res: l.res, last: null }); reset(); draw(); }
      else if (a === 'more') {
        const t = dayNo(), used = st.nw[t] || 0;
        st.extra = { day: t, n: Math.max(0, used - st.per) + 10 };
        save();
        if (location.hash === '#/w/learn') { leave(); startSession('learn'); } else location.hash = '#/w/learn';
      }
      else if (a === 'mask') { e.preventDefault(); b.textContent = document.getElementById('w-list').classList.toggle('mask') ? '显示中文' : '遮中文'; }
      else if (a === 'theme') document.getElementById('theme').click();
      else if (a === 'copy') {
        const io = document.getElementById('w-io');
        io.value = JSON.stringify({ app: 'tothetop-words', p: st.p, log: st.log, nw: st.nw, mine: st.mine, star: st.star, exam: st.exam });
        io.select();
        let ok = false;
        try { await navigator.clipboard.writeText(io.value); ok = true; } catch (err) { try { ok = document.execCommand('copy'); } catch (e2) { } }
        toast(ok ? '已复制，发到另一台设备粘贴' : '没能自动复制，请手动全选框里的内容复制');
      }
      else if (a === 'merge') {
        const v = document.getElementById('w-io').value.trim();
        if (!v) return toast('先把内容粘贴到框里');
        const m = merge(v); await refresh(); pageMe(); toast(m);
      }
    });
    el.addEventListener('input', e => { if (e.target.id === 'w-find') find(e.target.value.trim()); });
    el.addEventListener('change', e => {
      const w = e.target.dataset.w;
      if (w === 'per') { st.per = +e.target.value; save(); }
      else if (w === 'auto') { st.auto = e.target.checked; save(); }
      else if (w === 'exam') { st.exam = e.target.value; save(); }
      else if (e.target.matches('[data-deck]')) { const n = e.target.dataset.deck; st.off = st.off.filter(x => x !== n); if (!e.target.checked) st.off.push(n); save(); keepY(pageBooks); }
    });
    el.addEventListener('submit', async e => {
      if (e.target.id === 'w-sp') { e.preventDefault(); const v = document.getElementById('w-in').value.trim(); if (!v) return; sess.typed = v; reveal(keyOf(v) === sess.q[0].k); }
      else if (e.target.id === 'w-add') {
        e.preventDefault();
        const f = new FormData(e.target), w = f.get('w').trim(), m = f.get('m').trim(), ex = f.get('ex').trim();
        if (!w || !m) return;
        if (by[keyOf(w)]) return toast(`「${w}」已经在「${by[keyOf(w)].deck.name}」里了`);
        st.mine.push({ w, ipa: '', m, ex, zh: '' }); await refresh();
        e.target.reset(); toast(`已加入「${w}」`);
      }
    });
  }
  const refresh = () => { save(); return ready(ctx); };

  function leave() { if (keyFn) document.removeEventListener('keydown', keyFn); keyFn = null; sess = null; if (audio) audio.pause(); }

  async function page(c, sub, arg) {
    await ready(c);
    wire();
    if (sub === 'learn' || sub === 'review' || sub === 'go') startSession(sub);
    else if (sub === 'books') pageBooks();
    else if (sub === 'd') pageDeck(arg);
    else if (sub === 'notes') await pageNotes();
    else if (sub === 'n') await pageNote(+arg);
    else if (sub === 'map') await pageMap();
    else if (sub === 'sec') { const { heads, secs } = await notes(); await pageNote(secOf(heads, secs, 'sec-' + arg)); }     // 搜索结果、旧链接
    else if (sub === 'me') pageMe();
    else pageHome();
  }
  async function summary(c) {
    await ready(c);
    const pl = plan();
    return { due: pl.due.length, fresh: pl.fresh.length, done: st.log[dayNo()] || 0, streak: streak(), total: Object.keys(by).length, learned: learned() };
  }
  async function search(c, words) {
    await ready(c);
    return Object.values(by).filter(i => { const t = (i.x.w + ' ' + i.x.m).toLowerCase(); return words.every(w => t.includes(w)); }).slice(0, 12)
      .map(i => ({ href: '#/w/d/' + decks.indexOf(i.deck), where: '单词 · ' + i.deck.name, title: i.x.w, snip: esc(i.x.m), score: 8 }));
  }
  if (window.speechSynthesis) speechSynthesis.getVoices();        // 提前触发语音列表加载
  window.Words = { page, summary, search, leave, _test: { nextOf, parseWords, dayNo } };
})();
