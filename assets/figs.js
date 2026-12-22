/* 讲解配图：静态示意图 + 自动循环的动图 + 可交互的小实验
   Markdown 里写：```fig 名字  （下一行可写 caption: 图片说明） */
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  function el(tag, attrs, parent, text) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  const range = n => Array.from({ length: n }, (_, i) => i);
  const fmt = (v, d = 1) => { const r = Math.round(v * 10 ** d) / 10 ** d; return Object.is(r, -0) ? '0' : String(r); };
  let colCache = null, colTime = 0;
  function C() {
    const now = performance.now();
    if (colCache && now - colTime < 400) return colCache;
    const s = getComputedStyle(document.documentElement), v = n => s.getPropertyValue(n).trim();
    colTime = now;
    return (colCache = { text: v('--text'), muted: v('--muted'), border: v('--border'), bg: v('--surface'), bg2: v('--surface-2'), acc: v('--accent'), red: v('--c-swap'), org: v('--c-cmp'), grn: v('--c-done'), pur: v('--c-pivot'), bar: v('--c-bar'), dim: v('--c-dim') });
  }
  function svg(host, W, H, maxW) {
    const s = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'fig-svg', style: `max-width:${maxW || W}px` }, host);
    return s;
  }

  /* ---------- 动画循环：看不见时暂停，点击暂停/继续 ---------- */
  const live = new Set();
  function loop(host, onFrame) {
    let raf = 0, vis = false, alive = true, paused = false, last = 0, t = 0;
    const badge = document.createElement('span');
    badge.className = 'fig-badge'; badge.textContent = '动画 · 点击暂停';
    host.appendChild(badge);
    host.classList.add('fig-anim');
    const io = new IntersectionObserver(es => { vis = es[0].isIntersecting; kick(); });
    io.observe(host);
    function kick() { if (vis && !paused && !raf && alive) { last = performance.now(); raf = requestAnimationFrame(tick); } }
    function tick(now) { raf = 0; if (!alive) return; t += Math.min(0.1, (now - last) / 1000); last = now; onFrame(t); if (vis && !paused) raf = requestAnimationFrame(tick); }
    host.addEventListener('click', e => {
      if (e.target.closest('button,input,select,a')) return;
      paused = !paused; badge.textContent = paused ? '已暂停 · 点击继续' : '动画 · 点击暂停'; kick();
    });
    onFrame(0);
    const inst = { destroy() { alive = false; if (raf) cancelAnimationFrame(raf); io.disconnect(); live.delete(inst); } };
    live.add(inst);
    return inst;
  }
  /* 按宽度自适应的画布 */
  function canvas(host, ratio, maxW) {
    const o = { c: document.createElement('canvas') };
    host.appendChild(o.c);
    function size() {
      const w = Math.max(280, Math.min(maxW || 640, host.clientWidth || 600)), h = Math.round(w * ratio), d = window.devicePixelRatio || 1;
      if (o.w === w) return;
      o.w = w; o.h = h; o.c.width = w * d; o.c.height = h * d; o.c.style.width = w + 'px'; o.c.style.height = h + 'px';
      o.g = o.c.getContext('2d'); o.g.setTransform(d, 0, 0, d, 0, 0);
    }
    size();
    const ro = new ResizeObserver(size); ro.observe(host);
    o.stop = () => ro.disconnect();
    return o;
  }
  function stepper(host, dt, n, render, hold) {
    let cur = -1;
    return loop(host, t => {
      const total = n() + (hold || 0);
      const s = Math.floor(t / dt) % Math.max(1, total);
      if (s !== cur) { cur = s; render(Math.min(s, n() - 1), s >= n()); }
    });
  }

  /* ================= 通用：复杂度曲线 ================= */
  function bigO(host) {
    const W = 560, H = 300, s = svg(host, W, H), m = 40, x1 = W - 110, y0 = H - 34, ymax = 220;
    const X = n => m + (n - 1) / 31 * (x1 - m), Y = v => y0 - Math.min(v, ymax) / ymax * (y0 - 16);
    el('line', { x1: m, y1: y0, x2: x1 + 6, y2: y0, class: 'f-axis' }, s); el('line', { x1: m, y1: y0, x2: m, y2: 12, class: 'f-axis' }, s);
    el('text', { x: x1, y: y0 + 22, class: 'f-t' }, s, '数据量 n →'); el('text', { x: m + 6, y: 24, class: 'f-t' }, s, '操作次数');
    const curves = [['O(log n)', n => Math.log2(n) * 6, 'grn'], ['O(n)', n => n * 6, 'acc'], ['O(n log n)', n => n * Math.log2(n) * 1.6, 'org'], ['O(n²)', n => n * n * 0.9, 'red']];
    curves.forEach(([lab, f, c]) => {
      let d = '', endN = 32;
      for (let n = 1; n <= 32; n += 0.25) { const v = f(n); d += (d ? 'L' : 'M') + X(n).toFixed(1) + ' ' + Y(v).toFixed(1); if (v > ymax) { endN = n; break; } }
      el('path', { d, class: 'f-curve', style: `stroke:var(--${{ grn: 'c-done', acc: 'accent', org: 'c-cmp', red: 'c-swap' }[c]})` }, s);
      el('text', { x: X(endN) + 6, y: Y(f(endN)) + 5, class: 'f-t b', style: `fill:var(--${{ grn: 'c-done', acc: 'accent', org: 'c-cmp', red: 'c-swap' }[c]})` }, s, lab);
    });
  }

  /* ================= 排序 ================= */
  function boxRow(s, x, y, vals, opt) {
    const u = opt.u || 34;
    vals.forEach((v, i) => {
      const cls = (opt.cls && opt.cls(i)) || '';
      el('rect', { x: x + i * u, y, width: u - 4, height: u - 4, rx: 6, class: 'f-box ' + cls }, s);
      el('text', { x: x + i * u + (u - 4) / 2, y: y + (u - 4) / 2 + 5, class: 'f-bt' }, s, v);
    });
  }
  function bubblePass(host) {
    const a = [5, 1, 4, 2, 8, 3], rows = [{ a: a.slice() }];
    for (let j = 0; j < a.length - 1; j++) { const sw = a[j] > a[j + 1]; if (sw) [a[j], a[j + 1]] = [a[j + 1], a[j]]; rows.push({ a: a.slice(), j, sw }); }
    const u = 38, W = 6 * u + 190, H = rows.length * 46 + 10, s = svg(host, W, H, 520);
    rows.forEach((r, k) => {
      const y = 8 + k * 46;
      el('text', { x: 4, y: y + 22, class: 'f-t' }, s, k ? `比较 ${k}` : '开始');
      boxRow(s, 70, y, r.a, { u, cls: i => r.j == null ? '' : (i === r.j || i === r.j + 1) ? (r.sw ? 'swap' : 'cmp') : (k === rows.length - 1 && i === r.a.length - 1 ? 'done' : '') });
      if (r.j != null) el('text', { x: 70 + 6 * u + 10, y: y + 22, class: 'f-t ' + (r.sw ? 'red' : '') }, s, r.sw ? `${r.a[r.j + 1]}>${r.a[r.j]}，交换` : '不用换');
    });
  }
  function quickPartition(host) {
    const W = 560, H = 230, s = svg(host, W, H), u = 44;
    el('text', { x: 10, y: 24, class: 'f-t b' }, s, '分区前（基准 = 最后一个数 4）');
    boxRow(s, 10, 34, [6, 3, 9, 1, 7, 2, 8, 5, 4], { u, cls: i => i === 8 ? 'pivot' : '' });
    el('text', { x: 10, y: 120, class: 'f-t b' }, s, '分区后：基准落到最终位置');
    boxRow(s, 10, 130, [3, 1, 2, 4, 7, 9, 8, 5, 6], { u, cls: i => i < 3 ? 'cmp' : i === 3 ? 'pivot' : 'swap' });
    const br = (x1, x2, y, t, c) => { el('path', { d: `M${x1} ${y}v8H${x2}v-8`, class: 'f-brace', style: `stroke:var(${c})` }, s); el('text', { x: (x1 + x2) / 2, y: y + 28, class: 'f-t mid' }, s, t); };
    br(12, 3 * u + 4, 176, '都 < 4 → 递归排这段', '--c-cmp'); br(4 * u + 12, 9 * u + 4, 176, '都 ≥ 4 → 递归排这段', '--c-swap');
  }
  function mergeTree(host) {
    const a = [38, 27, 43, 3, 9, 82, 10], u = 40, g = 18, rh = 46;
    const lv = [[[0, 7]], [[0, 4], [4, 7]], [[0, 2], [2, 4], [4, 6], [6, 7]], range(7).map(i => [i, i + 1])];
    const rows = [...lv.map(r => ({ r, sorted: false })), ...[2, 1, 0].map(d => ({ r: lv[d], sorted: true }))];
    const W = 7 * u + 6 * g + 120, H = rows.length * rh + 10, s = svg(host, W, H, 560);
    rows.forEach((row, k) => {
      const y = 8 + k * rh, tw = 7 * u + (row.r.length - 1) * g, x0 = 100 + (7 * u + 6 * g - tw) / 2;
      el('text', { x: 4, y: y + 24, class: 'f-t ' + (k < 4 ? '' : 'grn') }, s, k === 0 ? '原数组' : k < 4 ? `拆 ${k}` : k === rows.length - 1 ? '合并完成' : `合 ${k - 3}`);
      row.r.forEach(([lo, hi], gi) => {
        const vals = a.slice(lo, hi); if (row.sorted) vals.sort((x, y) => x - y);
        boxRow(s, x0 + lo * u + gi * g, y, vals, { u, cls: () => k < 4 ? (k === 3 ? 'cmp' : '') : 'done' });
      });
    });
  }

  /* ================= 二分查找：猜数字 ================= */
  function binaryGuess(host) {
    const W = 560, H = 150, s = svg(host, W, H);
    let target = 73, steps = [];
    function plan() { steps = []; let lo = 1, hi = 100; while (lo <= hi) { const mid = (lo + hi) >> 1; steps.push({ lo, hi, mid, r: mid === target ? 0 : mid < target ? 1 : -1 }); if (mid === target) break; if (mid < target) lo = mid + 1; else hi = mid - 1; } }
    plan();
    const X = v => 20 + (v - 1) / 99 * (W - 40), dt = 1.15;
    let start = 0, key = '';
    return loop(host, t => {
      if (t - start >= dt * (steps.length + 2)) { start = t; target = 5 + Math.floor(Math.random() * 92); plan(); }
      const k = Math.min(steps.length - 1, Math.floor((t - start) / dt));
      if (key === target + ':' + k) return;
      key = target + ':' + k;
      s.innerHTML = '';
      const st = steps[k];
      el('rect', { x: 20, y: 52, width: W - 40, height: 20, rx: 10, class: 'f-track' }, s);
      el('rect', { x: X(st.lo), y: 52, width: Math.max(6, X(st.hi) - X(st.lo)), height: 20, rx: 10, class: 'f-range' }, s);
      el('line', { x1: X(target), y1: 44, x2: X(target), y2: 80, class: 'f-target' }, s);
      el('text', { x: X(target), y: 96, class: 'f-t mid grn' }, s, '答案');
      el('line', { x1: X(st.mid), y1: 40, x2: X(st.mid), y2: 84, class: 'f-mid' }, s);
      el('text', { x: X(st.mid), y: 34, class: 'f-t mid b' }, s, `猜 ${st.mid}`);
      [1, 25, 50, 75, 100].forEach(v => el('text', { x: X(v), y: 116, class: 'f-t mid small' }, s, v));
      el('text', { x: 20, y: 18, class: 'f-t b' }, s, `第 ${Math.min(k, steps.length - 1) + 1} 次：范围 ${st.lo} ~ ${st.hi}（${st.hi - st.lo + 1} 个数）`);
      el('text', { x: 20, y: 140, class: 'f-t ' + (st.r ? 'red' : 'grn') }, s, st.r === 0 ? `猜中！1~100 里随便哪个数，最多 7 次就够（2⁷ = 128 ≥ 100）` : st.r > 0 ? `${st.mid} 小了 → 答案在右半边，左边整段扔掉` : `${st.mid} 大了 → 答案在左半边，右边整段扔掉`);
    });
  }

  /* ================= BFS 涟漪 / 树的遍历顺序 ================= */
  function bfsRipple(host) {
    const R = 9, Cc = 15, cs = 34, W = Cc * cs, H = R * cs, s = svg(host, W, H, 520);
    const walls = new Set(['2,4', '3,4', '4,4', '5,4', '6,4', '2,10', '3,10', '4,10', '5,10', '1,7', '7,7', '7,8', '7,6'].map(k => { const [r, c] = k.split(',').map(Number); return r * Cc + c; }));
    const start = 4 * Cc + 7, dist = new Map([[start, 0]]), q = [start];
    while (q.length) { const k = q.shift(), r = Math.floor(k / Cc), c = k % Cc; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dr, dc]) => { const nr = r + dr, nc = c + dc, nk = nr * Cc + nc; if (nr >= 0 && nr < R && nc >= 0 && nc < Cc && !walls.has(nk) && !dist.has(nk)) { dist.set(nk, dist.get(k) + 1); q.push(nk); } }); }
    const maxD = Math.max(...dist.values());
    const rects = [], texts = [];
    for (let r = 0; r < R; r++) for (let c = 0; c < Cc; c++) {
      const k = r * Cc + c;
      rects[k] = el('rect', { x: c * cs + 1, y: r * cs + 1, width: cs - 2, height: cs - 2, rx: 5, class: walls.has(k) ? 'f-wall' : 'f-cell' }, s);
      texts[k] = el('text', { x: c * cs + cs / 2, y: r * cs + cs / 2 + 5, class: 'f-ct' }, s, '');
    }
    return stepper(host, 0.45, () => maxD + 1, d => {
      dist.forEach((v, k) => {
        const on = v <= d;
        rects[k].setAttribute('style', on ? `fill:hsl(${215 - v / maxD * 170} 75% ${v === d ? 52 : 70}%)` : '');
        texts[k].textContent = on ? (v === 0 ? 'S' : v) : '';
      });
    }, 4);
  }
  function treeOrder(host) {
    const W = 560, H = 210, s = svg(host, W, H);
    const nodes = [[0, 0.5, 'A'], [1, 0.25, 'B'], [1, 0.75, 'C'], [2, 0.125, 'D'], [2, 0.375, 'E'], [2, 0.625, 'F'], [2, 0.875, 'G']];
    const par = [-1, 0, 0, 1, 1, 2, 2];
    const orders = { BFS: [0, 1, 2, 3, 4, 5, 6], DFS: [0, 1, 3, 4, 2, 5, 6] };
    const parts = Object.keys(orders).map((name, p) => {
      const ox = p * 280 + 10, w = 260;
      el('text', { x: ox + w / 2, y: 18, class: 'f-t mid b' }, s, name === 'BFS' ? 'BFS：一层一层（队列）' : 'DFS：一条路走到底（栈）');
      const pos = nodes.map(([d, f]) => [ox + f * w, 50 + d * 62]);
      par.forEach((pp, i) => { if (pp >= 0) el('line', { x1: pos[pp][0], y1: pos[pp][1], x2: pos[i][0], y2: pos[i][1], class: 'f-edge' }, s); });
      const cir = pos.map(([x, y], i) => { const c = el('circle', { cx: x, cy: y, r: 17, class: 'f-node' }, s); el('text', { x, y: y + 5, class: 'f-bt' }, s, nodes[i][2]); return c; });
      const num = pos.map(([x, y]) => el('text', { x: x + 20, y: y - 14, class: 'f-t b acc' }, s, ''));
      const seq = el('text', { x: ox + w / 2, y: H - 6, class: 'f-t mid' }, s, '');
      return { order: orders[name], cir, num, seq };
    });
    return stepper(host, 0.8, () => 8, k => {
      parts.forEach(P => {
        P.order.forEach((n, i) => { P.cir[n].setAttribute('class', 'f-node' + (i < k ? (i === k - 1 ? ' cur' : ' on') : '')); P.num[n].textContent = i < k ? i + 1 : ''; });
        P.seq.textContent = '顺序：' + P.order.slice(0, k).map(i => nodes[i][2]).join(' → ');
      });
    }, 3);
  }

  /* ================= LCS / Dijkstra / A* ================= */
  function lcsMatch(host) {
    const A = 'ABCBDAB', B = 'BDCABA', ma = [1, 2, 3, 5], mb = [0, 2, 4, 5], u = 52, W = 7 * u + 120, H = 190, s = svg(host, W, H, 520);
    const xa = i => 90 + i * u, xb = i => 90 + i * u + u / 2;
    ma.forEach((i, k) => el('line', { x1: xa(i) + 22, y1: 64, x2: xb(mb[k]) + 22, y2: 120, class: 'f-link' }, s));
    [...A].forEach((ch, i) => { el('rect', { x: xa(i), y: 20, width: 44, height: 44, rx: 8, class: 'f-box ' + (ma.includes(i) ? 'done' : '') }, s); el('text', { x: xa(i) + 22, y: 48, class: 'f-bt' }, s, ch); });
    [...B].forEach((ch, i) => { el('rect', { x: xb(i), y: 120, width: 44, height: 44, rx: 8, class: 'f-box ' + (mb.includes(i) ? 'done' : '') }, s); el('text', { x: xb(i) + 22, y: 148, class: 'f-bt' }, s, ch); });
    el('text', { x: 4, y: 48, class: 'f-t b' }, s, 'A ='); el('text', { x: 4, y: 148, class: 'f-t b' }, s, 'B =');
    el('text', { x: 4, y: 184, class: 'f-t' }, s, '连线不交叉、顺序一致：公共子序列 BCBA，长度 4');
  }
  /* LCS：每一格只看左上、上、左三个邻居 */
  function lcsDep(host) {
    const W = 540, H = 270, s = svg(host, W, H), cs = 70;
    const panel = (ox, title, eq, vals, note) => {
      el('text', { x: ox + cs, y: 20, class: 'f-t mid b' }, s, title);
      const pos = [[0, 0], [1, 0], [0, 1], [1, 1]], lab = ['左上', '上', '左', '?'];
      pos.forEach(([c, r], k) => {
        const x = ox + c * cs, y = 34 + r * cs;
        el('rect', { x, y, width: cs - 4, height: cs - 4, rx: 8, class: 'f-box ' + (k === 3 ? 'pivot' : (eq ? (k === 0 ? 'done' : '') : (k === 1 || k === 2 ? 'cmp' : ''))) }, s);
        el('text', { x: x + cs / 2 - 2, y: y + 30, class: 'f-bt', style: 'font-size:20px' }, s, vals[k]);
        el('text', { x: x + cs / 2 - 2, y: y + 54, class: 'f-ct', style: 'fill:#fff;font-weight:400;font-size:13px' }, s, lab[k]);
      });
      const tip = [ox + 1.5 * cs - 2, 34 + 1.5 * cs - 2];
      const arrow = (fx, fy, hot) => {
        const dx = tip[0] - fx, dy = tip[1] - fy, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, k = Math.abs(ux) > 0.1 && Math.abs(uy) > 0.1 ? 38 : 30;
        const sx = fx + ux * k, sy = fy + uy * k, ex = tip[0] - ux * k, ey = tip[1] - uy * k;
        el('line', { x1: sx, y1: sy, x2: ex, y2: ey, class: 'f-edge' + (hot ? ' hot' : ' dash'), style: 'stroke-width:5;stroke-linecap:round' }, s);
        el('path', { d: `M${ex + ux * 9} ${ey + uy * 9}L${ex - uy * 7} ${ey + ux * 7}L${ex + uy * 7} ${ey - ux * 7}Z`, style: 'fill:var(--c-swap)' }, s);
      };
      if (eq) arrow(ox + 0.5 * cs, 34 + 0.5 * cs, true);
      else { arrow(ox + 1.5 * cs - 2, 34 + 0.5 * cs, true); arrow(ox + 0.5 * cs, 34 + 1.5 * cs - 2, true); }
      note.forEach((t, i) => el('text', { x: ox + cs - 2, y: 204 + i * 22, class: 'f-t mid ' + (i ? '' : 'b') }, s, t));
    };
    panel(60, '两个字符相同', true, ['2', '2', '2', '3'], ['? = 左上 + 1', '这对字符接在后面']);
    panel(340, '两个字符不同', false, ['2', '3', '2', '3'], ['? = max(上, 左)', '去掉一个字符取较好的']);
    el('line', { x1: 270, y1: 30, x2: 270, y2: 260, class: 'f-axis', style: 'stroke-dasharray:4 5;opacity:.5' }, s);
  }
  /* 快排：平衡划分 vs 有序输入退化 */
  function quickWorst(host) {
    const W = 600, H = 270, s = svg(host, W, H), bw = 240, rh = 30;
    el('text', { x: 20 + bw / 2, y: 18, class: 'f-t mid b' }, s, '每次都对半分：log₂8 = 3 层');
    el('text', { x: 340 + bw / 2, y: 18, class: 'f-t mid b red' }, s, '本来有序：8 层（紫=基准，右边永远空）');
    // 左：平衡
    [1, 2, 4, 8].forEach((n, d) => { const w = bw / n; for (let i = 0; i < n; i++) el('rect', { x: 20 + i * w + 2, y: 34 + d * rh * 1.7, width: w - 4, height: rh - 6, rx: 6, class: 'f-box ' + (d === 3 ? 'done' : 'cmp') }, s); el('text', { x: 14, y: 34 + d * rh * 1.7 + 18, class: 'f-t end small' }, s, d); });
    el('text', { x: 20 + bw / 2, y: 34 + 4 * rh * 1.7 + 4, class: 'f-t mid small' }, s, '每层合起来扫 n 个数');
    el('text', { x: 20 + bw / 2, y: 34 + 4 * rh * 1.7 + 24, class: 'f-t mid grn b' }, s, '总共 ≈ n·log n');
    // 右：退化
    for (let d = 0; d < 8; d++) { const n = 8 - d, w = bw / 8; el('rect', { x: 340 + 2, y: 30 + d * rh, width: n * w - 4, height: rh - 7, rx: 6, class: 'f-box ' + (d === 7 ? 'done' : 'swap') }, s); el('rect', { x: 340 + (n - 1) * w + 2, y: 30 + d * rh, width: w - 4, height: rh - 7, rx: 6, class: 'f-box pivot' }, s); }
    el('text', { x: 340 + bw / 2, y: 30 + 8 * rh + 16, class: 'f-t mid red b' }, s, '8+7+…+1 ≈ n²/2');
  }
  function relax(host) {
    const W = 560, H = 210, s = svg(host, W, H);
    const P = { S: [70, 150], U: [260, 50], V: [460, 150] };
    const edge = (a, b, w, cls) => { el('line', { x1: P[a][0], y1: P[a][1], x2: P[b][0], y2: P[b][1], class: 'f-edge ' + cls }, s); el('text', { x: (P[a][0] + P[b][0]) / 2 + (a === 'S' && b === 'V' ? 0 : -8), y: (P[a][1] + P[b][1]) / 2 + (a === 'S' && b === 'V' ? 22 : -8), class: 'f-t b mid' }, s, '边 ' + w); };
    edge('S', 'U', 5, ''); edge('U', 'V', 2, 'hot'); edge('S', 'V', 9, 'dash');
    Object.entries(P).forEach(([k, [x, y]]) => { el('circle', { cx: x, cy: y, r: 22, class: 'f-node' + (k === 'V' ? ' cur' : ' on') }, s); el('text', { x, y: y + 6, class: 'f-bt' }, s, k === 'U' ? 'u' : k === 'V' ? 'v' : '起点'); });
    el('text', { x: 260, y: 20, class: 'f-t mid' }, s, 'dist[u] = 5');
    el('text', { x: 460, y: 196, class: 'f-t mid red b' }, s, 'dist[v]：9 → 7');
    el('text', { x: 300, y: 120, class: 'f-t' }, s, '5 + 2 = 7 < 9');
    el('text', { x: 300, y: 140, class: 'f-t' }, s, '经过 u 更近 → 更新');
  }
  function astarVsBfs(host) {
    const R = 9, Cc = 15, cs = 17, gap = 26, W = 2 * Cc * cs + gap, H = R * cs + 40, s = svg(host, W, H, 600);
    const walls = new Set(); [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7], [6, 7], [7, 7], [4, 3], [5, 3], [6, 3], [2, 11], [3, 11], [4, 11]].forEach(([r, c]) => walls.add(r * Cc + c));
    const S = 4 * Cc + 1, T = 4 * Cc + 13, h = k => Math.abs(Math.floor(k / Cc) - 4) + Math.abs(k % Cc - 13);
    const nb = k => { const r = Math.floor(k / Cc), c = k % Cc; return [[0, 1], [1, 0], [0, -1], [-1, 0]].map(([a, b]) => [r + a, c + b]).filter(([a, b]) => a >= 0 && a < R && b >= 0 && b < Cc && !walls.has(a * Cc + b)).map(([a, b]) => a * Cc + b); };
    function bfs() { const seen = new Set([S]), q = [S], ord = [], par = new Map(); while (q.length) { const k = q.shift(); ord.push(k); if (k === T) break; nb(k).forEach(n => { if (!seen.has(n)) { seen.add(n); par.set(n, k); q.push(n); } }); } return { ord, par }; }
    function astar() { const g = new Map([[S, 0]]), open = new Set([S]), closed = new Set(), ord = [], par = new Map(); while (open.size) { let cur = -1, bf = 1e9, bh = 1e9; open.forEach(k => { const f = g.get(k) + h(k); if (f < bf || (f === bf && h(k) < bh)) { bf = f; bh = h(k); cur = k; } }); ord.push(cur); if (cur === T) break; open.delete(cur); closed.add(cur); nb(cur).forEach(n => { if (closed.has(n)) return; const ng = g.get(cur) + 1; if (ng < (g.get(n) ?? 1e9)) { g.set(n, ng); par.set(n, cur); open.add(n); } }); } return { ord, par }; }
    const runs = [bfs(), astar()];
    const grids = runs.map((run, p) => {
      const ox = p * (Cc * cs + gap), rects = [];
      for (let k = 0; k < R * Cc; k++) rects[k] = el('rect', { x: ox + (k % Cc) * cs, y: 26 + Math.floor(k / Cc) * cs, width: cs - 1.5, height: cs - 1.5, rx: 3, class: walls.has(k) ? 'f-wall' : k === S || k === T ? 'f-se' : 'f-cell' }, s);
      const lab = el('text', { x: ox, y: 16, class: 'f-t b' }, s, '');
      const path = []; for (let k = T; k != null; k = run.par.get(k)) path.push(k);
      return { run, rects, lab, path, name: p ? 'A*' : 'BFS' };
    });
    const N = Math.max(...runs.map(r => r.ord.length));
    return stepper(host, 0.07, () => N + 1, k => {
      grids.forEach(G => {
        const n = Math.min(k, G.run.ord.length), done = k >= G.run.ord.length;
        G.run.ord.forEach((c, i) => { if (c === S || c === T) return; G.rects[c].setAttribute('class', i < n ? 'f-cell vis' : 'f-cell'); });
        if (done) G.path.forEach(c => { if (c !== S && c !== T) G.rects[c].setAttribute('class', 'f-cell path'); });
        G.lab.textContent = `${G.name}：已展开 ${n} 格${done ? ' ✓' : ''}`;
      });
    }, 40);
  }

  /* ================= 图像：像素矩阵 / 一维卷积 / 滤波实验 ================= */
  function pixelGrid(host) {
    const N = 12, img = range(N).map(r => range(N).map(c => { const d = Math.hypot(r - 5.5, c - 5.5); let v = d < 4.6 ? 230 : 40; if ((r === 4 && (c === 4 || c === 7)) || (r === 7 && c >= 4 && c <= 7) || (r === 6 && (c === 3 || c === 8))) v = 30; return v; }));
    const cs = 18, W = 560, H = N * cs + 40, s = svg(host, W, H);
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) el('rect', { x: 10 + c * cs, y: 26 + r * cs, width: cs, height: cs, style: `fill:rgb(${img[r][c]},${img[r][c]},${img[r][c]})` }, s);
    el('text', { x: 10, y: 16, class: 'f-t b' }, s, '电脑看到的图片（12×12 像素）');
    const pr = 3, pc = 2, pn = 5;
    el('rect', { x: 10 + pc * cs, y: 26 + pr * cs, width: pn * cs, height: pn * cs, class: 'f-zoom' }, s);
    const zx = 300, zc = 46;
    el('text', { x: zx, y: 16, class: 'f-t b' }, s, '放大框里那块：其实是一张数字表');
    for (let r = 0; r < pn; r++) for (let c = 0; c < pn; c++) {
      const v = img[pr + r][pc + c];
      el('rect', { x: zx + c * zc, y: 26 + r * zc, width: zc - 2, height: zc - 2, rx: 4, style: `fill:rgb(${v},${v},${v})` }, s);
      el('text', { x: zx + c * zc + zc / 2 - 1, y: 26 + r * zc + zc / 2 + 4, class: 'f-ct', style: `fill:${v > 128 ? '#222' : '#fff'}` }, s, v);
    }
    el('line', { x1: 10 + (pc + pn) * cs, y1: 26 + pr * cs, x2: zx - 4, y2: 26, class: 'f-guide' }, s);
    el('line', { x1: 10 + (pc + pn) * cs, y1: 26 + (pr + pn) * cs, x2: zx - 4, y2: 26 + pn * zc, class: 'f-guide' }, s);
  }
  function conv1d(host) {
    const cv = canvas(host, 0.5, 640), N = 64, R = (function () { let s = 9; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
    const raw = range(N).map(i => Math.sin(i / 9) * 0.6 + Math.sin(i / 3.7) * 0.15 + (R() - 0.5) * 0.7);
    const K = 7, half = 3, out = range(N).map(i => { let a = 0, n = 0; for (let j = -half; j <= half; j++) if (raw[i + j] != null) { a += raw[i + j]; n++; } return a / n; });
    return loop(host, t => {
      const { g, w, h } = cv, c = C(), m = 16, X = i => m + i / (N - 1) * (w - 2 * m), Y = v => h / 2 - v * h * 0.33;
      const T = 7, ph = t % (T + 2.5), cur = Math.min(N - 1, Math.floor(ph / T * N));
      g.clearRect(0, 0, w, h);
      g.fillStyle = c.bg2; g.fillRect(X(cur - half) - 4, 6, X(cur + half) - X(cur - half) + 8, h - 12);
      g.fillStyle = c.muted; g.font = '12px sans-serif'; g.fillText(`窗口 ${K} 个点 → 求平均`, Math.min(w - 140, Math.max(4, X(cur - half))), 20);
      raw.forEach((v, i) => { g.beginPath(); g.arc(X(i), Y(v), i >= cur - half && i <= cur + half ? 4 : 2.6, 0, 7); g.fillStyle = i >= cur - half && i <= cur + half ? c.org : c.muted; g.fill(); });
      g.strokeStyle = c.acc; g.lineWidth = 3; g.beginPath(); for (let i = 0; i <= cur; i++) i ? g.lineTo(X(i), Y(out[i])) : g.moveTo(X(i), Y(out[i])); g.stroke();
      g.beginPath(); g.arc(X(cur), Y(out[cur]), 5, 0, 7); g.fillStyle = c.acc; g.fill();
      g.fillStyle = c.text; g.fillText('灰点：带噪声的原始信号　蓝线：卷积（滑动平均）后的输出', 6, h - 8);
    });
  }
  // 合成一张测试图（灰度）
  function testImage(W, H, noise) {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, '#303848'); gr.addColorStop(1, '#8090a8'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.fillStyle = '#f0f0f0'; g.beginPath(); g.arc(W * 0.28, H * 0.42, H * 0.24, 0, 7); g.fill();
    g.fillStyle = '#1a1a1a'; g.fillRect(W * 0.55, H * 0.18, W * 0.3, H * 0.36);
    g.fillStyle = '#d8c070'; g.beginPath(); g.moveTo(W * 0.6, H * 0.92); g.lineTo(W * 0.78, H * 0.6); g.lineTo(W * 0.96, H * 0.92); g.fill();
    g.strokeStyle = '#e8e8e8'; g.lineWidth = 2; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(W * 0.06 + i * 9, H * 0.75); g.lineTo(W * 0.06 + i * 9 + 14, H * 0.96); g.stroke(); }
    g.fillStyle = '#ffffff'; g.font = `bold ${Math.round(H * 0.2)}px sans-serif`; g.fillText('Aa', W * 0.3, H * 0.95);
    const d = g.getImageData(0, 0, W, H).data, out = new Float32Array(W * H);
    let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < W * H; i++) out[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2] + (noise ? (R() - 0.5) * noise : 0);
    return out;
  }
  const FK = {
    none: { name: '原图', k: [[1]] },
    blur: { name: '均值模糊 5×5', k: range(5).map(() => range(5).map(() => 1)), div: 25 },
    gauss: { name: '高斯模糊 5×5', k: [[1, 4, 7, 4, 1], [4, 16, 26, 16, 4], [7, 26, 41, 26, 7], [4, 16, 26, 16, 4], [1, 4, 7, 4, 1]], div: 273 },
    sharpen: { name: '锐化', k: [[0, -1, 0], [-1, 5, -1], [0, -1, 0]] },
    sobelx: { name: 'Sobel X', k: [[-1, 0, 1], [-2, 0, 2], [-1, 0, 1]], abs: true },
    sobely: { name: 'Sobel Y', k: [[-1, -2, -1], [0, 0, 0], [1, 2, 1]], abs: true },
    sobel: { name: 'Sobel 幅值', mag: true },
    laplace: { name: '拉普拉斯', k: [[0, 1, 0], [1, -4, 1], [0, 1, 0]], abs: true, gain: 3 }
  };
  function applyK(src, W, H, K) {
    const out = new Float32Array(W * H), n = K.length, h = n >> 1, div = 1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let a = 0;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const yy = Math.min(H - 1, Math.max(0, y + j - h)), xx = Math.min(W - 1, Math.max(0, x + i - h)); a += src[yy * W + xx] * K[j][i]; }
      out[y * W + x] = a / div;
    }
    return out;
  }
  function filterDemo(host, args) {
    const keys = (args.kernels || 'none,blur,gauss,sharpen,sobelx,sobely,sobel,laplace').split(/[,，\s]+/).filter(k => FK[k]);
    let cur = FK[args.default] ? args.default : keys[1] || 'none';
    const IW = 180, IH = 130, src = testImage(IW, IH, Number(args.noise || 0));
    host.innerHTML = `<div class="fd"><div class="fd-btns">${keys.map(k => `<button class="btn" data-k="${k}">${FK[k].name}</button>`).join('')}</div>
      <div class="fd-imgs"><div><canvas></canvas><span>原图</span></div><div><canvas></canvas><span class="fd-name"></span></div><div class="fd-k"></div></div></div>`;
    const [c0, c1] = host.querySelectorAll('canvas'), kbox = host.querySelector('.fd-k');
    [c0, c1].forEach(c => { c.width = IW; c.height = IH; });
    function put(c, arr, scale, abs) {
      const g = c.getContext('2d'), im = g.createImageData(IW, IH);
      for (let i = 0; i < IW * IH; i++) { let v = arr[i]; if (abs) v = Math.abs(v); v = Math.max(0, Math.min(255, v * scale)); im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; }
      g.putImageData(im, 0, 0);
    }
    put(c0, src, 1);
    function show() {
      const K = FK[cur];
      host.querySelectorAll('[data-k]').forEach(b => b.classList.toggle('primary', b.dataset.k === cur));
      let out, scale = 1, abs = !!K.abs;
      if (K.mag) {
        const gx = applyK(src, IW, IH, FK.sobelx.k), gy = applyK(src, IW, IH, FK.sobely.k);
        out = new Float32Array(IW * IH); for (let i = 0; i < out.length; i++) out[i] = Math.hypot(gx[i], gy[i]); scale = 0.5;
      } else { out = applyK(src, IW, IH, K.k); if (K.div) scale = 1 / K.div; if (abs) scale = (K.gain || 1) * 0.5; }
      put(c1, out, scale, abs);
      host.querySelector('.fd-name').textContent = K.name;
      const km = K.mag ? null : K.k;
      kbox.innerHTML = km ? `<div class="fd-kt">卷积核${K.div ? ` ÷ ${K.div}` : ''}</div><table>${km.map(r => `<tr>${r.map(v => `<td class="${v > 0 ? 'p' : v < 0 ? 'n' : ''}">${v}</td>`).join('')}</tr>`).join('')}</table>`
        : `<div class="fd-kt">|G| = √(Gx² + Gy²)</div><div class="muted" style="font-size:12px">先分别用 Sobel X、Sobel Y 卷积，再合成</div>`;
    }
    host.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) { cur = b.dataset.k; show(); } });
    show();
  }
  function gaussCurve(host) {
    host.innerHTML = `<div class="gc"><label>σ（标准差）<input type="range" min="0.4" max="3" step="0.1" value="1"><b class="gc-v">1.0</b></label><div class="gc-row"><div class="gc-plot"></div><div class="gc-k"></div></div></div>`;
    const inp = host.querySelector('input'), plotBox = host.querySelector('.gc-plot'), kb = host.querySelector('.gc-k');
    function draw() {
      const sg = +inp.value; host.querySelector('.gc-v').textContent = sg.toFixed(1);
      const W = 320, H = 190; plotBox.innerHTML = '';
      const s = svg(plotBox, W, H), X = x => 20 + (x + 4) / 8 * (W - 40), G = x => Math.exp(-x * x / (2 * sg * sg)) / (Math.sqrt(2 * Math.PI) * sg), Y = v => H - 28 - v / 1.0 * (H - 50);
      el('line', { x1: 20, y1: H - 28, x2: W - 20, y2: H - 28, class: 'f-axis' }, s);
      const ws = [-2, -1, 0, 1, 2].map(G), sum = ws.reduce((a, b) => a + b, 0);
      [-2, -1, 0, 1, 2].forEach((x, i) => { el('rect', { x: X(x) - 9, y: Y(ws[i]), width: 18, height: H - 28 - Y(ws[i]), rx: 3, class: 'f-gbar' }, s); el('text', { x: X(x), y: H - 12, class: 'f-t mid small' }, s, x); el('text', { x: X(x), y: Y(ws[i]) - 4, class: 'f-t mid small' }, s, fmt(ws[i] / sum, 2)); });
      let d = ''; for (let x = -4; x <= 4.001; x += 0.05) d += (d ? 'L' : 'M') + X(x).toFixed(1) + ' ' + Y(G(x)).toFixed(1);
      el('path', { d, class: 'f-curve', style: 'stroke:var(--accent)' }, s);
      el('text', { x: 24, y: 16, class: 'f-t small' }, s, '柱子上的数 = 归一化后的权重（加起来 = 1）');
      const k = range(5).map(r => range(5).map(c => G(r - 2) * G(c - 2))), ks = k.flat().reduce((a, b) => a + b, 0), mx = Math.max(...k.flat()) / ks;
      kb.innerHTML = `<div class="fd-kt">5×5 高斯核</div><table>${k.map(r => `<tr>${r.map(v => `<td style="background:hsl(215 80% ${96 - v / ks / mx * 46}%);color:${v / ks / mx > 0.6 ? '#fff' : '#222'}">${(v / ks).toFixed(3)}</td>`).join('')}</tr>`).join('')}</table><div class="muted" style="font-size:12px;margin-top:4px">${sg < 0.8 ? 'σ 小：权重集中在中间，几乎不模糊' : sg > 1.8 ? 'σ 大：权重摊得很开，越来越像均值模糊' : '中间最重，越远越轻'}</div>`;
    }
    inp.addEventListener('input', draw); draw();
  }
  function edgeProfile(host) {
    const W = 560, H = 270, s = svg(host, W, H), m = 30, X = i => m + i / 100 * (W - 2 * m);
    const I = x => 40 + 170 / (1 + Math.exp(-(x - 50) / 4)), D = x => (I(x + 0.5) - I(x - 0.5));
    for (let i = 0; i < 100; i += 2) { const v = Math.round(I(i)); el('rect', { x: X(i), y: 8, width: (W - 2 * m) / 50 + 0.5, height: 26, style: `fill:rgb(${v},${v},${v})` }, s); }
    el('text', { x: m, y: 50, class: 'f-t small' }, s, '↑ 一张图里横着取一行像素：左暗右亮');
    const Y1 = v => 160 - v / 255 * 90, Y2 = v => 250 - v * 1.5;
    let d1 = '', d2 = '';
    for (let i = 0; i <= 100; i++) { d1 += (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y1(I(i)).toFixed(1); d2 += (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y2(D(i)).toFixed(1); }
    el('path', { d: d1, class: 'f-curve', style: 'stroke:var(--accent)' }, s);
    el('path', { d: d2, class: 'f-curve', style: 'stroke:var(--c-swap)' }, s);
    el('text', { x: W - m, y: Y1(205) - 6, class: 'f-t end acc b' }, s, '亮度 I(x)');
    el('text', { x: X(62), y: Y2(D(55)) + 10, class: 'f-t red b' }, s, '变化率 dI/dx');
    el('line', { x1: X(50), y1: 40, x2: X(50), y2: 252, class: 'f-mid' }, s);
    el('text', { x: X(50) + 6, y: 88, class: 'f-t b' }, s, '边缘：变化率最大');
    el('line', { x1: m, y1: 250, x2: W - m, y2: 250, class: 'f-axis' }, s);
  }

  /* ================= 霍夫 ================= */
  function houghPolar(host) {
    const W = 560, H = 300, s = svg(host, W, H), O = [70, 260], sc = 2;
    el('line', { x1: O[0], y1: O[1], x2: W - 20, y2: O[1], class: 'f-axis' }, s); el('line', { x1: O[0], y1: O[1], x2: O[0], y2: 14, class: 'f-axis' }, s);
    el('text', { x: W - 30, y: O[1] + 18, class: 'f-t' }, s, 'x'); el('text', { x: O[0] - 18, y: 24, class: 'f-t' }, s, 'y'); el('text', { x: O[0] - 18, y: O[1] + 18, class: 'f-t' }, s, 'O');
    const th = 50 * Math.PI / 180, rho = 75, P = [O[0] + rho * Math.cos(th) * sc, O[1] - rho * Math.sin(th) * sc];
    const dir = [-Math.sin(th), Math.cos(th)];
    el('line', { x1: P[0] - dir[0] * 150 * sc / 2, y1: P[1] + dir[1] * 150 * sc / 2, x2: P[0] + dir[0] * 110 * sc / 2, y2: P[1] - dir[1] * 110 * sc / 2, class: 'f-line' }, s);
    el('line', { x1: O[0], y1: O[1], x2: P[0], y2: P[1], class: 'f-rho' }, s);
    el('path', { d: `M${O[0] + 40} ${O[1]} A40 40 0 0 0 ${O[0] + 40 * Math.cos(th)} ${O[1] - 40 * Math.sin(th)}`, class: 'f-arc' }, s);
    el('text', { x: O[0] + 48, y: O[1] - 14, class: 'f-t b acc' }, s, 'θ');
    el('text', { x: (O[0] + P[0]) / 2 - 24, y: (O[1] + P[1]) / 2 - 2, class: 'f-t b red' }, s, 'ρ');
    const q = 10; el('path', { d: `M${P[0] - Math.cos(th) * q} ${P[1] + Math.sin(th) * q} l${dir[0] * q} ${-dir[1] * q} l${Math.cos(th) * q} ${-Math.sin(th) * q}`, class: 'f-sq' }, s);
    el('text', { x: 300, y: 50, class: 'f-t b' }, s, '直线：x·cosθ + y·sinθ = ρ');
    el('text', { x: 300, y: 74, class: 'f-t' }, s, 'ρ：原点到直线的垂直距离');
    el('text', { x: 300, y: 96, class: 'f-t' }, s, 'θ：这条垂线和 x 轴的夹角');
    el('text', { x: 300, y: 124, class: 'f-t muted' }, s, '为什么不用 y = kx + b？');
    el('text', { x: 300, y: 146, class: 'f-t muted' }, s, '竖直线的 k = ∞，没法存进表格');
  }
  function houghDual(host) {
    const cv = canvas(host, 0.46, 680);
    const P = [62, 28], Q = [22, 72];
    const rhoOf = (p, t) => p[0] * Math.cos(t) + p[1] * Math.sin(t);
    return loop(host, time => {
      const { g, w, h } = cv, c = C(), pw = (w - 20) / 2, ph = h - 34, T1 = 6, T = 10.5, t = time % T;
      g.clearRect(0, 0, w, h);
      const sz = Math.min(pw - 20, ph), ox = 16, oy = 10, X = x => ox + x / 100 * sz, Y = y => oy + sz - y / 100 * sz;
      g.fillStyle = c.bg2; g.fillRect(ox, oy, sz, sz);
      const th = Math.min(1, t / T1) * Math.PI, showQ = t > T1;
      const lineThrough = (p, th, col, wid) => { const d = [-Math.sin(th), Math.cos(th)]; g.strokeStyle = col; g.lineWidth = wid; g.beginPath(); g.moveTo(X(p[0] - d[0] * 160), Y(p[1] - d[1] * 160)); g.lineTo(X(p[0] + d[0] * 160), Y(p[1] + d[1] * 160)); g.stroke(); };
      g.save(); g.beginPath(); g.rect(ox, oy, sz, sz); g.clip();
      const tStar = Math.atan2(-(Q[0] - P[0]), Q[1] - P[1]) + (Math.atan2(-(Q[0] - P[0]), Q[1] - P[1]) < 0 ? Math.PI : 0);
      if (!showQ) {
        lineThrough(P, th, c.org, 2.5);
        const r = rhoOf(P, th); g.strokeStyle = c.red; g.setLineDash([4, 3]); g.lineWidth = 2; g.beginPath(); g.moveTo(X(0), Y(0)); g.lineTo(X(r * Math.cos(th)), Y(r * Math.sin(th))); g.stroke(); g.setLineDash([]);
      } else lineThrough(P, tStar, c.grn, 3);
      g.restore();
      [[P, 'P', c.org], ...(showQ ? [[Q, 'Q', c.pur]] : [])].forEach(([p, n, col]) => { g.fillStyle = col; g.beginPath(); g.arc(X(p[0]), Y(p[1]), 6, 0, 7); g.fill(); g.fillStyle = c.text; g.font = 'bold 13px sans-serif'; g.fillText(n, X(p[0]) + 8, Y(p[1]) - 6); });
      g.fillStyle = c.muted; g.font = '12px sans-serif'; g.fillText(showQ ? '同时穿过 P、Q 的直线只有一条' : '穿过 P 的直线在旋转…', ox, h - 8);
      // 参数空间
      const x0 = pw + 30, w2 = w - x0 - 8, RX = tt => x0 + tt / Math.PI * w2, RY = r => oy + ph / 2 - r / 110 * (ph / 2);
      g.fillStyle = c.bg2; g.fillRect(x0, oy, w2, ph);
      g.strokeStyle = c.border; g.beginPath(); g.moveTo(x0, RY(0)); g.lineTo(x0 + w2, RY(0)); g.stroke();
      const curve = (p, upto, col, wid) => { g.strokeStyle = col; g.lineWidth = wid; g.beginPath(); for (let a = 0; a <= upto + 1e-9; a += Math.PI / 90) { const x = RX(a), y = RY(rhoOf(p, a)); a ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); };
      curve(P, showQ ? Math.PI : th, c.org, 2.5);
      if (showQ) {
        curve(Q, Math.min(Math.PI, (t - T1) / 2.5 * Math.PI), c.pur, 2.5);
        if (t - T1 > 2.5) { g.strokeStyle = c.grn; g.lineWidth = 3; g.beginPath(); g.arc(RX(tStar), RY(rhoOf(P, tStar)), 9, 0, 7); g.stroke(); g.fillStyle = c.grn; g.font = 'bold 12px sans-serif'; g.fillText('交点 = 那条直线', Math.min(RX(tStar) + 12, x0 + w2 - 100), RY(rhoOf(P, tStar)) - 10); }
      } else { g.fillStyle = c.red; g.beginPath(); g.arc(RX(th), RY(rhoOf(P, th)), 6, 0, 7); g.fill(); }
      g.fillStyle = c.muted; g.font = '12px sans-serif';
      g.fillText(showQ ? '每个点都对应一条曲线' : `θ = ${Math.round(th * 180 / Math.PI)}°  ρ = ${Math.round(rhoOf(P, th))}`, x0, h - 8);
      g.fillText('ρ', x0 - 14, oy + ph / 2 + 4);
    });
  }

  /* ================= 拟合 / 配准 ================= */
  const LP = [[1, 2.2], [2, 2.8], [3, 4.3], [4, 4.6], [5, 6.2], [6, 6.5], [7, 7.9]];
  function lsqResidual(host) {
    const cv = canvas(host, 0.5, 680);
    const n = LP.length, mx = LP.reduce((a, p) => a + p[0], 0) / n, my = LP.reduce((a, p) => a + p[1], 0) / n;
    let sxy = 0, sxx = 0; LP.forEach(([x, y]) => { sxy += (x - mx) * (y - my); sxx += (x - mx) ** 2; });
    const kStar = sxy / sxx, sse = k => LP.reduce((a, [x, y]) => a + (y - (k * (x - mx) + my)) ** 2, 0);
    return loop(host, t => {
      const { g, w, h } = cv, c = C(), k = kStar + 0.55 * Math.sin(t * 0.9), b = my - k * mx;
      g.clearRect(0, 0, w, h);
      const pw = w * 0.6, m = 24, X = x => m + x / 8 * (pw - m - 6), Y = y => h - m - y / 9 * (h - m - 10), sc = (pw - m - 6) / 8 / ((h - m - 10) / 9);
      g.strokeStyle = c.border; g.strokeRect(m, 10, pw - m - 6, h - m - 10);
      LP.forEach(([x, y]) => {
        const yh = k * x + b, d = Math.abs(Y(y) - Y(yh));
        g.fillStyle = c.red; g.globalAlpha = 0.16; g.fillRect(X(x), Math.min(Y(y), Y(yh)), d, d); g.globalAlpha = 1;
        g.strokeStyle = c.red; g.lineWidth = 2; g.beginPath(); g.moveTo(X(x), Y(y)); g.lineTo(X(x), Y(yh)); g.stroke();
      });
      g.strokeStyle = Math.abs(k - kStar) < 0.06 ? c.grn : c.org; g.lineWidth = 3; g.beginPath(); g.moveTo(X(0), Y(b)); g.lineTo(X(8), Y(k * 8 + b)); g.stroke();
      LP.forEach(([x, y]) => { g.fillStyle = c.acc; g.beginPath(); g.arc(X(x), Y(y), 5, 0, 7); g.fill(); });
      // 右侧：SSE 随斜率变化
      const x0 = pw + 20, w2 = w - x0 - 8, kk = v => x0 + (v - kStar + 0.6) / 1.2 * w2, maxS = sse(kStar + 0.6), YS = v => h - m - v / maxS * (h - m - 30);
      g.strokeStyle = c.muted; g.lineWidth = 1.5; g.beginPath(); for (let v = kStar - 0.6; v <= kStar + 0.6; v += 0.01) { const px = kk(v), py = YS(sse(v)); v === kStar - 0.6 ? g.moveTo(px, py) : g.lineTo(px, py); } g.stroke();
      g.fillStyle = c.org; g.beginPath(); g.arc(kk(k), YS(sse(k)), 6, 0, 7); g.fill();
      g.fillStyle = c.grn; g.beginPath(); g.arc(kk(kStar), YS(sse(kStar)), 4, 0, 7); g.fill();
      g.fillStyle = c.text; g.font = '12px sans-serif';
      g.fillText(`平方和 SSE = ${sse(k).toFixed(2)}`, x0, 22); g.fillStyle = c.muted; g.fillText('横轴：斜率 k', x0, h - 6); g.fillText('最低点 = 最佳斜率', x0, 40);
      g.fillText('红方块面积 = 残差²', m + 4, 26);
      void sc;
    });
  }
  function ransacVsLsq(host) {
    const W = 560, H = 300, s = svg(host, W, H), m = 30, X = x => m + x / 10 * (W - m - 10), Y = y => H - m - y / 10 * (H - m - 10);
    const inl = range(13).map(i => { const x = 0.6 + i * 0.72; return [x, 0.6 * x + 1.6 + Math.sin(i * 2.3) * 0.22]; });
    const out = [[6, 9.1], [7.1, 9.5], [8.3, 9.2], [8.9, 8.5], [2.3, 7.8], [9.3, 9.8]];
    const fit = P => { const n = P.length, mx = P.reduce((a, p) => a + p[0], 0) / n, my = P.reduce((a, p) => a + p[1], 0) / n; let a = 0, b = 0; P.forEach(([x, y]) => { a += (x - mx) * (y - my); b += (x - mx) ** 2; }); const k = a / b; return [k, my - k * mx]; };
    const [k1, b1] = fit(inl.concat(out)), [k2, b2] = fit(inl), hb = 0.5 * Math.hypot(k2, 1);
    el('polygon', { points: [[0, b2 + hb], [10, 10 * k2 + b2 + hb], [10, 10 * k2 + b2 - hb], [0, b2 - hb]].map(([x, y]) => `${X(x)},${Y(y)}`).join(' '), class: 'f-band' }, s);
    el('line', { x1: X(0), y1: Y(b1), x2: X(10), y2: Y(10 * k1 + b1), class: 'f-bad' }, s);
    el('line', { x1: X(0), y1: Y(b2), x2: X(10), y2: Y(10 * k2 + b2), class: 'f-good' }, s);
    inl.forEach(([x, y]) => el('circle', { cx: X(x), cy: Y(y), r: 5, class: 'f-pin' }, s));
    out.forEach(([x, y]) => el('circle', { cx: X(x), cy: Y(y), r: 5, class: 'f-pout' }, s));
    el('line', { x1: X(0), y1: Y(0), x2: X(10), y2: Y(0), class: 'f-axis' }, s); el('line', { x1: X(0), y1: Y(0), x2: X(0), y2: Y(10), class: 'f-axis' }, s);
    el('text', { x: X(0.3), y: 22, class: 'f-t red b' }, s, '红虚线：全部点最小二乘（被右上角坏点拉歪）');
    el('text', { x: X(0.3), y: 42, class: 'f-t grn b' }, s, '绿线 + 色带：RANSAC 找到的直线和容差范围');
  }
  function icpIdea(host) {
    const run = Viz.icpRun ? Viz.icpRun(10) : null;
    if (!run) return;
    const cv = canvas(host, 0.55, 600), its = run.its, all = run.T.concat(...its.map(s => s.S));
    const bx = [Math.min(...all.map(p => p[0])) - 0.8, Math.max(...all.map(p => p[0])) + 0.8, Math.min(...all.map(p => p[1])) - 0.8, Math.max(...all.map(p => p[1])) + 0.8];
    const per = 1.6, N = Math.min(its.length, 6);
    return loop(host, t => {
      const { g, w, h } = cv, c = C(), sc = Math.min((w - 20) / (bx[1] - bx[0]), (h - 30) / (bx[3] - bx[2]));
      const X = x => 10 + (x - bx[0]) * sc, Y = y => h - 22 - (y - bx[2]) * sc;
      const tt = t % (N * per + 2), i = Math.min(N - 1, Math.floor(tt / per)), f = Math.min(1, (tt - i * per) / per), it = its[i];
      g.clearRect(0, 0, w, h);
      const ease = f < 0.45 ? 0 : Math.min(1, (f - 0.45) / 0.45), e = ease * ease * (3 - 2 * ease);
      const S = tt >= N * per ? its[N - 1].S2 : it.S.map((p, k) => [p[0] + (it.S2[k][0] - p[0]) * e, p[1] + (it.S2[k][1] - p[1]) * e]);
      if (f < 0.5 && tt < N * per) { g.strokeStyle = c.muted; g.globalAlpha = 0.6; g.lineWidth = 1; it.match.forEach(([j], k) => { g.beginPath(); g.moveTo(X(it.S[k][0]), Y(it.S[k][1])); g.lineTo(X(run.T[j][0]), Y(run.T[j][1])); g.stroke(); }); g.globalAlpha = 1; }
      run.T.forEach(([x, y]) => { g.fillStyle = c.acc; g.beginPath(); g.arc(X(x), Y(y), 5, 0, 7); g.fill(); });
      S.forEach(([x, y]) => { g.fillStyle = c.org; g.beginPath(); g.arc(X(x), Y(y), 4.5, 0, 7); g.fill(); });
      g.fillStyle = c.text; g.font = '12px sans-serif';
      g.fillText(tt >= N * per ? '对齐完成 ✓' : `第 ${i + 1} 轮：${f < 0.45 ? '找最近点（灰线）' : '按最佳旋转+平移挪过去'}`, 10, h - 6);
    });
  }

  const FIGS = {
    'bigO': bigO, 'bubble-pass': bubblePass, 'quick-partition': quickPartition, 'merge-tree': mergeTree,
    'binary-guess': binaryGuess, 'bfs-ripple': bfsRipple, 'tree-order': treeOrder, 'lcs-match': lcsMatch, 'lcs-dep': lcsDep, 'quick-worst': quickWorst,
    'dijkstra-relax': relax, 'astar-vs-bfs': astarVsBfs, 'pixel-grid': pixelGrid, 'conv-1d': conv1d,
    'filter-demo': filterDemo, 'gauss-curve': gaussCurve, 'edge-profile': edgeProfile,
    'hough-polar': houghPolar, 'hough-dual': houghDual, 'lsq-residual': lsqResidual, 'ransac-vs-lsq': ransacVsLsq, 'icp-idea': icpIdea
  };
  function mount(host, name, args) {
    const f = FIGS[name];
    if (!f) { host.innerHTML = `<div class="muted">没有名为 "${name}" 的配图</div>`; return; }
    try { f(host, args || {}); } catch (e) { host.innerHTML = `<div class="muted">配图出错：${e.message}</div>`; console.error(e); }
  }
  function destroyAll() { [...live].forEach(x => x.destroy()); }
  window.Figs = { mount, destroyAll, FIGS };
})();
