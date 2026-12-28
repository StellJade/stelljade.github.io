/* 页面路由、内容加载、搜索、"在 GitHub 上编辑" 链接、算法目录与详情页 */
(function () {
  const app = document.getElementById('app');
  const navEl = document.getElementById('nav');
  const S = { site: null, cache: {}, view: null, io: null, cat: null };
  const COLORS = ['var(--mm1)', 'var(--mm3)', 'var(--mm5)', 'var(--mm4)', 'var(--mm6)', 'var(--mm2)'];
  const esc = MD.esc;

  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem('study:' + k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem('study:' + k, JSON.stringify(v)); } catch (e) { /* 无痕模式等 */ } }
  };

  async function getText(path) {
    if (S.cache[path] != null) return S.cache[path];
    let r;
    for (let i = 0; i < 3; i++) {             // 网络偶尔断（国内连 github.io 常见），自动重试两次
      try { r = await fetch(path, { cache: 'no-cache' }); if (r.ok || r.status === 404) break; } catch (e) { r = null; }
      await new Promise(ok => setTimeout(ok, 800 * (i + 1)));
    }
    if (!r) throw new Error(`${path} 读取失败：网络不通，稍后刷新重试`);
    if (!r.ok) throw new Error(`${path} 读取失败（${r.status}）`);
    const t = await r.text();
    S.cache[path] = t;
    return t;
  }

  /* 部署在 GitHub Pages 时自动识别 用户名/仓库，生成编辑链接 */
  function repo() {
    const site = S.site || {};
    if (site.github_user && site.repo) return { user: site.github_user, repo: site.repo, branch: site.branch || 'main' };
    const m = location.hostname.match(/^([\w-]+)\.github\.io$/i);
    if (!m) return null;
    const seg = location.pathname.split('/').filter(Boolean)[0];
    const r = (!seg || /\.html?$/.test(seg)) ? `${m[1]}.github.io` : seg;
    return { user: m[1], repo: r, branch: site.branch || 'main' };
  }
  function editUrl(file) { const r = repo(); return r ? `https://github.com/${r.user}/${r.repo}/edit/${r.branch}/content/${file}` : null; }
  function editBtn(file, text) {
    const u = editUrl(file);
    return u ? `<a class="btn" href="${u}" target="_blank" rel="noopener">✎ ${text || '编辑'}</a>`
      : `<a class="btn" aria-disabled="true" title="发布到 GitHub Pages 后，这里会变成在线编辑按钮">✎ ${text || '编辑'}</a>`;
  }

  function subject(id) { return S.site.subjects.find(s => s.id === id); }
  function color(id) { return COLORS[Math.max(0, S.site.subjects.findIndex(s => s.id === id)) % COLORS.length]; }

  function setNav(active) {
    navEl.innerHTML = S.site.subjects.map(s => `<a href="#/s/${s.id}" class="${active === s.id ? 'on' : ''}">${esc(s.name)}</a>`).join('') +
      `<a href="#/w" class="${active === 'w' ? 'on' : ''}">单词</a><a href="#/viz" class="${active === 'viz' ? 'on' : ''}">可视化</a>`;
  }
  const wctx = { app, store, getText, editBtn };      // 单词模块（words.js）用到的几样东西

  function hydrate(root) {
    root.querySelectorAll('.viz-embed').forEach(el => {
      let args = {};
      try { args = JSON.parse(el.dataset.args || '{}'); } catch (e) { }
      Viz.mount(el, el.dataset.viz, args, { embed: true });
    });
    root.querySelectorAll('.fig-embed').forEach(el => {
      let args = {};
      try { args = JSON.parse(el.dataset.args || '{}'); } catch (e) { }
      Figs.mount(el, el.dataset.fig, args);
    });
    root.querySelectorAll('.mm-embed').forEach(el => MindMap.mount(el, MindMap.fromList(el.dataset.src)));
  }

  function cleanup() {
    Viz.destroyAll();
    Words.leave();
    if (window.Figs) Figs.destroyAll();
    if (S.io) { S.io.disconnect(); S.io = null; }
  }

  /* ---------- 算法目录数据 ---------- */
  async function catalog() {
    if (S.cat) return S.cat;
    const c = JSON.parse(await getText('content/algos.json'));
    c.byId = {}; c.list = [];
    c.cats.forEach((cat, i) => {
      cat.color = COLORS[i % COLORS.length];
      cat.items.forEach(it => { it.cat = cat; c.byId[it.id] = it; c.list.push(it); });
    });
    S.cat = c;
    return c;
  }
  const LV = ['', '入门', '进阶', '较难'];

  /* ---------- 目录 + 当前小节高亮（笔记页、详情页共用） ---------- */
  function tocHtml(heads) {
    const hs = heads.filter(x => x.level === 2 || x.level === 3);
    return hs.length ? hs.map(x => `<a href="#" data-sec="${x.id}" class="l${x.level}">${esc(x.text)}</a>`).join('') : '<span class="muted">还没有小节</span>';
  }
  function wireToc(heads, hashOf, onPick) {
    app.querySelectorAll('[data-sec]').forEach(a => a.addEventListener('click', e => {
      e.preventDefault();
      const t = document.getElementById(a.dataset.sec);
      if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
      const det = a.closest('details'); if (det) det.open = false;
      history.replaceState(null, '', hashOf(a.dataset.sec.replace('sec-', '')));
      if (onPick) onPick(a.dataset.sec);
    }));
    const links = [...app.querySelectorAll('.toc-side a[data-sec], .learn-path a[data-sec]')];
    if (links.length && 'IntersectionObserver' in window) {
      S.io = new IntersectionObserver(entries => {
        entries.forEach(en => {
          if (!en.isIntersecting) return;
          links.forEach(l => {
            if (l.closest('.learn-path')) {
              // 学习路径：当前所在的二级标题
              const h = heads.find(x => x.id === en.target.id);
              if (h && h.level === 2) l.classList.toggle('on', l.dataset.sec === en.target.id);
            } else l.classList.toggle('on', l.dataset.sec === en.target.id);
          });
        });
      }, { rootMargin: '-80px 0px -70% 0px' });
      heads.filter(x => x.level <= 3).forEach(x => { const el = document.getElementById(x.id); if (el) S.io.observe(el); });
    }
  }
  function docLayout(heads, html, emptyMsg) {
    return `<div class="doc">
        <aside class="toc-side"><nav class="toc">${tocHtml(heads)}</nav></aside>
        <div><details class="card toc-m"><summary>目录</summary><nav class="toc">${tocHtml(heads)}</nav></details>
        <article class="md">${html || `<p class="muted">${emptyMsg}</p>`}</article><div class="after-doc"></div></div></div>`;
  }

  /* ---------- 首页 ---------- */
  async function home() {
    setNav('');
    document.title = S.site.title;
    const h = new Date().getHours();
    const hi = h < 6 ? '夜深了' : h < 11 ? '早上好' : h < 14 ? '中午好' : h < 18 ? '下午好' : '晚上好';
    const last = store.get('last');
    let cont = '';
    if (last && last.a) cont = `<a class="btn primary" href="#/a/${last.a}${last.sec ? '/' + last.sec : ''}">继续：${esc(last.title || '')}</a>`;
    else if (last && subject(last.id)) cont = `<a class="btn primary" href="#/s/${last.id}${last.sec != null ? '/' + last.sec : ''}">继续：${esc(subject(last.id).name)}${last.title ? ' · ' + esc(last.title) : ''}</a>`;
    app.innerHTML = `
      <section class="hero"><h1>${hi}，今天学点什么？</h1><p>${esc(S.site.subtitle || '')}</p>
        ${cont ? `<div class="continue">${cont}</div>` : ''}
      </section>
      <a class="card w-home" href="#/w"><span class="badge" style="background:var(--mm3)">词</span><span class="t"><b>今日单词</b><span class="muted" id="w-sum">&nbsp;</span></span><span class="btn primary">去背单词</span></a>
      <div class="grid">
        ${S.site.subjects.map(s => `<a class="card sub-card" href="#/s/${s.id}">
            <span class="badge" style="background:${color(s.id)}">${esc(s.badge || [...s.name][0])}</span>
            <h3>${esc(s.name)}</h3><p>${esc(s.desc || '')}</p><span class="meta" data-count="${s.id}">&nbsp;</span></a>`).join('')}
        <a class="card sub-card" href="#/viz"><span class="badge" style="background:var(--mm2)">▶</span><h3>算法可视化</h3>
          <p>每个算法的逐步动画，可单步、拖进度条、改输入。</p><span class="meta">${Object.keys(Viz.ALGOS).length} 个演示</span></a>
      </div>
      <div class="card tips"><h3>怎么加内容</h3><ol>
        <li>进入任意科目，点右上角「✎ 编辑」，会打开 GitHub 的在线编辑器（手机也能用，第一次要登录 GitHub）。</li>
        <li>用 Markdown 写：<code>## 标题</code> 新建一节，<code>- </code> 列表，<code>\`\`\`python</code> 代码块，<code>$x^2$</code> 写公式。</li>
        <li>插入动态演示：<code>\`\`\`viz</code> 代码块里写算法名（如 quick）；插入讲解图：<code>\`\`\`fig</code> 代码块里写图名。</li>
        <li>点「Commit changes」保存，约 1 分钟后刷新网页、打开 App 就能看到。</li>
      </ol></div>`;
    Words.summary(wctx).then(w => {
      const el = document.getElementById('w-sum');
      if (el) el.textContent = w.due + w.fresh ? `复习 ${w.due} 个 · 新词 ${w.fresh} 个${w.streak ? ` · 连续 ${w.streak} 天` : ''}` : `今天完成了 ✓ 连续 ${w.streak} 天`;
    }).catch(() => { });
    S.site.subjects.forEach(async s => {
      try {
        const el = app.querySelector(`[data-count="${s.id}"]`);
        if (s.catalog) {
          const c = await catalog(), done = (store.get('done') || []).filter(id => c.byId[id]).length;
          if (el) el.textContent = `${c.list.length} 个算法 · 已学会 ${done} 个`;
          return;
        }
        const { heads } = MD.parse(await getText('content/' + s.file));
        if (el) el.textContent = `${heads.filter(x => x.level === 2).length} 节`;
      } catch (e) { }
    });
  }

  /* ---------- 科目页 ---------- */
  async function subjectPage(id, sub) {
    const s = subject(id);
    if (!s) return notFound();
    if (s.catalog) return catalogPage(s, sub);
    setNav(id);
    document.title = `${s.name} · ${S.site.title}`;
    const text = await getText('content/' + s.file);
    const { html, heads } = MD.parse(text);
    const isMap = sub === 'map';
    const head = `<div class="page-head"><h1>${esc(s.name)}</h1><span class="grow"></span>
      <span class="seg"><a href="#/s/${id}" class="${isMap ? '' : 'on'}">笔记</a><a href="#/s/${id}/map" class="${isMap ? 'on' : ''}">思维导图</a></span>
      ${editBtn(s.file)}</div>`;

    if (isMap) {
      app.innerHTML = head + '<div id="mm"></div><p class="muted" style="font-size:13px">导图由笔记里的标题自动生成：# 一级、## 二级、### 三级。改笔记标题，导图跟着变。</p>';
      const tree = MindMap.fromHeads(s.name, heads.filter(x => x.level <= 4));
      MindMap.mount(document.getElementById('mm'), tree, { full: true, onNavigate: sid => { location.hash = `#/s/${id}/${sid.replace('sec-', '')}`; } });
      S.view = { id, sub: 'map' };
      return;
    }

    app.innerHTML = head + docLayout(heads, html, '这个科目还没有内容，点右上角「编辑」开始写吧。');
    const article = app.querySelector('.md');
    const h1 = article.firstElementChild;
    if (h1 && h1.tagName === 'H1' && h1.textContent.trim() === s.name) h1.style.display = 'none';
    hydrate(article);
    wireToc(heads, n => `#/s/${id}/${n}`, sec => remember(id, sec, heads));
    if (sub != null && sub !== '') {
      const t = document.getElementById('sec-' + sub);
      if (t) setTimeout(() => t.scrollIntoView({ block: 'start' }), 30);
      remember(id, 'sec-' + sub, heads);
    } else { window.scrollTo(0, 0); remember(id, null, heads); }
    S.view = { id, sub: 'notes' };
  }

  function remember(id, sec, heads) {
    const h = sec && heads.find(x => x.id === sec);
    store.set('last', { id, sec: h ? sec.replace('sec-', '') : null, title: h ? h.text : '' });
  }

  /* ---------- 算法目录页 ---------- */
  async function catalogPage(s, sub) {
    setNav(s.id);
    document.title = `${s.name} · ${S.site.title}`;
    const c = await catalog();
    const isMap = sub === 'map';
    const done = new Set(store.get('done') || []);
    const head = `<div class="page-head"><h1>${esc(s.name)}</h1><span class="grow"></span>
      <span class="seg"><a href="#/s/${s.id}" class="${isMap ? '' : 'on'}">目录</a><a href="#/s/${s.id}/map" class="${isMap ? 'on' : ''}">思维导图</a></span>
      ${editBtn('algos.json', '编辑目录')}</div>`;
    if (isMap) {
      app.innerHTML = head + '<div id="mm"></div><p class="muted" style="font-size:13px">点末端的算法名直接打开详情页。</p>';
      const heads = [];
      c.cats.forEach(cat => { heads.push({ level: 2, text: cat.name, id: 'c:' + cat.id }); cat.items.forEach(it => heads.push({ level: 3, text: it.name, id: 'a:' + it.id })); });
      MindMap.mount(document.getElementById('mm'), MindMap.fromHeads(s.name, heads), { full: true, onNavigate: sid => { if (sid.startsWith('a:')) location.hash = '#/a/' + sid.slice(2); } });
      S.view = { id: s.id, sub: 'map' };
      return;
    }
    const card = it => `<a class="card algo-card" href="#/a/${it.id}" data-q="${esc((it.name + it.en + it.sum + it.cat.name + (it.tags || []).join('')).toLowerCase())}">
        ${done.has(it.id) ? '<span class="ok" title="已学会">✓</span>' : ''}
        <h3>${esc(it.name)}</h3><span class="en">${esc(it.en || '')}</span><p>${esc(it.sum || '')}</p>
        <div class="meta"><span class="chip lv${it.level || 1}">${LV[it.level || 1]}</span>${(it.tags || []).map(t => `<span class="chip">${esc(t)}</span>`).join('')}</div></a>`;
    const nDone = c.list.filter(it => done.has(it.id)).length;
    app.innerHTML = head + `
      <div class="cat-tools"><label class="cat-filter"><input id="cf" type="search" placeholder="筛选算法：名字、英文、关键词" autocomplete="off"></label>
        <span class="prog">共 ${c.list.length} 个算法 · 已学会 <b>${nDone}</b> 个</span></div>
      <div class="card route"><b style="color:var(--text)">每个算法都按这条路线讲：</b>${['它是做什么的', '看图理解', '手算一遍', '数学原理', '代码实现'].map((t, i) => `<span class="st">${i + 1} ${t}</span>`).join('<span>→</span>')}</div>
      ${c.cats.map(cat => `<section class="cat-sec" id="cat-${cat.id}">
        <h2><span class="ic" style="background:${cat.color}">${esc(cat.icon || [...cat.name][0])}</span>${esc(cat.name)} <span class="cnt">${cat.items.length} 个</span></h2>
        <p>${esc(cat.desc || '')}</p>
        <div class="algo-grid">${cat.items.map(card).join('')}</div></section>`).join('')}
      <section class="cat-sec" style="margin-top:40px"><h2><span class="ic" style="background:var(--mm2)">✎</span>速查笔记 <span class="cnt">导图、复杂度表、刷题记录</span></h2></section>
      <div class="doc" style="grid-template-columns:minmax(0,1fr);margin-top:0"><article class="md" id="ov"></article></div>`;
    const f = document.getElementById('cf');
    f.addEventListener('input', () => {
      const q = f.value.trim().toLowerCase();
      app.querySelectorAll('.algo-card').forEach(a => { a.style.display = !q || a.dataset.q.includes(q) ? '' : 'none'; });
      app.querySelectorAll('.cat-sec').forEach(sec => { sec.style.display = [...sec.querySelectorAll('.algo-card')].some(a => a.style.display !== 'none') ? '' : 'none'; });
    });
    try {
      const { html } = MD.parse(await getText('content/' + s.file));
      const ov = document.getElementById('ov');
      if (ov) { ov.innerHTML = html; const h1 = ov.firstElementChild; if (h1 && h1.tagName === 'H1') h1.style.display = 'none'; hydrate(ov); }
    } catch (e) { }
    if (sub && sub.startsWith('c-')) { const t = document.getElementById('cat-' + sub.slice(2)); if (t) setTimeout(() => t.scrollIntoView({ block: 'start' }), 30); }
    else if (sub) { const t = document.getElementById('sec-' + sub); if (t) setTimeout(() => t.scrollIntoView({ block: 'start' }), 30); }
    else window.scrollTo(0, 0);
    S.view = { id: s.id, sub: 'cat' };
  }

  /* ---------- 算法详情页 ---------- */
  async function algoPage(id, sub) {
    const c = await catalog(), it = c.byId[id];
    if (!it) return notFound();
    const sid = S.site.subjects.find(s => s.catalog) || { id: 'algorithm', name: '算法' };
    setNav(sid.id);
    document.title = `${it.name} · ${S.site.title}`;
    const file = `algo/${id}.md`;
    const text = await getText('content/' + file);
    const { html, heads } = MD.parse(text);
    const i = c.list.indexOf(it), prev = c.list[i - 1], next = c.list[i + 1];
    const h2 = heads.filter(x => x.level === 2);
    const done = new Set(store.get('done') || []);
    app.innerHTML = `
      <nav class="crumb"><a href="#/s/${sid.id}">${esc(sid.name)}</a><span>›</span><a href="#/s/${sid.id}/c-${it.cat.id}">${esc(it.cat.name)}</a><span>›</span><span>${esc(it.name)}</span></nav>
      <div class="algo-title"><h1>${esc(it.name)}</h1><span class="en">${esc(it.en || '')}</span><span class="grow"></span>${editBtn(file)}</div>
      <div class="algo-meta"><span class="chip lv${it.level || 1}">${LV[it.level || 1]}</span>${(it.tags || []).map(t => `<span class="chip">${esc(t)}</span>`).join('')}</div>
      ${h2.length ? `<nav class="learn-path">${h2.map((h, k) => `<a href="#" data-sec="${h.id}"><i>${k + 1}</i>${esc(h.text.replace(/^\d+[.、]\s*/, ''))}</a>`).join('')}</nav>` : ''}
      ${docLayout(heads, html, '这个算法还没写内容，点右上角「编辑」开始写吧。')}`;
    const article = app.querySelector('.md');
    const h1 = article.firstElementChild;
    if (h1 && h1.tagName === 'H1') h1.style.display = 'none';
    hydrate(article);
    app.querySelector('.after-doc').innerHTML = `
      <div class="card done-box"><span>${done.has(id) ? '你已经把这个算法标记为学会了 ✓' : '五步都看完、代码自己敲过一遍了？'}</span><span class="grow"></span>
        <button class="btn ${done.has(id) ? '' : 'ok'}" id="markDone">${done.has(id) ? '取消标记' : '✓ 标记为已学会'}</button></div>
      <div class="pn">${prev ? `<a class="card" href="#/a/${prev.id}"><span>← 上一个</span>${esc(prev.name)}</a>` : '<span></span>'}${next ? `<a class="card next" href="#/a/${next.id}"><span>下一个 →</span>${esc(next.name)}</a>` : ''}</div>`;
    document.getElementById('markDone').addEventListener('click', () => {
      const d = new Set(store.get('done') || []);
      d.has(id) ? d.delete(id) : d.add(id);
      store.set('done', [...d]);
      const y = window.scrollY; algoPage(id).then(() => window.scrollTo(0, y));
    });
    const rem = sec => { const hh = sec && heads.find(x => x.id === sec); store.set('last', { a: id, sec: hh ? sec.replace('sec-', '') : null, title: it.name + (hh ? ' · ' + hh.text : '') }); };
    wireToc(heads, n => `#/a/${id}/${n}`, rem);
    if (sub != null && sub !== '') {
      const t = document.getElementById('sec-' + sub);
      if (t) setTimeout(() => t.scrollIntoView({ block: 'start' }), 30);
      rem('sec-' + sub);
    } else { window.scrollTo(0, 0); rem(null); }
    S.view = { a: id };
  }

  /* ---------- 可视化 ---------- */
  async function vizList() {
    setNav('viz');
    document.title = `算法可视化 · ${S.site.title}`;
    const A = Viz.ALGOS;
    let c = null; try { c = await catalog(); } catch (e) { }
    app.innerHTML = `<div class="page-head"><h1>算法可视化</h1></div>
      <p class="muted" style="margin-top:-6px">每个演示都能单步、后退、拖进度条，下面的代码会跟着高亮。在笔记里写 <code>\`\`\`viz 名字\`\`\`</code> 就能嵌进去。</p>
      <div class="grid">${Object.keys(A).map(k => `<a class="card viz-card" href="#/viz/${k}"><span class="cat">${A[k].cat}</span><h3>${A[k].title}</h3><p>${A[k].desc}</p><span class="muted" style="font-size:12px">名字：<code>${k}</code> · ${A[k].tag}${c && c.byId[k] ? ' · 有完整讲解' : ''}</span></a>`).join('')}</div>`;
    window.scrollTo(0, 0);
  }
  async function vizPage(name) {
    const d = Viz.ALGOS[name];
    if (!d) return notFound();
    setNav('viz');
    document.title = `${d.title} · ${S.site.title}`;
    let c = null; try { c = await catalog(); } catch (e) { }
    app.innerHTML = `<div class="page-head"><a class="btn" href="#/viz">← 全部演示</a><h1>${d.title}</h1><span class="grow"></span>${c && c.byId[name] ? `<a class="btn primary" href="#/a/${name}">看完整讲解 →</a>` : ''}</div>
      <p class="muted" style="margin:-6px 0 0">${d.desc}</p><div id="vz" style="max-width:900px"></div>`;
    Viz.mount(document.getElementById('vz'), name, {}, {});
    window.scrollTo(0, 0);
  }

  /* ---------- 搜索 ---------- */
  function searchIn(text, words, base) {
    const { heads } = MD.parse(text);
    const lines = text.replace(/\r\n?/g, '\n').split('\n');
    const marks = heads.filter(h => h.level <= 3);
    const secs = [{ id: null, text: base.title, start: 0 }].concat(marks.map(h => ({ id: h.id, text: h.text, start: h.line })));
    const hits = [];
    secs.forEach((sec, i) => {
      const body = lines.slice(sec.start, i + 1 < secs.length ? secs[i + 1].start : lines.length).join('\n');
      const low = body.toLowerCase();
      if (!words.every(w => low.includes(w))) return;
      const pos = low.indexOf(words[0]);
      let snip = body.slice(Math.max(0, pos - 40), pos + 90).replace(/\[!\w+\]/g, ' ').replace(/[#`*>|=$\\]/g, ' ').replace(/\s+/g, ' ');
      snip = esc(snip);
      words.forEach(w => { snip = snip.replace(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), m => `<mark>${m}</mark>`); });
      hits.push({ href: base.href(sec.id), where: base.where, title: sec.id ? sec.text : base.title, snip, score: (sec.text.toLowerCase().includes(words[0]) ? 10 : 0) + (base.bonus || 0) });
    });
    return hits;
  }
  async function searchPage(q) {
    setNav('');
    document.getElementById('q').value = q;
    document.title = `搜索：${q} · ${S.site.title}`;
    app.innerHTML = `<div class="page-head"><h1>搜索「${esc(q)}」</h1></div><div class="results"><div class="muted">搜索中…</div></div>`;
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    let hits = [];
    for (const s of S.site.subjects) {
      try { hits = hits.concat(searchIn(await getText('content/' + s.file), words, { title: s.name, where: s.name, href: id => `#/s/${s.id}${id ? '/' + id.replace('sec-', '') : ''}` })); } catch (e) { }
    }
    try {
      const c = await catalog();
      const texts = await Promise.all(c.list.map(it => getText(`content/algo/${it.id}.md`).catch(() => '')));
      c.list.forEach((it, i) => {
        hits = hits.concat(searchIn(texts[i], words, { title: it.name, where: `算法 · ${it.cat.name} · ${it.name}`, bonus: (it.name + it.en).toLowerCase().includes(words[0]) ? 20 : 2, href: id => `#/a/${it.id}${id ? '/' + id.replace('sec-', '') : ''}` }));
      });
    } catch (e) { }
    Object.keys(Viz.ALGOS).forEach(k => {
      const d = Viz.ALGOS[k], t = (d.title + d.desc + k + d.cat).toLowerCase();
      if (words.every(w => t.includes(w))) hits.push({ href: `#/viz/${k}`, where: '可视化', title: d.title, snip: d.desc, score: 5 });
    });
    try { hits = hits.concat(await Words.search(wctx, words)); } catch (e) { }
    hits.sort((a, b) => b.score - a.score);
    const box = app.querySelector('.results');
    box.innerHTML = hits.length ? hits.slice(0, 60).map(h => `<a class="card result" href="${h.href}"><span class="where">${esc(h.where)}</span><h3>${esc(h.title)}</h3><p>${h.snip.startsWith('<') || h.where === '可视化' || h.where.startsWith('单词') ? h.snip : '…' + h.snip + '…'}</p></a>`).join('')
      : '<div class="empty">没找到相关内容</div>';
    window.scrollTo(0, 0);
  }

  function notFound() {
    app.innerHTML = '<div class="empty">页面不存在，<a href="#/">回首页</a></div>';
  }

  /* ---------- 路由 ---------- */
  async function route() {
    const parts = decodeURIComponent(location.hash.replace(/^#\/?/, '')).split('/');
    const [p0, p1, p2] = parts;
    // 同一页里跳小节：只滚动，不重绘
    if (S.view && p2 && p2 !== 'map') {
      if ((p0 === 's' && S.view.id === p1 && S.view.sub === 'notes') || (p0 === 'a' && S.view.a === p1)) {
        const t = document.getElementById('sec-' + p2);
        if (t) { t.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
      }
    }
    cleanup();
    S.view = null;
    try {
      if (!p0) await home();
      else if (p0 === 's') await subjectPage(p1, p2);
      else if (p0 === 'a') await algoPage(p1, p2);
      else if (p0 === 'w') { setNav('w'); document.title = `单词 · ${S.site.title}`; await Words.page(wctx, p1, p2); }
      else if (p0 === 'viz') p1 ? await vizPage(p1) : await vizList();
      else if (p0 === 'search') await searchPage(parts.slice(1).join('/'));
      else notFound();
    } catch (e) { showErr(e); }
  }

  function showErr(e) {
    const local = location.protocol === 'file:';
    app.innerHTML = `<div class="card err"><b>内容加载失败</b><p class="muted">${esc(e.message || e)}</p>
      ${local ? '<p>直接双击打开 index.html 时浏览器不允许读取笔记文件。请用发布后的网址访问。</p>' : '<p>多半是网络断了一下，<a href="javascript:location.reload()">点这里刷新</a>重试。</p>'}</div>`;
  }

  /* ---------- 顶栏：搜索、主题 ---------- */
  document.getElementById('sform').addEventListener('submit', e => {
    e.preventDefault();
    const q = document.getElementById('q').value.trim();
    if (q) location.hash = '#/search/' + encodeURIComponent(q);
  });
  document.getElementById('theme').addEventListener('click', () => {
    const cur = document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    const next = cur === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    store.set('theme', next);
  });

  (async function init() {
    try {
      S.site = JSON.parse(await getText('content/site.json'));
    } catch (e) {
      S.site = { title: 'tothetop', subjects: [] };
      navEl.innerHTML = '';
      return showErr(e);
    }
    document.querySelector('.brand-name').textContent = S.site.title;
    window.addEventListener('hashchange', route);
    route();
  })();
})();
