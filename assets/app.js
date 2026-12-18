/* 页面路由、内容加载、搜索、"在 GitHub 上编辑" 链接 */
(function () {
  const app = document.getElementById('app');
  const navEl = document.getElementById('nav');
  const S = { site: null, cache: {}, view: null, io: null };
  const COLORS = ['var(--mm1)', 'var(--mm3)', 'var(--mm5)', 'var(--mm4)', 'var(--mm6)', 'var(--mm2)'];
  const esc = MD.esc;

  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem('study:' + k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem('study:' + k, JSON.stringify(v)); } catch (e) { /* 无痕模式等 */ } }
  };

  async function getText(path) {
    if (S.cache[path] != null) return S.cache[path];
    let r, err;
    for (let i = 0; i < 3; i++) {             // 网络偶尔断（国内连 github.io 常见），自动重试两次
      try { r = await fetch(path, { cache: 'no-cache' }); if (r.ok || r.status === 404) break; } catch (e) { err = e; r = null; }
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
      `<a href="#/viz" class="${active === 'viz' ? 'on' : ''}">可视化</a>`;
  }

  function hydrate(root) {
    root.querySelectorAll('.viz-embed').forEach(el => {
      let args = {};
      try { args = JSON.parse(el.dataset.args || '{}'); } catch (e) { }
      Viz.mount(el, el.dataset.viz, args, { embed: true });
    });
    root.querySelectorAll('.mm-embed').forEach(el => MindMap.mount(el, MindMap.fromList(el.dataset.src)));
  }

  function cleanup() {
    Viz.destroyAll();
    if (S.io) { S.io.disconnect(); S.io = null; }
  }

  /* ---------- 首页 ---------- */
  async function home() {
    setNav('');
    document.title = S.site.title;
    const h = new Date().getHours();
    const hi = h < 6 ? '夜深了' : h < 11 ? '早上好' : h < 14 ? '中午好' : h < 18 ? '下午好' : '晚上好';
    const last = store.get('last');
    const lastSub = last && subject(last.id);
    app.innerHTML = `
      <section class="hero"><h1>${hi}，今天学点什么？</h1><p>${esc(S.site.subtitle || '')}</p>
        ${lastSub ? `<div class="continue"><a class="btn primary" href="#/s/${last.id}${last.sec != null ? '/' + last.sec : ''}">继续：${esc(lastSub.name)}${last.title ? ' · ' + esc(last.title) : ''}</a></div>` : ''}
      </section>
      <div class="grid">
        ${S.site.subjects.map(s => `<a class="card sub-card" href="#/s/${s.id}">
            <span class="badge" style="background:${color(s.id)}">${esc(s.badge || [...s.name][0])}</span>
            <h3>${esc(s.name)}</h3><p>${esc(s.desc || '')}</p><span class="meta" data-count="${s.id}">&nbsp;</span></a>`).join('')}
        <a class="card sub-card" href="#/viz"><span class="badge" style="background:var(--mm2)">▶</span><h3>算法可视化</h3>
          <p>排序、二分、BFS/DFS、动态规划的逐步动画，可自己改输入。</p><span class="meta">${Object.keys(Viz.ALGOS).length} 个演示</span></a>
      </div>
      <div class="card tips"><h3>怎么加内容</h3><ol>
        <li>进入任意科目，点右上角「✎ 编辑」，会打开 GitHub 的在线编辑器（手机也能用，第一次要登录 GitHub）。</li>
        <li>用 Markdown 写：<code>## 标题</code> 新建一节，<code>- </code> 列表，<code>\`\`\`python</code> 代码块。</li>
        <li>插入动态演示：写一个 <code>\`\`\`viz</code> 代码块，里面写算法名（如 quick）。插入导图：<code>\`\`\`mindmap</code> 代码块里写缩进列表。</li>
        <li>点「Commit changes」保存，约 1 分钟后刷新网页就能看到。</li>
      </ol></div>`;
    S.site.subjects.forEach(async s => {
      try {
        const { heads } = MD.parse(await getText('content/' + s.file));
        const n = heads.filter(x => x.level === 2).length;
        const el = app.querySelector(`[data-count="${s.id}"]`);
        if (el) el.textContent = `${n} 节`;
      } catch (e) { }
    });
  }

  /* ---------- 科目页 ---------- */
  function tocHtml(heads) {
    const hs = heads.filter(x => x.level === 2 || x.level === 3);
    return hs.length ? hs.map(x => `<a href="#" data-sec="${x.id}" class="l${x.level}">${esc(x.text)}</a>`).join('') : '<span class="muted">还没有小节</span>';
  }

  async function subjectPage(id, sub) {
    const s = subject(id);
    if (!s) return notFound();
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

    app.innerHTML = head + `<div class="doc">
        <aside class="toc-side"><nav class="toc">${tocHtml(heads)}</nav></aside>
        <div><details class="card toc-m"><summary>目录</summary><nav class="toc">${tocHtml(heads)}</nav></details>
        <article class="md">${html || '<p class="muted">这个科目还没有内容，点右上角「编辑」开始写吧。</p>'}</article></div></div>`;
    const article = app.querySelector('.md');
    // 笔记开头的 # 标题和页面标题重复时隐藏
    const h1 = article.firstElementChild;
    if (h1 && h1.tagName === 'H1' && h1.textContent.trim() === s.name) h1.style.display = 'none';
    hydrate(article);

    // 目录点击：平滑滚动，不刷新页面
    app.querySelectorAll('.toc a[data-sec]').forEach(a => a.addEventListener('click', e => {
      e.preventDefault();
      const t = document.getElementById(a.dataset.sec);
      if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
      const det = a.closest('details'); if (det) det.open = false;
      history.replaceState(null, '', `#/s/${id}/${a.dataset.sec.replace('sec-', '')}`);
      remember(id, a.dataset.sec, heads);
    }));

    // 当前小节高亮
    const links = [...app.querySelectorAll('.toc-side a[data-sec]')];
    if (links.length && 'IntersectionObserver' in window) {
      S.io = new IntersectionObserver(entries => {
        entries.forEach(en => {
          if (!en.isIntersecting) return;
          links.forEach(l => l.classList.toggle('on', l.dataset.sec === en.target.id));
        });
      }, { rootMargin: '-80px 0px -70% 0px' });
      heads.filter(x => x.level <= 3).forEach(x => { const el = document.getElementById(x.id); if (el) S.io.observe(el); });
    }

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

  /* ---------- 可视化 ---------- */
  function vizList() {
    setNav('viz');
    document.title = `算法可视化 · ${S.site.title}`;
    const A = Viz.ALGOS;
    app.innerHTML = `<div class="page-head"><h1>算法可视化</h1></div>
      <p class="muted" style="margin-top:-6px">每个演示都能单步、后退、拖进度条，右边代码会跟着高亮。在笔记里写 <code>\`\`\`viz 名字\`\`\`</code> 就能嵌进去。</p>
      <div class="grid">${Object.keys(A).map(k => `<a class="card viz-card" href="#/viz/${k}"><span class="cat">${A[k].cat}</span><h3>${A[k].title}</h3><p>${A[k].desc}</p><span class="muted" style="font-size:12px">名字：<code>${k}</code> · ${A[k].tag}</span></a>`).join('')}</div>`;
    window.scrollTo(0, 0);
  }
  function vizPage(name) {
    const d = Viz.ALGOS[name];
    if (!d) return notFound();
    setNav('viz');
    document.title = `${d.title} · ${S.site.title}`;
    app.innerHTML = `<div class="page-head"><a class="btn" href="#/viz">← 全部演示</a><h1>${d.title}</h1></div>
      <p class="muted" style="margin:-6px 0 0">${d.desc}</p><div id="vz" style="max-width:900px"></div>`;
    Viz.mount(document.getElementById('vz'), name, {}, {});
    window.scrollTo(0, 0);
  }

  /* ---------- 搜索 ---------- */
  async function searchPage(q) {
    setNav('');
    document.getElementById('q').value = q;
    document.title = `搜索：${q} · ${S.site.title}`;
    app.innerHTML = `<div class="page-head"><h1>搜索「${esc(q)}」</h1></div><div class="results"><div class="muted">搜索中…</div></div>`;
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const hits = [];
    for (const s of S.site.subjects) {
      let text;
      try { text = await getText('content/' + s.file); } catch (e) { continue; }
      const { heads } = MD.parse(text);
      const lines = text.replace(/\r\n?/g, '\n').split('\n');
      const marks = heads.filter(h => h.level <= 3);
      const secs = [{ id: null, text: s.name, start: 0 }].concat(marks.map(h => ({ id: h.id, text: h.text, start: h.line })));
      secs.forEach((sec, i) => {
        const body = lines.slice(sec.start, i + 1 < secs.length ? secs[i + 1].start : lines.length).join('\n');
        const low = body.toLowerCase();
        if (!words.every(w => low.includes(w))) return;
        const pos = low.indexOf(words[0]);
        let snip = body.slice(Math.max(0, pos - 40), pos + 90).replace(/\[!\w+\]/g, ' ').replace(/[#`*>|=]/g, ' ').replace(/\s+/g, ' ');
        snip = esc(snip);
        words.forEach(w => { snip = snip.replace(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), m => `<mark>${m}</mark>`); });
        hits.push({ s, sec, snip, score: (sec.text.toLowerCase().includes(words[0]) ? 10 : 0) });
      });
    }
    Object.keys(Viz.ALGOS).forEach(k => {
      const d = Viz.ALGOS[k], t = (d.title + d.desc + k + d.cat).toLowerCase();
      if (words.every(w => t.includes(w))) hits.push({ viz: k, d, score: 5 });
    });
    hits.sort((a, b) => b.score - a.score);
    const box = app.querySelector('.results');
    box.innerHTML = hits.length ? hits.slice(0, 50).map(h => h.viz
      ? `<a class="card result" href="#/viz/${h.viz}"><span class="where">可视化</span><h3>${h.d.title}</h3><p>${h.d.desc}</p></a>`
      : `<a class="card result" href="#/s/${h.s.id}${h.sec.id ? '/' + h.sec.id.replace('sec-', '') : ''}"><span class="where">${esc(h.s.name)}</span><h3>${esc(h.sec.text)}</h3><p>…${h.snip}…</p></a>`).join('')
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
    // 同一科目笔记里跳小节：只滚动，不重绘
    if (p0 === 's' && S.view && S.view.id === p1 && S.view.sub === 'notes' && p2 && p2 !== 'map') {
      const t = document.getElementById('sec-' + p2);
      if (t) { t.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    }
    cleanup();
    S.view = null;
    try {
      if (!p0) await home();
      else if (p0 === 's') await subjectPage(p1, p2);
      else if (p0 === 'viz') p1 ? vizPage(p1) : vizList();
      else if (p0 === 'search') await searchPage(parts.slice(1).join('/'));
      else notFound();
    } catch (e) { showErr(e); }
  }

  function showErr(e) {
    const local = location.protocol === 'file:';
    app.innerHTML = `<div class="card err"><b>内容加载失败</b><p class="muted">${esc(e.message || e)}</p>
      ${local ? '<p>直接双击打开 index.html 时浏览器不允许读取笔记文件。请用发布后的网址访问。</p>' : '<p>检查 content 文件夹里的文件名是否和 content/site.json 里写的一致。</p>'}</div>`;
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
      S.site = { title: '学习站', subjects: [] };
      navEl.innerHTML = '';
      return showErr(e);
    }
    document.querySelector('.brand-name').textContent = S.site.title;
    window.addEventListener('hashchange', route);
    route();
  })();
})();
