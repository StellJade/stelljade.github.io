/* 资料文件：按分类上传、列表、网页内打开（PDF / Word / Excel / 图片 / 文本 / 音视频）
   先存这台设备（IndexedDB），连接了自己的私有仓库后自动传到云端，换设备也能看 */
(function () {
  const esc = MD.esc;
  const LOCAL = /^(127\.0\.0\.1|localhost)$/.test(location.hostname);      // 本地预览时用线上那份组件
  const VENDOR = LOCAL ? 'https://stelljade.github.io/assets/vendor/' : new URL('assets/vendor/', document.baseURI).href;
  const MAX = 40 * 1048576, CACHE_MAX = 400 * 1048576;
  const UA = navigator.userAgent, APP = /ToTheTop\//.test(UA), OLD_APP = /ToTheTop\/(1|2\.0)/.test(UA);

  const KINDS = {
    pdf: ['PDF', '#c43d33', 'pdf'], docx: ['W', '#2b5fb4', 'docx'], doc: ['W', '#2b5fb4', 'olddoc'],
    xlsx: ['X', '#1f7a47', 'sheet'], xlsm: ['X', '#1f7a47', 'sheet'], xls: ['X', '#1f7a47', 'sheet'], csv: ['X', '#1f7a47', 'sheet'],
    pptx: ['P', '#b8532a', ''], ppt: ['P', '#b8532a', ''],
    md: ['MD', '#5a6472', 'md'], mp3: ['♪', '#7a4bb0', 'audio'], m4a: ['♪', '#7a4bb0', 'audio'], wav: ['♪', '#7a4bb0', 'audio'], mp4: ['▶', '#7a4bb0', 'video'], webm: ['▶', '#7a4bb0', 'video']
  };
  'png jpg jpeg gif webp bmp svg'.split(' ').forEach(e => { KINDS[e] = ['图', '#0f7c8a', 'img']; });
  'txt log json py c cpp h js ts java sh yaml yml xml ini tex html htm css'.split(' ').forEach(e => { KINDS[e] = ['文', '#5a6472', 'text']; });
  const MIME = { pdf: 'application/pdf', svg: 'image/svg+xml', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', mp4: 'video/mp4', webm: 'video/webm' };
  const extOf = n => (n.match(/\.([a-z0-9]+)$/i) || ['', ''])[1].toLowerCase();
  const kindOf = n => KINDS[extOf(n)] || ['?', '#5a6472', ''];
  const size = n => n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
  const clean = s => String(s).replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').trim().replace(/^\.+/, '').slice(-120) || '未命名';
  const err = m => new Error(m);

  /* ---------- 本机存储 ---------- */
  let dbp = null;
  const db = () => dbp || (dbp = new Promise((ok, no) => {
    const r = indexedDB.open('tothetop-files', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('local', { keyPath: 'id' }); r.result.createObjectStore('cache', { keyPath: 'sha' }); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => { dbp = null; no(r.error); };
  }));
  async function tx(name, mode, fn) {
    const d = await db();
    return new Promise((ok, no) => {
      const t = d.transaction(name, mode), q = fn(t.objectStore(name));
      t.oncomplete = () => ok(q && q.result);
      t.onerror = t.onabort = () => no(t.error || err('本机存储空间不够'));
    });
  }
  async function keep(sha, blob) {                         // 看过的云端文件留一份，下次秒开、断网也能看
    try {
      await tx('cache', 'readwrite', s => s.put({ sha, blob, size: blob.size, time: Date.now() }));
      const all = (await tx('cache', 'readonly', s => s.getAll())).sort((a, b) => b.time - a.time);
      let sum = 0;
      const old = all.filter(x => (sum += x.size) > CACHE_MAX);
      if (old.length) await tx('cache', 'readwrite', s => { old.forEach(x => s.delete(x.sha)); });
    } catch (e) { /* 存不下就算了，下次再下载 */ }
  }

  /* ---------- 云端（GitHub 私有仓库） ---------- */
  const F = { store: null, cloud: [], local: [], ver: 0, note: '', busy: false, msg: {}, form: false };
  const conf = () => F.store.get('gh');
  const enc = p => p.split('/').map(encodeURIComponent).join('/');
  const why = code => err({
    401: '令牌不对或者已经过期，重新连接一次', 403: '令牌没有读写权限：Contents 要选 Read and write', 404: '找不到这个仓库，或者令牌没有勾选它',
    409: '仓库正忙，稍后再试', 413: '文件太大，GitHub 不收', 422: '云端已经有同名文件，刷新后再试'
  }[code] || `GitHub 返回错误 ${code}，稍后再试`);
  async function api(path, o, c) {
    c = c || conf();
    let r;
    try {
      r = await fetch('https://api.github.com/repos/' + c.repo + path, { cache: 'no-store', ...o, headers: { Authorization: 'Bearer ' + c.token, Accept: (o && o.accept) || 'application/vnd.github+json' } });
    } catch (e) { throw err('连不上 GitHub，检查网络后再试'); }
    if (!r.ok) { const x = why(r.status); x.code = r.status; throw x; }
    return r;
  }
  function toItem(path, sha, bytes) {
    const i = path.indexOf('/');
    return { id: path, cat: i < 0 ? '其他' : path.slice(0, i), name: path.slice(path.lastIndexOf('/') + 1), sha, size: bytes };
  }
  async function loadCloud() {
    const c = conf(), ver = F.ver;
    if (!c) { F.cloud = []; return; }
    try {
      const j = await (await api(`/git/trees/${encodeURIComponent(c.branch || 'main')}?recursive=1`)).json();
      if (ver !== F.ver) return loadCloud();                // 读清单期间又传了或删了文件，这份清单已经旧了
      F.cloud = j.tree.filter(t => t.type === 'blob' && !/^(\.|README\.md$)/i.test(t.path)).map(t => toItem(t.path, t.sha, t.size));
    } catch (e) {
      if (e.code !== 409) throw e;                          // 409 = 仓库还是空的
      if (ver !== F.ver) return loadCloud();
      F.cloud = [];
    }
    F.store.set('ghlist', F.cloud);
  }
  const b64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => no(err('文件读取失败')); r.readAsDataURL(blob); });
  async function push(it) {
    const c = conf(), body = JSON.stringify({ message: '上传 ' + it.name, content: await b64(it.blob) });
    const j = await new Promise((ok, no) => {               // 用 XHR 才有上传进度
      const x = new XMLHttpRequest();
      x.open('PUT', `https://api.github.com/repos/${c.repo}/contents/${enc(it.id)}`);
      x.setRequestHeader('Authorization', 'Bearer ' + c.token);
      x.setRequestHeader('Accept', 'application/vnd.github+json');
      x.upload.onprogress = e => { if (e.lengthComputable) prog(it, Math.min(99, Math.round(e.loaded / e.total * 100))); };
      x.onload = () => x.status < 300 ? ok(JSON.parse(x.responseText)) : no(why(x.status));
      x.onerror = () => no(err('上传中断，检查网络后再试'));
      x.send(body);
    });
    F.ver++;
    await keep(j.content.sha, it.blob);
    await tx('local', 'readwrite', s => s.delete(it.id));
    F.local = F.local.filter(x => x.id !== it.id);
    F.cloud = F.cloud.filter(x => x.id !== it.id).concat(toItem(it.id, j.content.sha, it.size));
    F.store.set('ghlist', F.cloud);
  }
  function prog(it, p) {
    it.prog = p;
    const el = page && [...page.article.querySelectorAll('.fitem')].find(a => a.dataset.id === it.id);
    if (el) el.querySelector('small').textContent = `上传中 ${p}%`;
  }
  async function pushAll() {
    if (F.busy || !conf()) return;
    F.busy = true; F.note = '';
    try {
      while (F.local.length && conf()) { const it = F.local[0]; prog(it, 0); draw(); await push(it); }
    } catch (e) { F.note = e.message + '。没传上去的文件还在这台设备上，没有丢。'; }
    F.local.forEach(x => { delete x.prog; });
    F.busy = false;
    draw();
  }

  let first = null;
  const ensure = store => {                                 // 本机清单只读一次；云端清单先用上次的，再刷新
    F.store = store;
    return first || (first = (async () => {
      try { F.local = await tx('local', 'readonly', s => s.getAll()); } catch (e) { F.note = '这个浏览器不让网页存文件（可能开了无痕模式）'; }
      if (conf()) F.cloud = store.get('ghlist') || [];
    })());
  };
  async function refresh() {
    if (!conf()) return;
    try { await loadCloud(); F.note = ''; } catch (e) { F.note = e.message; }
    draw();
  }

  /* ---------- 上传 ---------- */
  async function broken(f) {                                // 看文件头：被加密软件处理过、或已损坏的，传上去也打不开
    const b = new Uint8Array(await f.slice(0, 1024).arrayBuffer()), ext = extOf(f.name);
    const at = s => String.fromCharCode(...b).includes(s), zip = b[0] === 0x50 && b[1] === 0x4b, ole = b[0] === 0xd0 && b[1] === 0xcf;
    if (/^(docx|xlsx|xlsm|pptx)$/.test(ext) && ole) return '设了打开密码，先去掉密码再传';
    if ((ext === 'pdf' && !at('%PDF')) || (/^(docx|xlsx|xlsm|pptx)$/.test(ext) && !zip) || (/^(doc|ppt)$/.test(ext) && !ole && !zip && !at('{\\rtf')))
      return '内容是加密的或已损坏，传上去也打不开（公司电脑上的文件常这样）';
    return '';
  }
  async function add(cat, files) {
    const bad = [];
    for (const f of files) {
      if (!f.size) { bad.push(`${f.name}：是空文件`); continue; }
      if (f.size > MAX) { bad.push(`${f.name}：${size(f.size)}，超过 40 MB`); continue; }
      let b = '';
      try { b = await broken(f); } catch (e) { b = '读取失败'; }
      if (b) { bad.push(`${f.name}：${b}`); continue; }
      let name = clean(f.name), n = 2;
      const dot = name.lastIndexOf('.'), stem = dot > 0 ? name.slice(0, dot) : name, tail = dot > 0 ? name.slice(dot) : '';
      while (find(cat + '/' + name)) name = `${stem} (${n++})${tail}`;    // 同名不覆盖，自动加序号
      const it = { id: cat + '/' + name, cat, name, size: f.size, time: Date.now(), blob: new Blob([f], { type: f.type }) };
      try { await tx('local', 'readwrite', s => s.put(it)); F.local.push(it); } catch (e) { bad.push(`${f.name}：本机存储空间不够`); }
    }
    F.msg[cat] = bad.length ? '没有上传：' + bad.join('；') : '';
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
    draw();
    pushAll();
  }
  async function del(it) {
    try {
      if (it.sha) {
        await api('/contents/' + enc(it.id), { method: 'DELETE', body: JSON.stringify({ message: '删除 ' + it.name, sha: it.sha }) });
        F.ver++;
        F.cloud = F.cloud.filter(x => x !== it); F.store.set('ghlist', F.cloud);
        tx('cache', 'readwrite', s => s.delete(it.sha)).catch(() => { });
      } else {
        await tx('local', 'readwrite', s => s.delete(it.id));
        F.local = F.local.filter(x => x !== it);
      }
      F.msg[it.cat] = '';
    } catch (e) { F.msg[it.cat] = '没删掉：' + e.message; }
    draw();
  }
  const all = () => F.local.concat(F.cloud);
  const find = id => all().find(x => x.id === id);

  /* ---------- 资料页 ---------- */
  let page = null;
  function mount(o) {                                       // o: { store, article, heads, left, user }
    page = o;
    const top = document.createElement('div');
    top.className = 'fcloud';
    const h2 = [...o.article.querySelectorAll('h2')];
    h2[0] ? h2[0].before(top) : o.article.append(top);
    o.own = [];
    h2.forEach(h => {
      const cat = clean(h.textContent);
      if (o.own.includes(cat)) return;
      o.own.push(cat);
      const b = document.createElement('div');
      b.className = 'fbox'; b.dataset.cat = cat;
      h.after(b);
    });
    o.extra = document.createElement('div');
    o.article.append(o.extra);
    o.top = top;
    wire(o.article);
    return ensure(o.store).then(() => { draw(); refresh().then(() => { if (F.local.length) pushAll(); }); });
  }

  function draw() {
    if (!page || !page.article.isConnected) return;
    const c = conf(), n = F.cloud.length, sum = F.cloud.reduce((a, x) => a + x.size, 0);
    if (!page.top.contains(document.activeElement) || document.activeElement.tagName !== 'INPUT') page.top.innerHTML = (c
      ? `<p><b>云端已连接</b>${esc(c.repo)}，${n} 个文件${n ? '，共 ' + size(sum) : ''}${F.local.length ? `；还有 ${F.local.length} 个只在这台设备` : ''}</p>
         <div class="fbtns">${F.local.length && !F.busy ? '<button class="btn" data-f="push">上传到云端</button>' : ''}<button class="btn" data-f="refresh">刷新</button><button class="btn" data-f="token">复制令牌给另一台设备</button><button class="btn" data-f="off">断开</button></div>`
      : `<p><b>现在只存在这台设备</b>上传后马上能打开。想让手机和电脑都能看，连接一次云端。</p>
         <div class="fbtns"><button class="btn primary" data-f="form">${F.form ? '收起' : '连接云端'}</button></div>`) +
      (F.note ? `<p class="fwarn">${esc(F.note)}</p>` : '') + (F.form && !c ? formHtml() : '') +
      '<form class="fnew"><input name="cat" placeholder="新分类的名字" maxlength="30" autocomplete="off" aria-label="新分类的名字"><button class="btn">新建分类</button></form>';

    const made = F.store.get('fcats') || [];
    const extra = [...new Set(made.concat(all().map(x => x.cat)))].filter(x => !page.own.includes(x));
    page.extra.innerHTML = extra.map((x, i) => `<h2 id="sec-x${i}">${esc(x)}</h2><div class="fbox" data-cat="${esc(x)}"></div>`).join('');
    page.left.querySelectorAll('[data-x]').forEach(a => a.remove());
    extra.forEach((x, i) => {
      const a = document.createElement('a');
      a.href = '#'; a.dataset.x = i; a.textContent = x;
      a.addEventListener('click', e => { e.preventDefault(); document.getElementById('sec-x' + i).scrollIntoView({ behavior: 'smooth', block: 'start' }); });
      page.left.append(a);
    });
    page.article.querySelectorAll('.fbox').forEach(b => {
      const cat = b.dataset.cat, list = all().filter(x => x.cat === cat).sort((a, z) => a.name.localeCompare(z.name, 'zh-CN', { numeric: true }));
      b.innerHTML = list.map(x => {
        const k = kindOf(x.name), st = x.prog != null ? `上传中 ${x.prog}%` : size(x.size) + (x.sha ? '' : c ? ' · 还没传到云端' : '');
        return `<div class="frow"><a class="fitem" data-id="${esc(x.id)}" href="#/f/${encodeURIComponent(x.id)}"><span class="fic" style="background:${k[1]}">${k[0]}</span><span class="fnm">${esc(x.name)}<small>${st}</small></span></a>${x.prog != null ? '' : `<button class="fdel" data-f="del" data-id="${esc(x.id)}" aria-label="删除 ${esc(x.name)}">删除</button>`}</div>`;
      }).join('') + (F.msg[cat] ? `<p class="fwarn">${esc(F.msg[cat])}</p>` : '') +
        `<div class="fup"><label class="btn"><input type="file" multiple data-up="${esc(cat)}" aria-label="上传到${esc(cat)}">上传文件</label>${list.length ? '' : '<span>PDF、Word、Excel、图片、音频都行，单个不超过 40 MB</span>'}${!list.length && made.includes(cat) && !page.own.includes(cat) ? `<button class="fdel" data-f="delcat" data-id="${esc(cat)}">删除这个分类</button>` : ''}</div>`;
    });
  }
  function formHtml() {
    const u = page.user || '';
    const mk = `https://github.com/new?name=study-files&visibility=private&description=${encodeURIComponent('学习资料')}`;
    const tk = 'https://github.com/settings/personal-access-tokens/new?name=tothetop&description=study-files&contents=write&expires_in=365' + (u ? '&target_name=' + encodeURIComponent(u) : '');
    return `<ol class="fsteps">
      <li><a href="${esc(mk)}" target="_blank" rel="noopener">打开新建仓库页</a>，名字用 study-files，选 <b>Private</b>（私有，只有你能看），点最下面的绿色按钮。</li>
      <li><a href="${esc(tk)}" target="_blank" rel="noopener">打开生成令牌页</a>：Repository access 选 <b>Only select repositories</b> 并勾上 study-files；Permissions 里 Contents 是 <b>Read and write</b>；点 Generate token，复制那串字。</li>
      <li>粘贴到这里：<form class="fconn"><input name="repo" value="${esc(u ? u + '/study-files' : '')}" placeholder="用户名/study-files" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="仓库"><input name="token" type="password" placeholder="令牌 github_pat_…" autocomplete="off" aria-label="令牌"><button class="btn primary">连接</button><p class="fwarn" hidden></p></form></li>
      </ol><p class="fhint">令牌相当于这个仓库的钥匙，只保存在这台设备的浏览器里，别发给别人。只放个人学习资料，不要放公司文件。</p>`;
  }
  async function connect(form) {
    const repo = form.repo.value.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/(\.git)?\/*$/, ''), token = form.token.value.trim();
    const w = form.querySelector('.fwarn'), b = form.querySelector('button'), say = m => { w.textContent = m; w.hidden = !m; };
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return say('仓库要写成 用户名/study-files');
    if (!token) return say('还没粘贴令牌');
    b.disabled = true; b.textContent = '连接中…'; say('');
    try {
      const j = await (await api('', {}, { repo, token })).json();
      if (!j.private) throw err('这个仓库是公开的，谁都能看到里面的文件。到仓库的 Settings 里改成 Private 再连');
      F.store.set('gh', { repo: j.full_name, token, branch: j.default_branch });
      F.form = false;
      form.token.blur(); b.blur();
      await refresh();
      pushAll();
    } catch (e) { say(e.message); }
    b.disabled = false; b.textContent = '连接';
  }
  function sure(b, fn) {                                    // 再点一次才真的执行
    if (b.dataset.sure) return fn();
    const t = b.textContent;
    b.dataset.sure = 1; b.textContent = '再点一次确定'; b.classList.add('sure');
    setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = t; b.classList.remove('sure'); } }, 3000);
  }
  function wire(root) {
    root.addEventListener('click', async e => {
      const up = e.target.closest('.fup label');
      if (up && OLD_APP) { e.preventDefault(); F.msg[up.querySelector('input').dataset.up] = '手机 App 要更新到 2.1 才能选文件。也可以用手机浏览器打开网址上传，App 里照样能看。'; return draw(); }
      const b = e.target.closest('[data-f]');
      if (!b) return;
      const f = b.dataset.f;
      if (f === 'form') { F.form = !F.form; b.blur(); draw(); }
      else if (f === 'push') pushAll();
      else if (f === 'refresh') { b.textContent = '刷新中…'; refresh(); }
      else if (f === 'token') { let ok = true; try { await navigator.clipboard.writeText(conf().token); } catch (x) { ok = false; } b.textContent = ok ? '已复制 ✓' : '复制失败'; }
      else if (f === 'off') sure(b, () => { F.store.set('gh', null); F.store.set('ghlist', null); F.cloud = []; F.note = ''; tx('cache', 'readwrite', s => s.clear()).catch(() => { }); draw(); });
      else if (f === 'del') sure(b, () => { const it = find(b.dataset.id); b.disabled = true; b.textContent = '删除中…'; if (it) del(it); });
      else if (f === 'delcat') { F.store.set('fcats', (F.store.get('fcats') || []).filter(x => x !== b.dataset.id)); draw(); }
    });
    root.addEventListener('change', e => { const c = e.target.dataset.up; if (c && e.target.files.length) add(c, [...e.target.files]); });
    root.addEventListener('submit', e => {
      e.preventDefault();
      if (e.target.matches('.fconn')) return connect(e.target);
      const v = e.target.cat.value.trim();
      if (!v) return;
      const n = clean(v), made = F.store.get('fcats') || [];
      e.target.cat.blur();
      if (!made.includes(n) && !page.own.includes(n)) F.store.set('fcats', made.concat(n));
      draw();
      const box = [...page.article.querySelectorAll('.fbox')].find(x => x.dataset.cat === n);
      if (box) box.previousElementSibling.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    const over = (e, on) => { const x = e.target.closest && e.target.closest('.fbox'); if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); if (x) x.classList.toggle('drop', on); } return x; };
    root.addEventListener('dragover', e => over(e, true));
    root.addEventListener('dragleave', e => over(e, false));
    root.addEventListener('drop', e => { const x = over(e, false); if (x && e.dataTransfer.files.length) add(x.dataset.cat, [...e.dataTransfer.files]); });
  }

  /* ---------- 打开文件 ---------- */
  let V = null;                                             // 当前打开的文件：{ clean: [], zoom }
  async function getBlob(it, onp) {
    if (!it.sha) return it.blob;
    try { const c = await tx('cache', 'readonly', s => s.get(it.sha)); if (c) return c.blob; } catch (e) { }
    const r = await api('/git/blobs/' + it.sha, { accept: 'application/vnd.github.raw+json' });
    const rd = r.body.getReader(), parts = [];
    let got = 0;
    for (;;) {
      let x;
      try { x = await rd.read(); } catch (e) { throw err('下载中断，检查网络后再试'); }
      if (x.done) break;
      parts.push(x.value); got += x.value.length;
      onp(Math.min(99, Math.round(got / it.size * 100)));
    }
    const b = new Blob(parts);
    keep(it.sha, b);
    return b;
  }
  const scripts = {};
  const load = f => scripts[f] || (scripts[f] = new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = VENDOR + f; s.onload = ok; s.onerror = () => { delete scripts[f]; s.remove(); no(err('预览组件没加载出来，检查网络后刷新')); };
    document.head.append(s);
  }));
  const url = (v, blob, type) => { const u = URL.createObjectURL(new Blob([blob], { type })); v.clean.push(() => URL.revokeObjectURL(u)); return u; };
  async function text(blob) {                               // 中文老文件多是 GBK
    const b = await blob.arrayBuffer();
    try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (e) { return new TextDecoder('gb18030').decode(b); }
  }

  async function pdfPages(v, box, blob, it) {
    let lib;
    try { lib = await import(VENDOR + 'pdfjs/pdf.min.js'); } catch (e) { throw err('PDF 组件没加载出来，检查网络后刷新'); }
    lib.GlobalWorkerOptions.workerSrc = VENDOR + 'pdfjs/pdf.worker.min.js';
    const task = lib.getDocument({ data: await blob.arrayBuffer(), cMapUrl: VENDOR + 'pdfjs/cmaps/', cMapPacked: true, standardFontDataUrl: VENDOR + 'pdfjs/standard_fonts/', isEvalSupported: false });
    v.clean.push(() => task.destroy());
    let doc;
    try { doc = await task.promise; } catch (e) { throw err(e.name === 'PasswordException' ? '这份 PDF 设了打开密码，网页里打不开' : '这份 PDF 打不开，可能已损坏'); }
    const vp = (await doc.getPage(1)).getViewport({ scale: 1 });
    if (V !== v) return;
    const wrap = document.createElement('div');
    wrap.className = 'fpdf';
    wrap.innerHTML = Array.from({ length: doc.numPages }, (_, i) => `<div class="fpage" data-n="${i + 1}"></div>`).join('');
    box.replaceChildren(wrap);
    const pages = [...wrap.children], width = () => Math.min(box.clientWidth - 2, 1000) * v.zoom;
    let gen = 0;
    const lay = () => { gen++; const w = width(); pages.forEach(p => { p.replaceChildren(); delete p.dataset.on; p.style.width = w + 'px'; p.style.height = w * (p.ratio || vp.height / vp.width) + 'px'; }); };
    async function paint(p) {
      if (p.dataset.on) return;
      p.dataset.on = 1;
      const g = gen, pg = await doc.getPage(+p.dataset.n), b = pg.getViewport({ scale: 1 });
      if (g !== gen || !p.dataset.on) return;
      p.ratio = b.height / b.width;
      const css = width() / b.width;
      let dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      dpr = Math.min(dpr, Math.sqrt(12e6 / (b.width * b.height * css * css)));   // 手机画布太大会黑屏
      const q = pg.getViewport({ scale: css * dpr }), cv = document.createElement('canvas');
      cv.width = q.width; cv.height = q.height;
      p.style.height = width() * p.ratio + 'px';
      try { await pg.render({ canvasContext: cv.getContext('2d'), viewport: q }).promise; } catch (e) { return; }
      if (g === gen && p.dataset.on) p.replaceChildren(cv);
    }
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) paint(e.target); else { delete e.target.dataset.on; e.target.replaceChildren(); } }), { rootMargin: '900px 0px' });
    v.clean.push(() => io.disconnect());
    lay();
    pages.forEach(p => io.observe(p));
    const info = v.bar.querySelector('.fpg'), pos = F.store.get('fpos') || {};
    let cur = 1;
    const seen = () => {
      const el = document.elementFromPoint(innerWidth / 2, innerHeight / 2), p = el && el.closest('.fpage');
      if (p) cur = +p.dataset.n;
      info.textContent = `${cur} / ${doc.numPages}`;
      if (p) { pos[it.id] = cur; F.store.set('fpos', pos); }
    };
    window.addEventListener('scroll', seen, { passive: true });
    v.clean.push(() => window.removeEventListener('scroll', seen));
    if (pos[it.id] > 1 && pages[pos[it.id] - 1]) pages[pos[it.id] - 1].scrollIntoView({ block: 'start' });   // 接着上次看到的那页
    seen();
    v.onzoom = () => { const n = cur; io.disconnect(); lay(); pages[n - 1].scrollIntoView({ block: 'start' }); pages.forEach(p => io.observe(p)); };
  }

  const SHOW = {
    async pdf(v, box, blob, it) {
      if (!v.alt) return pdfPages(v, box, blob, it);
      v.bar.querySelector('.fpg').textContent = '';
      box.innerHTML = `<iframe class="fframe" title="${esc(it.name)}" src="${url(v, blob, 'application/pdf')}#view=FitH"></iframe>`;     // 电脑浏览器自带的阅读器：能搜索、复制、打印
    },
    async docx(v, box, blob) {
      await load('jszip.min.js');
      await load('docx-preview.min.js');
      const host = document.createElement('div'), root = host.attachShadow({ mode: 'open' });
      host.className = 'fdocx';
      const body = document.createElement('div');
      root.innerHTML = '<style>:host{all:initial;display:block;overflow-x:auto}.docx-wrapper{background:none!important;padding:0!important}.docx-wrapper>section.docx{box-shadow:0 0 0 1px #0002!important;margin:0 auto 14px!important;color:#111}img{max-width:100%}</style>';
      root.append(body);
      const small = box.clientWidth < 700;                  // 手机上不按 A4 缩小，文字按屏幕宽度重新排
      if (small) root.querySelector('style').textContent += '.docx-wrapper>section.docx{padding:18px 14px!important;overflow-x:auto;width:100%!important;box-sizing:border-box}.docx-wrapper>section.docx>header,.docx-wrapper>section.docx>footer{display:none}';
      try { await docx.renderAsync(blob, body, body, { renderAltChunks: false, useBase64URL: true, ignoreWidth: small, ignoreHeight: small }); } catch (e) { throw err('这份 Word 打不开，可能已损坏'); }
      if (V !== v) return;
      body.querySelectorAll('a[href]').forEach(a => {
        const h = a.getAttribute('href');
        if (/^(https?:|mailto:)/i.test(h)) { a.target = '_blank'; a.rel = 'noopener'; }
        else if (h[0] === '#') a.addEventListener('click', e => { e.preventDefault(); const t = root.getElementById(h.slice(1)); if (t) t.scrollIntoView({ behavior: 'smooth' }); });
        else a.removeAttribute('href');
      });
      box.replaceChildren(host);
      const sec = body.querySelector('section'), w0 = sec && !small ? sec.offsetWidth : 0;
      const fit = v.onzoom = () => { body.style.zoom = (w0 ? Math.min(1, box.clientWidth / (w0 + 2)) : 1) * v.zoom; };
      fit();
    },
    async sheet(v, box, blob, it) {
      await load('xlsx.full.min.js');
      let wb;
      try { wb = extOf(it.name) === 'csv' ? XLSX.read(await text(blob), { type: 'string', raw: true }) : XLSX.read(await blob.arrayBuffer(), { type: 'array', cellStyles: true }); }   // cellStyles：带上列宽
      catch (e) { throw err(/password/i.test(e.message) ? '这份表格设了打开密码，网页里打不开' : '这份表格打不开，可能已损坏'); }
      const show = wb.SheetNames.filter((n, i) => !((wb.Workbook && wb.Workbook.Sheets && wb.Workbook.Sheets[i]) || {}).Hidden);
      box.innerHTML = `<div class="fsheet"><div class="fgrid" tabindex="0"></div><div class="ftabs">${show.map((n, i) => `<button data-s="${i}">${esc(n)}</button>`).join('')}</div></div>`;
      const grid = box.querySelector('.fgrid'), U = XLSX.utils, R = 2000, C = 100;
      const open = i => {
        box.querySelectorAll('.ftabs button').forEach((b, k) => b.classList.toggle('on', k === i));
        const ws = wb.Sheets[show[i]];
        if (!ws || !ws['!ref']) { grid.innerHTML = '<p class="fhint">这一页是空的</p>'; return; }
        const r = U.decode_range(ws['!ref']), er = Math.min(r.e.r, R - 1), ec = Math.min(r.e.c, C - 1), span = {}, skip = new Set();
        (ws['!merges'] || []).forEach(m => {
          if (m.s.r > er || m.s.c > ec) return;
          const b = { r: Math.min(m.e.r, er), c: Math.min(m.e.c, ec) };
          span[m.s.r + ',' + m.s.c] = ` rowspan="${b.r - m.s.r + 1}" colspan="${b.c - m.s.c + 1}"`;
          for (let y = m.s.r; y <= b.r; y++) for (let x = m.s.c; x <= b.c; x++) if (y !== m.s.r || x !== m.s.c) skip.add(y + ',' + x);
        });
        const cols = ws['!cols'] || [], cw = x => Math.round(Math.min(420, Math.max(44, (cols[x] && cols[x].wpx) || 76)));
        let h = '<colgroup><col style="width:44px">', tw = 44;
        for (let x = 0; x <= ec; x++) { h += `<col style="width:${cw(x)}px">`; tw += cw(x); }
        h += '</colgroup><thead><tr><th></th>';
        for (let x = 0; x <= ec; x++) h += `<th>${U.encode_col(x)}</th>`;
        h += '</tr></thead><tbody>';
        for (let y = 0; y <= er; y++) {
          h += `<tr><th>${y + 1}</th>`;
          for (let x = 0; x <= ec; x++) {
            const k = y + ',' + x;
            if (skip.has(k)) continue;
            const c = ws[U.encode_cell({ r: y, c: x })], t = c ? (c.w != null ? c.w : c.v != null ? c.v : '') : '';
            h += `<td${span[k] || ''}${c && c.t === 'n' ? ' class="n"' : ''}>${esc(t)}</td>`;
          }
          h += '</tr>';
        }
        grid.innerHTML = `<table style="width:${tw}px">${h}</tbody></table>` + (r.e.r > er || r.e.c > ec ? `<p class="fhint">表格太大，只显示前 ${er + 1} 行、${ec + 1} 列，全部内容请下载后看。</p>` : '');
        grid.scrollTo(0, 0);
      };
      box.querySelector('.ftabs').addEventListener('click', e => { if (e.target.dataset.s) open(+e.target.dataset.s); });
      open(0);
      v.onzoom = () => { grid.style.setProperty('--z', v.zoom); };
    },
    async img(v, box, blob, it) {
      box.innerHTML = `<div class="fimg"><img alt="${esc(it.name)}" src="${url(v, blob, MIME[extOf(it.name)])}"></div>`;
      v.onzoom = () => { const m = box.querySelector('img'); m.style.maxWidth = v.zoom === 1 ? '100%' : 'none'; m.style.width = v.zoom === 1 ? '' : v.zoom * 100 + '%'; };
    },
    async text(v, box, blob) {
      const pre = document.createElement('pre');
      pre.className = 'ftext'; pre.textContent = await text(blob);
      box.replaceChildren(pre);
      v.onzoom = () => { pre.style.fontSize = 14 * v.zoom + 'px'; };
    },
    async md(v, box, blob) { box.innerHTML = `<div class="rn-art"><article class="md">${MD.parse(await text(blob)).html}</article></div>`; },
    async audio(v, box, blob, it) { box.innerHTML = `<div class="fmedia"><audio controls src="${url(v, blob, MIME[extOf(it.name)])}"></audio></div>`; },
    async video(v, box, blob, it) { box.innerHTML = `<div class="fmedia"><video controls playsinline src="${url(v, blob, MIME[extOf(it.name)])}"></video></div>`; },
    async olddoc() { throw err('旧版 .doc 网页里打不开。用 Word 或 WPS 另存为 .docx 再传就可以'); }
  };

  async function view(o, id) {                              // o: { app, store, back }
    leave();
    const v = V = { clean: [], zoom: 1 };
    await ensure(o.store);
    if (!find(id) && conf()) try { await loadCloud(); } catch (e) { F.note = e.message; }
    if (V !== v) return;
    const it = find(id);
    if (!it) { o.app.innerHTML = `<div class="empty">这台设备上找不到这个文件${conf() ? '' : '，可能还没连接云端'}。<a href="${o.back}">回资料页</a></div>`; return; }
    document.title = it.name;
    document.body.className = 'fview';
    const kind = kindOf(it.name)[2];
    o.app.innerHTML = `<div class="fv"><div class="fbar"><a class="btn" href="${o.back}">‹ 资料</a><b title="${esc(it.name)}">${esc(it.name)}</b><span class="fpg"></span>
        <span class="fzoom" hidden><button class="btn" data-v="-" aria-label="缩小">−</button><button class="btn" data-v="+" aria-label="放大">+</button></span>
        <button class="btn" data-v="alt" hidden></button>${APP ? '' : '<button class="btn" data-v="down">下载</button>'}</div>
        <div class="fbody"><div class="empty">打开中…</div></div></div>`;
    window.scrollTo(0, 0);
    v.bar = o.app.querySelector('.fbar');
    const box = o.app.querySelector('.fbody');
    let blob = null;
    const fail = m => { if (V === v) { box.innerHTML = `<div class="empty">${esc(m)}</div>`; v.bar.querySelector('.fzoom').hidden = true; } };
    const show = async () => {
      if (!SHOW[kind]) return fail(APP ? '这种文件网页里打不开，用电脑或手机浏览器下载后看' : '这种文件网页里打不开，点右上角「下载」用软件看' + (/^pptx?$/.test(extOf(it.name)) ? '。PPT 导出成 PDF 再传就能直接看' : ''));
      v.onzoom = null;
      try { await SHOW[kind](v, box, blob, it); } catch (e) { return fail(e.message || String(e)); }
      if (V !== v) return;
      v.bar.querySelector('.fzoom').hidden = !v.onzoom;
      const alt = v.bar.querySelector('[data-v="alt"]');
      alt.hidden = !(kind === 'pdf' && navigator.pdfViewerEnabled && !APP && matchMedia('(min-width: 861px)').matches);
      alt.textContent = v.alt ? '返回阅读' : '搜索 / 打印';
    };
    v.bar.addEventListener('click', e => {
      const b = e.target.closest('[data-v]');
      if (!b || !blob) return;
      const k = b.dataset.v;
      if (k === 'down') { const a = document.createElement('a'); a.href = url(v, blob, 'application/octet-stream'); a.download = it.name; a.click(); }
      else if (k === 'alt') { v.clean.splice(0).forEach(f => { try { f(); } catch (x) { } }); v.alt = !v.alt; show(); }
      else if (v.onzoom) { v.zoom = Math.min(4, Math.max(.5, +(v.zoom * (k === '+' ? 1.25 : .8)).toFixed(3))); if (Math.abs(v.zoom - 1) < .03) v.zoom = 1; v.onzoom(); }
    });
    try { blob = await getBlob(it, p => { if (V === v) box.innerHTML = `<div class="empty">下载中 ${p}%</div>`; }); } catch (e) { return fail(e.message); }
    if (V === v) await show();
  }
  function leave() {
    if (V) V.clean.forEach(f => { try { f(); } catch (e) { } });
    V = null; page = null;
  }

  async function search(store, words) {
    await ensure(store);
    return all().filter(x => words.every(w => x.id.toLowerCase().includes(w))).map(x => ({ href: '#/f/' + encodeURIComponent(x.id), where: '资料 · ' + x.cat, title: x.name, snip: size(x.size), score: 12 }));
  }

  window.Files = { mount, view, leave, search };
})();
