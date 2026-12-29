/* 页面路由、内容加载、搜索、"在 GitHub 上编辑" 链接、教程式算法区（左目录 / 中正文 / 右导航） */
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
  const sHref = s => s.app ? '#/w' : '#/s/' + s.id;          // 带 app 字段的科目（雅思）打开背单词界面

  function setNav(active) {
    navEl.innerHTML = `<a href="#/" class="${active === 'home' ? 'on' : ''}">首页</a>` +
      S.site.subjects.map(s => `<a href="${sHref(s)}" class="${active === s.id ? 'on' : ''}">${esc(s.name)}</a>`).join('');
  }
  const wctx = { app, store, getText, editBtn };      // 背单词模块（words.js）用到的几样东西

  function hydrate(root) {
    root.querySelectorAll('.viz-embed').forEach(el => {
      let args = {};
      try { args = JSON.parse(el.dataset.args || '{}'); } catch (e) { }
      Viz.mount(el, el.dataset.viz, args);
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
    Files.leave();
    if (window.Figs) Figs.destroyAll();
    if (S.io) { S.io.disconnect(); S.io = null; }
    document.body.className = '';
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
  const algoSubject = () => S.site.subjects.find(s => s.catalog) || { id: 'algorithm', name: '算法', file: 'algorithm.md' };
  const LV = ['', '入门', '进阶', '较难'];

  /* ---------- 教程页框架：左目录、中正文、右导航 ---------- */
  const IC = {
    list: '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M1 2.5h2v2H1zM5 2.5h10v2H5zM1 7h2v2H1zM5 7h10v2H5zM1 11.5h2v2H1zM5 11.5h10v2H5z" fill="currentColor"/></svg>',
    tag: '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M1 1.5v6L8.5 15 15 8.5 7.5 1.5zM4.5 6a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3z" fill="currentColor"/></svg>',
    top: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4"><path d="M4 16l8-8 8 8"/></svg>'
  };
  const lnk = (href, text, on, extra) => `<a href="${href}"${on ? ' class="on"' : ''}${extra || ''}>${on ? IC.tag : ''}${esc(text)}</a>`;
  const okMark = '<i class="ok" title="已学会">✓</i>';
  const sideBox = (title, links) => `<div class="rn-tab">${IC.list}${esc(title)}</div><div class="rn-list">${links}</div>`;
  const tocLinks = heads => heads.filter(x => x.level === 2).map(x => `<a href="#" data-sec="${x.id}">${esc(x.text)}</a>`).join('');

  function algoLeft(c, cur) {
    const sid = algoSubject().id, done = new Set(store.get('done') || []);
    return sideBox('算法教程', lnk(`#/s/${sid}`, '算法教程首页') + lnk(`#/s/${sid}/map`, '算法思维导图', cur === 'map') + lnk(`#/s/${sid}/notes`, '算法速查笔记', cur === 'notes') +
      c.cats.map(cat => `<h4>${esc(cat.name)}</h4>` + cat.items.map(it => `<a href="#/a/${it.id}"${cur === it.id ? ' class="on"' : ''}>${cur === it.id ? IC.tag : ''}${esc(it.name)}${done.has(it.id) ? okMark : ''}</a>`).join('')).join(''));
  }
  const algoRight = c => sideBox('分类导航', c.cats.map(cat => lnk(`#/s/${algoSubject().id}/c-${cat.id}`, cat.name)).join(''));

  const frame = (cls, left, mid, right) => `<div class="rn ${cls}"><aside class="rn-left">${left}</aside><div class="rn-mid">${mid}</div>${right ? `<aside class="rn-right">${right}</aside>` : ''}<div class="rn-mask" data-rn="close"></div></div>
      <button class="rn-menu" data-rn="menu" aria-label="打开目录" title="目录">${IC.list}</button>
      <div class="rn-float"><button data-rn="top" aria-label="返回顶部" title="返回顶部">${IC.top}</button></div>`;

  function tutorial(o) {
    const pn = o.prev || o.next ? `<div class="rn-pn">${o.prev ? `<a href="${o.prev.href}">← ${esc(o.prev.name)}</a>` : '<span></span>'}${o.next ? `<a href="${o.next.href}">${esc(o.next.name)} →</a>` : '<span></span>'}</div>` : '';
    return frame(o.right ? '' : 'no-right', o.left, `<div class="rn-box">${pn}<div class="rn-art">
        <div class="rn-h"><h1>${esc(o.title)}</h1>${o.badge ? `<span class="rn-badge">${esc(o.badge)}</span>` : ''}<span class="grow"></span>${o.tools || ''}</div>
        ${o.toc ? `<details class="rn-toc"><summary>本页目录</summary><div>${o.toc}</div></details>` : ''}
        ${o.body}</div>${pn}</div>`, o.right && o.right + (o.toc ? `<div class="rn-stick">${sideBox('本页目录', o.toc)}</div>` : ''));
  }
  /* 左目录抽屉、返回顶部、当前项滚到可见处 */
  function wireTutorial() {
    const rn = app.querySelector('.rn'), left = app.querySelector('.rn-left'), on = left.querySelector('a.on');
    app.querySelectorAll('[data-rn]').forEach(b => b.addEventListener('click', () => {
      if (b.dataset.rn === 'top') window.scrollTo({ top: 0, behavior: 'smooth' });
      else rn.classList.toggle('open', b.dataset.rn === 'menu' && !rn.classList.contains('open'));
    }));
    left.addEventListener('click', e => { if (e.target.closest('a')) rn.classList.remove('open'); });
    if (on) left.scrollTop = on.offsetTop - left.clientHeight / 2;
  }
  /* 代码块套上"实例"框：标题 + 复制 + 跳到动画 */
  const LANG = { python: 'Python 3', py: 'Python 3', cpp: 'C++', 'c++': 'C++', c: 'C', bash: '命令行', sh: '命令行', js: 'JavaScript', javascript: 'JavaScript' };
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) { }
    const t = document.createElement('textarea');
    t.value = text; document.body.appendChild(t); t.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { }
    t.remove();
    return ok;
  }
  function decorate(article) {
    const viz = article.querySelector('.viz-embed');
    article.querySelectorAll('pre.code').forEach(pre => {
      const l = pre.querySelector('.code-lang'), name = l && LANG[l.textContent];
      if (!name) return;
      const box = document.createElement('div');
      box.className = 'example';
      box.innerHTML = `<div class="ex-h"><b>实例（${name}）</b><button class="ex-copy">复制代码</button></div>`;
      pre.replaceWith(box); box.appendChild(pre); l.remove();
      const cp = box.querySelector('.ex-copy');
      cp.addEventListener('click', async () => {
        cp.textContent = await copyText(pre.querySelector('code').textContent) ? '已复制 ✓' : '复制失败';
        setTimeout(() => { cp.textContent = '复制代码'; }, 1500);
      });
      if (viz) {
        const b = document.createElement('button');
        b.className = 'tryit'; b.textContent = '看动画演示 »';
        b.addEventListener('click', () => viz.scrollIntoView({ behavior: 'smooth', block: 'start' }));
        box.appendChild(b);
      }
    });
  }
  function showArticle(html, emptyMsg) {
    const article = app.querySelector('.md');
    article.innerHTML = html || `<p class="muted">${emptyMsg || ''}</p>`;
    const h1 = article.firstElementChild;
    if (h1 && h1.tagName === 'H1') h1.remove();          // 标题已经显示在上面
    hydrate(article);
    decorate(article);
  }

  /* 目录点击跳转 + 当前小节高亮 */
  function wireToc(heads, hashOf, onPick) {
    app.querySelectorAll('[data-sec]').forEach(a => a.addEventListener('click', e => {
      e.preventDefault();
      const t = document.getElementById(a.dataset.sec), det = a.closest('details');
      if (det) det.open = false;
      if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
      history.replaceState(null, '', hashOf(a.dataset.sec.replace('sec-', '')));
      if (onPick) onPick(a.dataset.sec);
    }));
    const links = [...app.querySelectorAll('.rn-left a[data-sec], .rn-right a[data-sec]')];
    if (links.length && 'IntersectionObserver' in window) {
      const hs = heads.filter(x => x.level === 2).map(x => document.getElementById(x.id)).filter(Boolean);
      S.io = new IntersectionObserver(() => {             // 有标题进出时，取"已经滚过上方 30%"的最后一个，往回滚也对
        let cur = null;
        hs.forEach(h => { if (h.getBoundingClientRect().top < innerHeight * 0.3) cur = h.id; });
        links.forEach(l => l.classList.toggle('on', l.dataset.sec === cur));
      }, { rootMargin: '0px 0px -70% 0px' });
      hs.forEach(h => S.io.observe(h));
    }
  }
  function jump(sub) {
    const t = sub != null && sub !== '' && document.getElementById('sec-' + sub);
    if (t) setTimeout(() => t.scrollIntoView({ block: 'start' }), 30);
    else window.scrollTo(0, 0);
    return !!t;
  }

  /* ---------- 首页 ---------- */
  async function home() {
    setNav('home');
    document.title = S.site.title;
    const h = new Date().getHours();
    const hi = h < 6 ? '夜深了' : h < 11 ? '早上好' : h < 14 ? '中午好' : h < 18 ? '下午好' : '晚上好';
    const last = store.get('last');
    let cont = '';
    if (last && last.a) cont = `<a class="btn primary" href="#/a/${last.a}${last.sec ? '/' + last.sec : ''}">继续：${esc(last.title || '')}</a>`;
    else if (last && subject(last.id) && !subject(last.id).app) cont = `<a class="btn primary" href="#/s/${last.id}${last.sec != null ? '/' + last.sec : ''}">继续：${esc(subject(last.id).name)}${last.title ? ' · ' + esc(last.title) : ''}</a>`;
    app.innerHTML = `
      <section class="hero"><h1>${hi}，今天学点什么？</h1><p>${esc(S.site.subtitle || '')}</p>
        ${cont ? `<div class="continue">${cont}</div>` : ''}
      </section>
      <a class="card w-home" href="#/w"><span class="badge" style="background:var(--mm3)">词</span><span class="t"><b>今日单词</b><span class="muted" id="w-sum">&nbsp;</span></span><span class="btn primary">去背单词</span></a>
      <div class="grid">
        ${S.site.subjects.map(s => `<a class="card sub-card" href="${sHref(s)}">
            <span class="badge" style="background:${color(s.id)}">${esc(s.badge || [...s.name][0])}</span>
            <h3>${esc(s.name)}</h3><p>${esc(s.desc || '')}</p><span class="meta" data-count="${s.id}">&nbsp;</span></a>`).join('')}
      </div>
      <div class="card tips"><h3>怎么加内容</h3><ol>
        <li>进入任意页面，点「✎ 编辑」，会打开 GitHub 的在线编辑器（手机也能用，第一次要登录 GitHub）。</li>
        <li>用 Markdown 写：<code>## 标题</code> 新建一节，<code>- </code> 列表，<code>\`\`\`python</code> 代码块，<code>$x^2$</code> 写公式。</li>
        <li>点「Commit changes」保存，约 1 分钟后刷新网页、打开 App 就能看到。</li>
      </ol></div>`;
    Words.summary(wctx).then(w => {
      const el = document.getElementById('w-sum'), c = app.querySelector('[data-count="ielts"]');
      if (el) el.textContent = w.due + w.fresh ? `复习 ${w.due} 个 · 新词 ${w.fresh} 个${w.streak ? ` · 连续 ${w.streak} 天` : ''}` : `今天完成了 ✓ 连续 ${w.streak} 天`;
      if (c) c.textContent = `${w.total} 个单词 · 学过 ${w.learned} 个`;
    }).catch(() => { });
    S.site.subjects.filter(s => !s.app).forEach(async s => {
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

  /* ---------- 普通科目页（编程、资料……） ---------- */
  async function subjectPage(id, sub) {
    const s = subject(id);
    if (!s) return notFound();
    if (s.catalog) return catalogPage(s, sub);
    setNav(id);
    document.title = `${s.name} · ${S.site.title}`;
    const { html, heads } = MD.parse(await getText('content/' + s.file));
    const isMap = sub === 'map';
    const tabs = `<span class="seg"><a href="#/s/${id}" class="${isMap ? '' : 'on'}">${s.files ? '全部' : '笔记'}</a><a href="#/s/${id}/map" class="${isMap ? 'on' : ''}">思维导图</a></span>`;
    const left = sideBox(s.name + (s.files ? '分类' : '笔记'), isMap ? heads.filter(x => x.level === 2).map(x => lnk(`#/s/${id}/${x.id.replace('sec-', '')}`, x.text)).join('') : tocLinks(heads));
    app.innerHTML = tutorial({ left, title: s.name, tools: tabs + editBtn(s.file), body: isMap ? '<div id="mm"></div><p class="muted">导图由笔记里的标题自动生成，改标题，导图跟着变。</p>' : '<article class="md"></article>' });
    wireTutorial();
    if (isMap) {
      MindMap.mount(document.getElementById('mm'), MindMap.fromHeads(s.name, heads.filter(x => x.level <= 4)), { full: true, onNavigate: sid => { location.hash = `#/s/${id}/${sid.replace('sec-', '')}`; } });
      S.view = { id, sub: 'map' };
      return;
    }
    showArticle(html, '这个科目还没有内容，点右上角「编辑」开始写吧。');
    if (s.files) await Files.mount({ store, article: app.querySelector('.md'), left: app.querySelector('.rn-left .rn-list'), user: (repo() || {}).user });
    wireToc(heads, n => `#/s/${id}/${n}`, sec => remember(id, sec, heads));
    remember(id, jump(sub) ? 'sec-' + sub : null, heads);
    S.view = { id, sub: 'notes' };
  }

  function remember(id, sec, heads) {
    const h = sec && heads.find(x => x.id === sec);
    store.set('last', { id, sec: h ? sec.replace('sec-', '') : null, title: h ? h.text : '' });
  }

  /* ---------- 算法教程首页 / 导图 / 速查笔记 ---------- */
  function abbr(it) {
    if (/^A-star/i.test(it.en)) return 'A*';
    const w = (it.en || it.name).split(/[\s-]+/).filter(Boolean);
    return w.length > 1 ? w.map(x => x[0]).join('').toUpperCase().slice(0, 3) : w[0].slice(0, 2);
  }
  async function catalogPage(s, sub) {
    setNav(s.id);
    const c = await catalog(), home = `#/s/${s.id}`;
    if (sub === 'map') {
      document.title = `算法思维导图 · ${S.site.title}`;
      app.innerHTML = tutorial({ left: algoLeft(c, 'map'), right: algoRight(c), title: '算法思维导图', body: '<div id="mm"></div><p class="muted">点末端的算法名直接打开教程。</p>', prev: { href: home, name: '算法教程首页' }, next: { href: home + '/notes', name: '算法速查笔记' } });
      wireTutorial();
      const heads = [];
      c.cats.forEach(cat => { heads.push({ level: 2, text: cat.name, id: 'c:' + cat.id }); cat.items.forEach(it => heads.push({ level: 3, text: it.name, id: 'a:' + it.id })); });
      MindMap.mount(document.getElementById('mm'), MindMap.fromHeads(s.name, heads), { full: true, onNavigate: sid => { if (sid.startsWith('a:')) location.hash = '#/a/' + sid.slice(2); } });
      window.scrollTo(0, 0);
      S.view = { id: s.id, sub: 'map' };
      return;
    }
    if (sub === 'notes' || /^\d+$/.test(sub || '')) {
      document.title = `算法速查笔记 · ${S.site.title}`;
      const { html, heads } = MD.parse(await getText('content/' + s.file));
      app.innerHTML = tutorial({ left: algoLeft(c, 'notes'), right: algoRight(c), toc: tocLinks(heads), title: '算法速查笔记', tools: editBtn(s.file), body: '<article class="md"></article>', prev: { href: home + '/map', name: '算法思维导图' }, next: { href: '#/a/' + c.list[0].id, name: c.list[0].name } });
      wireTutorial();
      showArticle(html);
      wireToc(heads, n => `${home}/${n}`);
      jump(sub);
      S.view = { id: s.id, sub: 'notes' };
      return;
    }
    document.title = `算法教程 · ${S.site.title}`;
    const done = new Set(store.get('done') || []), nDone = c.list.filter(it => done.has(it.id)).length, eu = editUrl('algos.json');
    const item = (href, col, ic, title, desc, ok) => `<a class="rn-item" href="${href}"${/^https/.test(href) ? ' target="_blank" rel="noopener"' : ''}><h4>【${esc(title)}】${ok ? okMark : ''}</h4><span class="pic" style="background:${col}">${esc(ic)}</span><p>${esc(desc || '')}</p></a>`;
    const panel = (id, name, desc, items) => `<section class="rn-box rn-cat" id="cat-${id}"><h2>${IC.list}${esc(name)}<span>${esc(desc || '')}</span></h2><div class="rn-items">${items}</div></section>`;
    app.innerHTML = frame('home',
      sideBox('全部教程', c.cats.concat({ id: 'more', name: '速查与工具' }).map(cat => lnk(`${home}/c-${cat.id}`, cat.name, false, ` data-cat="${cat.id}"`)).join('')),
      c.cats.map(cat => panel(cat.id, cat.name, cat.desc, cat.items.map(it => item('#/a/' + it.id, cat.color, abbr(it), '学习 ' + it.name, it.sum, done.has(it.id))).join(''))).join('') +
      panel('more', '速查与工具', `共 ${c.list.length} 个算法，已学会 ${nDone} 个`, item(home + '/notes', 'var(--mm1)', '查', '速查笔记', '复杂度对照表、二分模板、刷题记录。') +
        item(home + '/map', 'var(--mm3)', '图', '思维导图', '全部算法的分类导图，点名字直接打开教程。') + (eu ? item(eu, 'var(--mm4)', '编', '编辑目录', '在 GitHub 上增加或调整算法条目。') : '')));
    wireTutorial();
    const toCat = (id, smooth) => { const t = document.getElementById('cat-' + id); if (t) t.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' }); };
    app.querySelectorAll('[data-cat]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); toCat(a.dataset.cat, true); history.replaceState(null, '', a.getAttribute('href')); }));
    if (sub && sub.startsWith('c-')) setTimeout(() => toCat(sub.slice(2)), 30);
    else window.scrollTo(0, 0);
    S.view = { id: s.id, sub: 'cat' };
  }

  /* ---------- 算法教程正文 ---------- */
  async function algoPage(id, sub) {
    const c = await catalog(), it = c.byId[id];
    if (!it) return notFound();
    const sid = algoSubject();
    setNav(sid.id);
    document.title = `${it.name} · ${S.site.title}`;
    const file = `algo/${id}.md`;
    const { html, heads } = MD.parse(await getText('content/' + file));
    const i = c.list.indexOf(it), ref = x => x && { href: '#/a/' + x.id, name: x.name };
    app.innerHTML = tutorial({
      left: algoLeft(c, id), right: algoRight(c), toc: tocLinks(heads), title: it.name, badge: (it.tags || [])[0], tools: editBtn(file),
      prev: ref(c.list[i - 1]) || { href: `#/s/${sid.id}/notes`, name: '算法速查笔记' }, next: ref(c.list[i + 1]),
      body: `<p class="rn-en">${[it.en, LV[it.level || 1]].concat((it.tags || []).slice(1)).filter(Boolean).map(esc).join(' · ')}</p><article class="md"></article><div class="rn-done" id="done"></div>`
    });
    wireTutorial();
    showArticle(html, '这个算法还没写内容，点右上角「编辑」开始写吧。');
    const box = document.getElementById('done');
    const drawDone = () => {
      const ok = (store.get('done') || []).includes(id);
      box.innerHTML = `<span>${ok ? '已经标记为学会了 ✓' : '看完、代码自己敲过一遍了？'}</span><button class="tryit">${ok ? '取消标记' : '标记为已学会'}</button>`;
      box.querySelector('button').addEventListener('click', () => {
        const d = new Set(store.get('done') || []);
        d.has(id) ? d.delete(id) : d.add(id);
        store.set('done', [...d]);
        const left = app.querySelector('.rn-left'), y = left.scrollTop;
        left.innerHTML = algoLeft(c, id); left.scrollTop = y;
        drawDone();
      });
    };
    drawDone();
    const rem = sec => { const hh = sec && heads.find(x => x.id === sec); store.set('last', { a: id, sec: hh ? sec.replace('sec-', '') : null, title: it.name + (hh ? ' · ' + hh.text : '') }); };
    wireToc(heads, n => `#/a/${id}/${n}`, rem);
    rem(jump(sub) ? 'sec-' + sub : null);
    S.view = { a: id };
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
      hits.push({ href: base.href(sec.id), where: base.where, title: sec.id ? sec.text : base.title, snip: '…' + snip + '…', score: (sec.text.toLowerCase().includes(words[0]) ? 10 : 0) + (base.bonus || 0) });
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
    try { hits = hits.concat(await Words.search(wctx, words)); } catch (e) { }
    try { hits = hits.concat((await Files.search(store, words)).map(h => ({ ...h, snip: esc(h.snip) }))); } catch (e) { }
    hits.sort((a, b) => b.score - a.score);
    const box = app.querySelector('.results');
    if (!box) return;                                    // 没搜完就离开了这一页
    box.innerHTML = hits.length ? hits.slice(0, 60).map(h => `<a class="card result" href="${h.href}"><span class="where">${esc(h.where)}</span><h3>${esc(h.title)}</h3><p>${h.snip}</p></a>`).join('')
      : '<div class="empty">没找到相关内容</div>';
    window.scrollTo(0, 0);
  }

  function notFound() {
    app.innerHTML = '<div class="empty">页面不存在，<a href="#/">回首页</a></div>';
  }

  /* ---------- 路由 ---------- */
  async function route() {
    const parts = decodeURIComponent(location.hash.replace(/^#\/?/, '')).split('/');
    let [p0, p1, p2] = parts;
    // 旧的"可视化"独立页面已并进各算法教程，老链接转过去
    if (p0 === 'viz') { location.replace(p1 && Viz.ALGOS[p1] ? '#/a/' + p1 : '#/s/algorithm'); return; }
    // 雅思科目的笔记在背单词界面的"备考"里
    const sj = p0 === 's' && subject(p1);
    if (sj && sj.app) { p0 = 'w'; p1 = !p2 ? 'notes' : p2 === 'map' ? 'map' : 'sec'; }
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
      else if (p0 === 'w') { setNav('ielts'); document.title = `雅思单词 · ${S.site.title}`; document.body.className = 'wa'; await Words.page(wctx, p1, p2); }
      else if (p0 === 'f') { const s = S.site.subjects.find(x => x.files); setNav(s && s.id); await Files.view({ app, store, back: s ? '#/s/' + s.id : '#/' }, parts.slice(1).join('/')); }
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
    const t = S.site.title;
    document.querySelector('.brand-name').innerHTML = t.length > 5 ? `${esc(t.slice(0, -3))}<i>${esc(t.slice(-3))}</i>` : esc(t);
    window.addEventListener('hashchange', route);
    route();
  })();
})();
