/* 新增算法演示：Dijkstra、A*、卷积、Sobel、霍夫直线、最小二乘、RANSAC、ICP
   和 viz.js 共用一个播放器：gen() 生成帧，draw() 画一帧 */
(function () {
  const { svgEl, esc, ALGOS } = Viz;
  const range = n => Array.from({ length: n }, (_, i) => i);
  function rng(seed) {
    let s = seed >>> 0;
    return function () { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  const stageW = st => Math.max(300, st.clientWidth - 4);
  function mkSvg(stage, W, H) { stage.innerHTML = ''; return svgEl('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H }, stage); }
  const fmt = (v, d = 1) => { if (v === Infinity) return '∞'; const r = Math.round(v * 10 ** d) / 10 ** d; return Object.is(r, -0) ? '0' : String(r); };
  const cssv = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

  /* ================= Dijkstra ================= */
  const DJ_N = [['A', 50, 150], ['B', 170, 55], ['C', 170, 245], ['D', 310, 150], ['E', 450, 55], ['F', 450, 245], ['G', 570, 150]];
  const DJ_E = [[0, 1, 4], [0, 2, 2], [1, 2, 1], [1, 3, 5], [2, 3, 8], [2, 5, 10], [3, 4, 2], [3, 5, 6], [4, 6, 3], [5, 6, 2], [4, 5, 3]];
  /* Dijkstra 下方的数据面板：距离表 + 优先队列 */
  function djDs(f) {
    if (!f.dist) return '';
    const done = new Set(f.done || []), nm = i => DJ_N[i][0];
    const dist = f.dist.map((d, i) => `<span class="ds-item${done.has(i) ? ' done' : ''}">${nm(i)}:${d === Infinity ? '∞' : d}${f.prev && f.prev[i] != null && f.prev[i] >= 0 ? `<small>←${nm(f.prev[i])}</small>` : ''}</span>`).join('');
    const pq = (f.pq || []).slice().sort((a, b) => a[0] - b[0]).map(([d, i], k) => `<span class="ds-item${k === 0 ? ' top' : ''}">(${d}, ${nm(i)})</span>`).join('') || '<span class="muted">空</span>';
    return `<div class="ds-row"><b>距离表</b>${dist}</div><div class="ds-row"><b>优先队列</b>${pq}<span class="muted" style="font-size:12px">（最小的先出）</span></div>`;
  }
  function djGen(args, st) {
    const E = st.edges || (st.edges = DJ_E.map(e => e.slice()));
    const n = DJ_N.length, adj = range(n).map(() => []);
    E.forEach(([a, b, w], k) => { adj[a].push([b, w, k]); adj[b].push([a, w, k]); });
    const dist = Array(n).fill(Infinity), prev = Array(n).fill(-1), done = new Set(), F = [];
    let pq = [];
    const nm = i => DJ_N[i][0];
    const snap = o => F.push(Object.assign({ dist: dist.slice(), prev: prev.slice(), done: [...done], pq: pq.map(x => x.slice()) }, o));
    dist[0] = 0; pq.push([0, 0]);
    snap({ msg: '起点 A 的距离设为 0，其它点先设成 ∞（还不知道怎么走过去）。把 A 放进"待处理"的优先队列。', line: 1 });
    while (pq.length) {
      pq.sort((x, y) => x[0] - y[0]);
      const [d, u] = pq.shift();
      if (d > dist[u] || done.has(u)) { snap({ cur: u, msg: `取出 ${nm(u)}(${d})，但它已经确定过了（有更短的 ${dist[u]}），这是过期记录，跳过`, line: 4 }); continue; }
      done.add(u);
      snap({ cur: u, msg: `队列里距离最小的是 ${nm(u)}（${d}）。所有边都是正数，不可能再绕出更短的路，${nm(u)} 的最短距离就此确定。`, line: 3 });
      for (const [v, w, k] of adj[u]) {
        if (done.has(v)) continue;
        const nd = dist[u] + w;
        if (nd < dist[v]) {
          const old = dist[v]; dist[v] = nd; prev[v] = u; pq.push([nd, v]);
          snap({ cur: u, edge: k, upd: v, msg: `松弛 ${nm(u)}→${nm(v)}：${dist[u]} + ${w} = ${nd} < ${fmt(old)}，经过 ${nm(u)} 更近！更新 dist[${nm(v)}] = ${nd}，前驱记为 ${nm(u)}`, line: 7 });
        } else snap({ cur: u, edge: k, msg: `松弛 ${nm(u)}→${nm(v)}：${dist[u]} + ${w} = ${nd} ≥ ${dist[v]}，没有更近，不更新`, line: 6 });
      }
    }
    const path = []; for (let v = n - 1; v !== -1; v = prev[v]) path.unshift(v);
    const pathEdges = [];
    for (let i = 1; i < path.length; i++) pathEdges.push(E.findIndex(e => (e[0] === path[i - 1] && e[1] === path[i]) || (e[1] === path[i - 1] && e[0] === path[i])));
    snap({ path, pathEdges, msg: `全部确定！A 到 G 最短距离 = ${dist[n - 1]}，路线 ${path.map(nm).join(' → ')}（从 G 顺着"前驱"倒着找回 A）`, line: -1 });
    return F;
  }
  function djDraw(stage, f, st) {
    const svg = mkSvg(stage, 620, 300), E = st.edges;
    const tree = new Set();
    f.prev.forEach((p, v) => { if (p >= 0) tree.add(E.findIndex(e => (e[0] === p && e[1] === v) || (e[1] === p && e[0] === v))); });
    const pe = new Set(f.pathEdges || []), inPQ = new Set(f.pq.map(x => x[1]));
    E.forEach(([a, b, w], k) => {
      const A = DJ_N[a], B = DJ_N[b];
      let cls = 'g-edge';
      if (pe.has(k)) cls += ' path'; else if (k === f.edge) cls += ' relax'; else if (tree.has(k)) cls += ' tree';
      svgEl('line', { x1: A[1], y1: A[2], x2: B[1], y2: B[2], class: cls }, svg);
      const mx = (A[1] + B[1]) / 2, my = (A[2] + B[2]) / 2;
      svgEl('rect', { x: mx - 12, y: my - 11, width: 24, height: 22, rx: 7, class: 'g-wlab' + (k === f.edge ? ' relax' : '') }, svg);
      svgEl('text', { x: mx, y: my + 1, class: 'g-w' }, svg, w);
    });
    DJ_N.forEach(([nm, x, y], i) => {
      let cls = 'g-node';
      if (f.path && f.path.includes(i)) cls += ' path'; else if (i === f.cur) cls += ' cur'; else if (i === f.upd) cls += ' upd';
      else if (f.done.includes(i)) cls += ' done'; else if (inPQ.has(i)) cls += ' front';
      svgEl('circle', { cx: x, cy: y, r: 21, class: cls }, svg);
      svgEl('text', { x, y: y + 1, class: 'g-name' }, svg, nm);
      svgEl('text', { x, y: y < 100 ? y - 30 : y + 38, class: 'g-dist' + (i === f.upd ? ' upd' : '') }, svg, 'd=' + fmt(f.dist[i]));
    });
  }

  /* ================= A* ================= */
  const AS = { R: 8, C: 12, S: 3 * 12 + 1, T: 3 * 12 + 10, W: '0,5 1,5 2,5 3,5 4,5 5,5 2,8 3,8 4,8 5,8 6,8 6,2 6,3' };
  function asWalls(st) {
    if (!st.walls) { st.walls = new Set(); AS.W.split(' ').forEach(p => { const [r, c] = p.split(',').map(Number); st.walls.add(r * AS.C + c); }); }
    return st.walls;
  }
  function asNb(k, walls) {
    const r = Math.floor(k / AS.C), c = k % AS.C, out = [];
    Viz.DIRS.forEach(([dr, dc]) => { const nr = r + dr, nc = c + dc; if (nr >= 0 && nr < AS.R && nc >= 0 && nc < AS.C && !walls.has(nr * AS.C + nc)) out.push(nr * AS.C + nc); });
    return out;
  }
  function asGen(args, st) {
    const walls = asWalls(st), { S, T, C } = AS, F = [];
    const h = k => Math.abs(Math.floor(k / C) - Math.floor(T / C)) + Math.abs(k % C - T % C);
    const rc = k => `(${Math.floor(k / C)},${k % C})`;
    const g = new Map([[S, 0]]), parent = new Map(), open = new Set([S]), closed = new Set();
    const snap = o => F.push(Object.assign({ open: [...open], closed: [...closed], g: [...g] }, o));
    snap({ msg: `A* = 已走的步数 g + 到终点的估计 h（这里用曼哈顿距离：横向差 + 纵向差）。起点 g=0，h=${h(S)}，f=${h(S)}。`, line: 0 });
    let found = false;
    while (open.size) {
      let cur = -1, bf = Infinity, bh = Infinity;
      open.forEach(k => { const fk = g.get(k) + h(k); if (fk < bf || (fk === bf && h(k) < bh)) { cur = k; bf = fk; bh = h(k); } });
      snap({ cur, msg: `open 里 f 最小的是 ${rc(cur)}：g=${g.get(cur)}（离起点）+ h=${h(cur)}（估计离终点）= f=${bf}`, line: 2 });
      if (cur === T) { found = true; break; }
      open.delete(cur); closed.add(cur);
      const add = [];
      asNb(cur, walls).forEach(nx => {
        if (closed.has(nx)) return;
        const ng = g.get(cur) + 1;
        if (ng < (g.has(nx) ? g.get(nx) : Infinity)) { g.set(nx, ng); parent.set(nx, cur); open.add(nx); add.push(nx); }
      });
      snap({ cur, msg: add.length ? `展开 ${rc(cur)}：邻居 ${add.map(k => `${rc(k)} f=${g.get(k)}+${h(k)}=${g.get(k) + h(k)}`).join('，')}` : `展开 ${rc(cur)}：没有更好的邻居`, line: add.length ? 9 : 5 });
    }
    // 对比 BFS 展开数
    const seen = new Set([S]), q = [S]; let bfsN = 0;
    while (q.length) { const k = q.shift(); bfsN++; if (k === T) break; asNb(k, walls).forEach(nx => { if (!seen.has(nx)) { seen.add(nx); q.push(nx); } }); }
    if (found) {
      const p = []; for (let k = T; k != null; k = parent.get(k)) p.unshift(k);
      snap({ path: p, msg: `到达终点！路径 ${p.length - 1} 步。A* 只展开了 ${closed.size + 1} 格，同样的迷宫 BFS 要展开 ${bfsN} 格——估计值 h 让搜索一直朝终点方向走。`, line: -1 });
    } else snap({ msg: '起点到终点不通（墙把路堵死了），点格子去掉一些墙试试', line: -1 });
    return F;
  }
  function asDraw(stage, f, st) {
    const walls = asWalls(st), { R, C, S, T } = AS;
    const W = stageW(stage), cs = Math.min(44, Math.floor(W / C));
    const svg = mkSvg(stage, cs * C, cs * R);
    svg.setAttribute('style', `max-width:${cs * C}px;margin:0 auto`);
    const open = new Set(f.open), closed = new Set(f.closed), path = new Set(f.path || []), g = new Map(f.g);
    const h = k => Math.abs(Math.floor(k / C) - Math.floor(T / C)) + Math.abs(k % C - T % C);
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
      const k = r * C + c;
      let cls = 'cell';
      if (walls.has(k)) cls += ' wall'; else if (path.has(k)) cls += ' path'; else if (k === f.cur) cls += ' cur';
      else if (open.has(k)) cls += ' front'; else if (closed.has(k)) cls += ' visit';
      if ((k === S || k === T) && !path.has(k) && k !== f.cur) cls = 'cell cell-se';
      const rect = svgEl('rect', { x: c * cs, y: r * cs, width: cs, height: cs, rx: 4, class: cls }, svg);
      if (k === S || k === T) svgEl('text', { x: c * cs + cs / 2, y: r * cs + cs / 2, class: 'cell-t' }, svg, k === S ? 'S' : 'T');
      else if (g.has(k) && cs >= 26 && !walls.has(k)) svgEl('text', { x: c * cs + cs / 2, y: r * cs + cs / 2, class: 'cell-f' + (path.has(k) || k === f.cur ? ' on' : '') }, svg, g.get(k) + h(k));
      rect.addEventListener('click', () => { if (k === S || k === T) return; walls.has(k) ? walls.delete(k) : walls.add(k); st.rebuild(); });
    }
  }

  /* ================= 卷积 ================= */
  const IMG_SQ = [[1, 1, 1, 1, 1, 1, 1], [1, 1, 1, 1, 1, 1, 1], [1, 1, 9, 9, 9, 1, 1], [1, 1, 9, 9, 9, 1, 1], [1, 1, 9, 9, 9, 1, 1], [1, 1, 1, 1, 1, 1, 1], [1, 1, 1, 1, 1, 1, 1]];
  const KER = {
    blur: { name: '均值模糊', k: [1, 1, 1, 1, 1, 1, 1, 1, 1], div: 9 },
    gauss: { name: '高斯模糊', k: [1, 2, 1, 2, 4, 2, 1, 2, 1], div: 16 },
    sharpen: { name: '锐化', k: [0, -1, 0, -1, 5, -1, 0, -1, 0], div: 1 },
    edge: { name: '边缘（拉普拉斯）', k: [0, 1, 0, 1, -4, 1, 0, 1, 0], div: 1 },
    sobelx: { name: 'Sobel X', k: [-1, 0, 1, -2, 0, 2, -1, 0, 1], div: 1 }
  };
  function kernelOf(s) {
    s = String(s || 'blur').trim();
    if (KER[s]) return KER[s];
    const nums = Viz.parseNums(s);
    return nums.length === 9 ? { name: '自定义', k: nums, div: 1 } : KER.blur;
  }
  function convGen(args) {
    const K = kernelOf(args.kernel), img = IMG_SQ, n = img.length, m = n - 2, F = [];
    const out = range(m).map(() => Array(m).fill(null));
    const terms = (r, c) => range(9).map(t => ({ v: img[r + Math.floor(t / 3)][c + t % 3], w: K.k[t] }));
    const show = (ts, upto) => ts.slice(0, upto).filter(x => x.w !== 0).map(x => `${x.v}×${x.w < 0 ? `(${x.w})` : x.w}`).join(' + ') || '0';
    F.push({ out: out.map(r => r.slice()), msgHtml: `输入是 7×7 的小图（数字是亮度，9 最亮）。卷积核 <b>${esc(K.name)}</b> 是 3×3 的权重表，把它盖在图上，<b>对应格子相乘再加起来</b>，就得到输出的一个像素。`, line: 0 });
    for (let r = 0; r < m; r++) for (let c = 0; c < m; c++) {
      const ts = terms(r, c), sum = ts.reduce((a, x) => a + x.v * x.w, 0), val = sum / K.div;
      if (r === 0 && c === 0) {
        for (let t = 0; t < 9; t++) {
          const part = ts.slice(0, t + 1).reduce((a, x) => a + x.v * x.w, 0);
          F.push({ pos: [r, c], part: t, out: out.map(x => x.slice()), msgHtml: `第 ${t + 1} 格：图像值 ${ts[t].v} × 核权重 ${ts[t].w} = ${ts[t].v * ts[t].w}，累加到 ${part}`, line: 3 });
        }
      }
      out[r][c] = val;
      F.push({ pos: [r, c], out: out.map(x => x.slice()), msgHtml: `输出[${r}][${c}] = ${show(ts, 9)} = <b>${sum}</b>${K.div !== 1 ? ` ÷ ${K.div} = <b>${fmt(val)}</b>` : ''}　<span class="muted">（权重为 0 的格子省略）</span>`, line: K.div !== 1 ? 4 : 3 });
    }
    F.push({ out, msgHtml: `完成：7×7 的图经过 3×3 的核，输出 5×5（边缘一圈不够盖满，被"吃掉"了；想保持尺寸可以先在四周补 0，叫 padding）。`, line: 5 });
    return F;
  }
  function gridCells(svg, x0, y0, cs, M, colorOf, label, opts) {
    opts = opts || {};
    svgEl('text', { x: x0, y: y0 - 8, class: 'g-lab' }, svg, label);
    M.forEach((row, r) => row.forEach((v, c) => {
      const fill = v == null ? null : colorOf(v);
      svgEl('rect', { x: x0 + c * cs, y: y0 + r * cs, width: cs, height: cs, class: 'px' + (v == null ? ' empty' : ''), style: fill ? `fill:${fill}` : '' }, svg);
      if (v != null) {
        const light = opts.textColor ? opts.textColor(v) : null;
        svgEl('text', { x: x0 + c * cs + cs / 2, y: y0 + r * cs + cs / 2 + 1, class: 'px-t', style: `font-size:${Math.max(9, Math.min(14, cs * 0.38))}px${light ? ';fill:' + light : ''}` }, svg, typeof v === 'number' ? fmt(v) : v);
      }
    }));
  }
  const gray = (v, lo, hi) => { const t = Math.max(0, Math.min(1, (v - lo) / (hi - lo || 1))); const L = Math.round(18 + t * 74); return `hsl(220 10% ${L}%)`; };
  const grayText = (v, lo, hi) => ((v - lo) / (hi - lo || 1) > 0.55 ? '#1c1c1e' : '#fff');
  const divColor = (v, M) => { const t = Math.max(-1, Math.min(1, v / (M || 1))); return t >= 0 ? `hsl(12 85% ${96 - t * 46}%)` : `hsl(214 85% ${96 + t * 46}%)`; };
  function convDraw(stage, f, st) {
    const K = kernelOf(st.args.kernel), img = IMG_SQ;
    const W = stageW(stage), narrow = W < 560;
    const cs = narrow ? Math.min(34, Math.floor((W - 46) / 10)) : Math.min(40, Math.floor((W - 110) / 15));
    const top = 26;
    const kx = 7 * cs + (narrow ? 30 : 44), ox = narrow ? Math.round((7 * cs + 30 + 3 * cs - 5 * cs) / 2) : kx + 3 * cs + 44;
    const oy = narrow ? top + 7 * cs + 40 : top + cs;
    const Wt = narrow ? kx + 3 * cs + 4 : ox + 5 * cs + 4, Ht = narrow ? oy + 5 * cs + 6 : top + 7 * cs + 6;
    const svg = mkSvg(stage, Wt, Ht);
    svg.setAttribute('style', `max-width:${Wt}px;margin:0 auto`);
    gridCells(svg, 0, top, cs, img, v => gray(v, 0, 9), '输入 7×7', { textColor: v => grayText(v, 0, 9) });
    const kM = range(3).map(r => range(3).map(c => K.k[r * 3 + c]));
    const kMax = Math.max(...K.k.map(Math.abs));
    gridCells(svg, kx, top + 2 * cs, cs, kM, v => divColor(v, kMax), K.div !== 1 ? `核 ÷${K.div}` : '卷积核');
    svgEl('text', { x: kx - (narrow ? 15 : 22), y: top + 3.5 * cs + 6, class: 'g-op' }, svg, '∗');
    if (!narrow) svgEl('text', { x: ox - 22, y: top + 3.5 * cs + 6, class: 'g-op' }, svg, '=');
    const vals = f.out.flat().filter(v => v != null), neg = K.k.some(w => w < 0);
    const oMax = Math.max(1, ...vals.map(Math.abs));
    gridCells(svg, ox, oy, cs, f.out, v => neg ? divColor(v, oMax) : gray(v, 0, 9), '输出 5×5', { textColor: v => neg ? '#1c1c1e' : grayText(v, 0, 9) });
    if (f.pos) {
      const [r, c] = f.pos;
      svgEl('rect', { x: c * cs, y: top + r * cs, width: 3 * cs, height: 3 * cs, class: 'win' }, svg);
      svgEl('rect', { x: ox + c * cs, y: oy + r * cs, width: cs, height: cs, class: 'win out' }, svg);
      if (f.part != null) {
        const t = f.part, rr = Math.floor(t / 3), cc = t % 3;
        svgEl('rect', { x: (c + cc) * cs + 2, y: top + (r + rr) * cs + 2, width: cs - 4, height: cs - 4, class: 'win hot' }, svg);
        svgEl('rect', { x: kx + cc * cs + 2, y: top + 2 * cs + rr * cs + 2, width: cs - 4, height: cs - 4, class: 'win hot' }, svg);
      }
    }
  }

  /* ================= Sobel ================= */
  const SX = [-1, 0, 1, -2, 0, 2, -1, 0, 1], SY = [-1, -2, -1, 0, 0, 0, 1, 2, 1];
  function sobelGen() {
    const img = IMG_SQ, m = 5, F = [];
    const gx = range(m).map(() => Array(m).fill(null)), gy = gx.map(r => r.slice()), mag = gx.map(r => r.slice()), ang = gx.map(r => r.slice());
    const cp = () => ({ gx: gx.map(r => r.slice()), gy: gy.map(r => r.slice()), mag: mag.map(r => r.slice()), ang: ang.map(r => r.slice()) });
    const at = (r, c, t) => img[r + Math.floor(t / 3)][c + t % 3];
    const expr = (r, c, K) => range(9).filter(t => K[t]).map(t => `${at(r, c, t)}×${K[t] < 0 ? `(${K[t]})` : K[t]}`).join(' + ');
    F.push(Object.assign(cp(), { msgHtml: '边缘 = 亮度突然变化的地方。用两个 3×3 核分别测"左右方向"的变化 G<sub>x</sub> 和"上下方向"的变化 G<sub>y</sub>，再合成变化强度 |G|。', line: 0 }));
    for (let r = 0; r < m; r++) for (let c = 0; c < m; c++) {
      let a = 0, b = 0;
      for (let t = 0; t < 9; t++) { a += at(r, c, t) * SX[t]; b += at(r, c, t) * SY[t]; }
      const g = Math.hypot(a, b), th = Math.atan2(b, a) * 180 / Math.PI;
      if (r === 0 && c === 0) {
        gx[r][c] = a;
        F.push(Object.assign(cp(), { pos: [r, c], which: 'x', msgHtml: `G<sub>x</sub>（右边减左边）= ${expr(r, c, SX)} = <b>${a}</b>`, line: 2 }));
        gy[r][c] = b;
        F.push(Object.assign(cp(), { pos: [r, c], which: 'y', msgHtml: `G<sub>y</sub>（下边减上边）= ${expr(r, c, SY)} = <b>${b}</b>`, line: 3 }));
      }
      gx[r][c] = a; gy[r][c] = b; mag[r][c] = g; ang[r][c] = th;
      F.push(Object.assign(cp(), { pos: [r, c], msgHtml: `位置(${r},${c})：G<sub>x</sub> = ${a}，G<sub>y</sub> = ${b}，|G| = √(${a}² + ${b}²) = <b>${fmt(g)}</b>${g ? `，方向 atan2(G<sub>y</sub>, G<sub>x</sub>) = ${fmt(th, 0)}°（箭头指向变亮的方向）` : '（这里平坦，没有边）'}`, line: 4 }));
    }
    F.push(Object.assign(cp(), { msgHtml: '完成：|G| 大的格子连成一圈，正是亮方块的边框；箭头都指向变亮的一侧，和边缘垂直。再设一个阈值就能把边缘挑出来。', line: 5 }));
    return F;
  }
  function sobelDraw(stage, f) {
    const W = stageW(stage), wide = W >= 640;
    const cs = wide ? Math.min(34, Math.floor((W - 90) / 22)) : Math.min(34, Math.floor((W - 30) / 12));
    const top = 24;
    let pos;
    if (wide) { const g = 24; pos = { img: [0, top], gx: [7 * cs + g, top + cs], gy: [12 * cs + 2 * g, top + cs], mag: [17 * cs + 3 * g, top + cs] }; }
    else { const g = 24; pos = { img: [0, top], mag: [7 * cs + g, top + cs], gx: [0, top + 7 * cs + 34], gy: [5 * cs + g, top + 7 * cs + 34] }; }
    const Wt = wide ? 22 * cs + 76 : 12 * cs + 28, Ht = wide ? top + 7 * cs + 4 : top + 12 * cs + 40;
    const svg = mkSvg(stage, Wt, Ht);
    svg.setAttribute('style', `max-width:${Wt}px;margin:0 auto`);
    gridCells(svg, pos.img[0], pos.img[1], cs, IMG_SQ, v => gray(v, 0, 9), '输入', { textColor: v => grayText(v, 0, 9) });
    gridCells(svg, pos.gx[0], pos.gx[1], cs, f.gx, v => divColor(v, 32), 'Gx 左右变化', { textColor: () => '#1c1c1e' });
    gridCells(svg, pos.gy[0], pos.gy[1], cs, f.gy, v => divColor(v, 32), 'Gy 上下变化', { textColor: () => '#1c1c1e' });
    gridCells(svg, pos.mag[0], pos.mag[1], cs, f.mag, v => gray(v, 0, 45), '|G| 和方向', { textColor: v => grayText(v, 0, 45) });
    f.mag.forEach((row, r) => row.forEach((g, c) => {
      if (!g) return;
      const a = f.ang[r][c] * Math.PI / 180, L = cs * 0.36 * Math.min(1, 0.45 + g / 45);
      const cx = pos.mag[0] + c * cs + cs / 2, cy = pos.mag[1] + r * cs + cs / 2;
      svgEl('line', { x1: cx - Math.cos(a) * L, y1: cy - Math.sin(a) * L, x2: cx + Math.cos(a) * L, y2: cy + Math.sin(a) * L, class: 'arrow', 'marker-end': 'url(#ah)' }, svg);
    }));
    const defs = svgEl('defs', {}, svg), mk = svgEl('marker', { id: 'ah', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 5, markerHeight: 5, orient: 'auto-start-reverse' }, defs);
    svgEl('path', { d: 'M0 0L10 5L0 10z', class: 'arrow-h' }, mk);
    if (f.pos) {
      const [r, c] = f.pos;
      svgEl('rect', { x: pos.img[0] + c * cs, y: pos.img[1] + r * cs, width: 3 * cs, height: 3 * cs, class: 'win' }, svg);
      ['gx', 'gy', 'mag'].forEach(k => { if (!f.which || f.which === k.slice(1)) svgEl('rect', { x: pos[k][0] + c * cs, y: pos[k][1] + r * cs, width: cs, height: cs, class: 'win out' }, svg); });
    }
  }

  /* ================= 霍夫直线 ================= */
  const HT = { NT: 90, NR: 60, RMIN: -100, RMAX: 145 };
  HT.BR = (HT.RMAX - HT.RMIN) / HT.NR;
  function houghDefault() {
    const p = [];
    [10, 25, 40, 55, 70, 85].forEach(x => p.push([x, 0.5 * x + 20]));
    [15, 30, 45, 60].forEach(x => p.push([x, -1.2 * x + 110]));
    p.push([80, 12], [35, 88]);
    return p;
  }
  function houghRandom(seed) {
    const R = rng(seed), p = [];
    for (let L = 0; L < 2; L++) {
      const k = (R() * 2 - 1) * 1.6, b = 30 + R() * 40 - k * 50, n = L ? 4 : 6;
      for (let i = 0; i < n; i++) { const x = 8 + R() * 84, y = k * x + b; if (y > 3 && y < 97) p.push([x, y]); }
    }
    for (let i = 0; i < 3; i++) p.push([5 + R() * 90, 5 + R() * 90]);
    return p;
  }
  function houghLine(ti, ri) { const th = (ti + 0.5) * Math.PI / HT.NT; return { th, rho: HT.RMIN + (ri + 0.5) * HT.BR }; }
  function houghGen(args, st) {
    if (!st.pts) st.pts = houghDefault();
    const P = st.pts, { NT, NR } = HT, acc = new Int16Array(NT * NR), F = [];
    F.push({ k: -1, acc: acc.slice(), msgHtml: '左边是图像里检测到的点（比如边缘点）。目标：找出哪些点排成了直线。右边是"参数空间"：横轴 θ（角度），纵轴 ρ（距离），每一格代表一条直线。', line: 0 });
    P.forEach(([x, y], k) => {
      for (let t = 0; t < NT; t++) {
        const th = (t + 0.5) * Math.PI / NT, rho = x * Math.cos(th) + y * Math.sin(th);
        const ri = Math.floor((rho - HT.RMIN) / HT.BR);
        if (ri >= 0 && ri < NR) acc[t * NR + ri]++;
      }
      F.push({ k, acc: acc.slice(), msgHtml: `第 ${k + 1} 个点 (${fmt(x, 0)}, ${fmt(y, 0)})：穿过它的所有直线，在右边连成一条正弦曲线 ρ = ${fmt(x, 0)}·cosθ + ${fmt(y, 0)}·sinθ。曲线经过的每一格都 +1 票。`, line: 3 });
    });
    const found = [], a2 = acc.slice();
    for (let p = 0; p < 2; p++) {
      let best = -1, bi = 0;
      for (let i = 0; i < a2.length; i++) if (a2[i] > best) { best = a2[i]; bi = i; }
      if (best < 3) break;
      const ti = Math.floor(bi / NR), ri = bi % NR;
      found.push({ ti, ri, votes: best });
      for (let dt = -6; dt <= 6; dt++) for (let dr = -4; dr <= 4; dr++) { const t = ti + dt, r = ri + dr; if (t >= 0 && t < NT && r >= 0 && r < NR) a2[t * NR + r] = 0; }
      const { th, rho } = houghLine(ti, ri);
      F.push({ k: P.length - 1, acc: acc.slice(), lines: found.slice(), msgHtml: `找票数最多的格子：θ ≈ ${fmt(th * 180 / Math.PI, 0)}°，ρ ≈ ${fmt(rho, 0)}，得 <b>${best}</b> 票 = 有 ${best} 个点的曲线在这里相交 = 它们共线。这一格就是一条检测出的直线（左图${p ? '紫' : '绿'}线）。`, line: 5 });
    }
    F.push({ k: P.length - 1, acc: acc.slice(), lines: found, msgHtml: found.length ? `完成：共检测出 ${found.length} 条直线。不在线上的噪声点只投了零散的票，形成不了峰值，自动被忽略。点左图可以加点，看看投票怎么变。` : '点太少，还没有形成明显的峰值。点左图加几个排成一条线的点试试。', line: -1 });
    return F;
  }
  function houghDraw(stage, f, st) {
    const P = st.pts, W = stageW(stage), narrow = W < 560;
    const pw = narrow ? W : Math.floor((W - 16) / 2), ph = Math.round(pw * (narrow ? 0.78 : 0.86));
    stage.innerHTML = `<div class="hough"><canvas></canvas><canvas></canvas></div>`;
    const [c1, c2] = stage.querySelectorAll('canvas');
    const dpr = window.devicePixelRatio || 1;
    [c1, c2].forEach(c => { c.width = pw * dpr; c.height = ph * dpr; c.style.width = pw + 'px'; c.style.height = ph + 'px'; c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0); });
    const col = { text: cssv('--text'), muted: cssv('--muted'), border: cssv('--border'), acc: cssv('--accent'), hot: cssv('--c-swap'), ok: cssv('--c-done'), pv: cssv('--c-pivot'), bg: cssv('--surface-2') };
    const LC = [col.ok, col.pv];
    // ---- 图像空间
    const g = c1.getContext('2d'), m = 26, sz = Math.min(pw - m - 10, ph - m - 22);
    const X = x => m + x / 100 * sz, Y = y => 14 + sz - y / 100 * sz;
    g.fillStyle = col.bg; g.fillRect(m, 14, sz, sz);
    g.strokeStyle = col.border; g.lineWidth = 1; g.strokeRect(m, 14, sz, sz);
    g.fillStyle = col.muted; g.font = '12px sans-serif'; g.fillText('图像空间 (x, y)', m, ph - 4); g.fillText('0', m - 12, 14 + sz + 2);
    g.save(); g.beginPath(); g.rect(m, 14, sz, sz); g.clip();
    (f.lines || []).forEach((L, i) => {
      const { th, rho } = houghLine(L.ti, L.ri), c = Math.cos(th), s = Math.sin(th);
      let p1, p2;
      if (Math.abs(s) > 0.3) { p1 = [0, rho / s]; p2 = [100, (rho - 100 * c) / s]; } else { p1 = [rho / c, 0]; p2 = [(rho - 100 * s) / c, 100]; }
      g.strokeStyle = LC[i]; g.lineWidth = 3; g.beginPath(); g.moveTo(X(p1[0]), Y(p1[1])); g.lineTo(X(p2[0]), Y(p2[1])); g.stroke();
    });
    g.restore();
    P.forEach(([x, y], k) => {
      g.beginPath(); g.arc(X(x), Y(y), k === f.k && !f.lines ? 7 : 5, 0, 7);
      g.fillStyle = k > f.k ? col.border : k === f.k && !f.lines ? col.hot : col.acc; g.fill();
    });
    // ---- 参数空间
    const h = c2.getContext('2d'), m2 = 30, w2 = pw - m2 - 8, h2 = ph - 40;
    const { NT, NR } = HT, mx = Math.max(1, ...f.acc);
    const cw = w2 / NT, ch = h2 / NR;
    h.fillStyle = col.bg; h.fillRect(m2, 10, w2, h2);
    for (let t = 0; t < NT; t++) for (let r = 0; r < NR; r++) {
      const v = f.acc[t * NR + r]; if (!v) continue;
      const q = v / mx;
      h.fillStyle = `hsla(${40 - q * 40} 95% ${62 - q * 22}% / ${0.25 + q * 0.75})`;
      h.fillRect(m2 + t * cw, 10 + (NR - 1 - r) * ch, cw + 0.5, ch + 0.5);
    }
    const RY = rho => 10 + h2 - (rho - HT.RMIN) / (HT.RMAX - HT.RMIN) * h2;
    P.forEach(([x, y], k) => {
      if (k > f.k) return;
      h.strokeStyle = k === f.k && !f.lines ? col.hot : col.muted; h.globalAlpha = k === f.k && !f.lines ? 1 : 0.35; h.lineWidth = k === f.k && !f.lines ? 2 : 1;
      h.beginPath();
      for (let t = 0; t <= 180; t += 3) { const th = t * Math.PI / 180, px = m2 + t / 180 * w2, py = RY(x * Math.cos(th) + y * Math.sin(th)); t ? h.lineTo(px, py) : h.moveTo(px, py); }
      h.stroke(); h.globalAlpha = 1;
    });
    (f.lines || []).forEach((L, i) => { h.strokeStyle = LC[i]; h.lineWidth = 3; h.beginPath(); h.arc(m2 + (L.ti + 0.5) * cw, 10 + (NR - 1 - L.ri + 0.5) * ch, 9, 0, 7); h.stroke(); });
    h.strokeStyle = col.border; h.lineWidth = 1; h.strokeRect(m2, 10, w2, h2);
    h.fillStyle = col.muted; h.font = '12px sans-serif';
    h.fillText('θ: 0° → 180°', m2, ph - 14); h.fillText('参数空间（亮 = 票多）', m2, ph - 1); h.fillText('ρ', 8, 10 + h2 / 2);
    const zero = RY(0); h.strokeStyle = col.border; h.setLineDash([3, 3]); h.beginPath(); h.moveTo(m2, zero); h.lineTo(m2 + w2, zero); h.stroke(); h.setLineDash([]); h.fillText('0', 14, zero + 4);
    c1.addEventListener('click', e => {
      const b = c1.getBoundingClientRect(), x = (e.clientX - b.left - m) / sz * 100, y = (14 + sz - (e.clientY - b.top)) / sz * 100;
      if (x < 0 || x > 100 || y < 0 || y > 100) return;
      P.push([x, y]); st.toEnd = true; st.rebuild();
    });
    c1.style.cursor = 'crosshair';
  }

  /* ================= 平面绘图工具（最小二乘/RANSAC/ICP 共用） ================= */
  function plot(stage, box, opts) {
    const W = Math.min(stageW(stage), 640), H = Math.round(W * (opts.ratio || 0.62));
    const svg = mkSvg(stage, W, H);
    svg.setAttribute('style', `max-width:${W}px;margin:0 auto`);
    const m = 30, [x0, x1, y0, y1] = box, sx = (W - m - 10) / (x1 - x0), sy = (H - m - 10) / (y1 - y0), s = opts.equal ? Math.min(sx, sy) : null;
    const X = x => m + (x - x0) * (s || sx), Y = y => H - m - (y - y0) * (s || sy);
    if (opts.grid !== false) {
      for (let v = Math.ceil(x0); v <= x1; v++) svgEl('line', { x1: X(v), y1: Y(y0), x2: X(v), y2: Y(y1), class: 'pl-grid' }, svg);
      for (let v = Math.ceil(y0); v <= y1; v++) svgEl('line', { x1: X(x0), y1: Y(v), x2: X(x1), y2: Y(v), class: 'pl-grid' }, svg);
      svgEl('line', { x1: X(x0), y1: Y(y0), x2: X(x1), y2: Y(y0), class: 'pl-axis' }, svg);
      svgEl('line', { x1: X(x0), y1: Y(y0), x2: X(x0), y2: Y(y1), class: 'pl-axis' }, svg);
      for (let v = Math.ceil(x0); v <= x1; v += 2) svgEl('text', { x: X(v), y: Y(y0) + 15, class: 'pl-tick' }, svg, v);
      for (let v = Math.ceil(y0); v <= y1; v += 2) svgEl('text', { x: X(x0) - 10, y: Y(v) + 4, class: 'pl-tick' }, svg, v);
    }
    const line = (k, b, cls, xa = x0, xb = x1) => svgEl('line', { x1: X(xa), y1: Y(k * xa + b), x2: X(xb), y2: Y(k * xb + b), class: cls }, svg);
    const dot = (x, y, cls, r = 5) => svgEl('circle', { cx: X(x), cy: Y(y), r, class: cls }, svg);
    if (opts.onClick) {
      svg.style.cursor = 'crosshair';
      svg.addEventListener('click', e => {
        const b = svg.getBoundingClientRect(), k = W / b.width, px = (e.clientX - b.left) * k, py = (e.clientY - b.top) * k;
        const x = x0 + (px - m) / (s || sx), y = y0 + (H - m - py) / (s || sy);
        if (x >= x0 && x <= x1 && y >= y0 && y <= y1) opts.onClick(x, y);
      });
    }
    return { svg, X, Y, line, dot, W, H };
  }
  function fitLSQ(P) {
    const n = P.length, mx = P.reduce((a, p) => a + p[0], 0) / n, my = P.reduce((a, p) => a + p[1], 0) / n;
    let sxy = 0, sxx = 0; P.forEach(([x, y]) => { sxy += (x - mx) * (y - my); sxx += (x - mx) ** 2; });
    const k = sxx ? sxy / sxx : 0; return { k, b: my - k * mx, mx, my, sxy, sxx };
  }

  /* ================= 最小二乘直线拟合 ================= */
  function lsqGen(args, st) {
    if (!st.pts) st.pts = [[1, 2.2], [2, 2.8], [3, 4.3], [4, 4.6], [5, 6.2], [6, 6.5]];
    const P = st.pts.slice(0, 10), n = P.length, F = [];
    if (n < 2) { F.push({ rows: 0, msg: '至少需要 2 个点，点图上加点', line: -1 }); return F; }
    const { k, b, mx, my, sxy, sxx } = fitLSQ(P);
    F.push({ rows: 0, msgHtml: `目标：找一条直线 y = kx + b，让每个点到直线的<b>竖直距离的平方和</b>最小。先把 ${n} 个点画出来。`, line: -1 });
    F.push({ rows: 0, mean: true, msgHtml: `第 1 步：求平均。x̄ = ${fmt(mx, 2)}，ȳ = ${fmt(my, 2)}。最佳直线一定穿过这个"重心" (x̄, ȳ)。`, line: 1 });
    for (let i = 0; i < n; i++) F.push({ rows: i + 1, mean: true, cur: i, msgHtml: `第 2 步：逐点算离均差。点 ${i + 1}：x − x̄ = ${fmt(P[i][0] - mx, 2)}，y − ȳ = ${fmt(P[i][1] - my, 2)}，乘积 = ${fmt((P[i][0] - mx) * (P[i][1] - my), 2)}，平方 = ${fmt((P[i][0] - mx) ** 2, 2)}`, line: 2 });
    F.push({ rows: n, sums: true, mean: true, msgHtml: `第 3 步：斜率 k = Σ(x−x̄)(y−ȳ) ÷ Σ(x−x̄)² = ${fmt(sxy, 2)} ÷ ${fmt(sxx, 2)} = <b>${fmt(k, 3)}</b>`, line: 3 });
    F.push({ rows: n, sums: true, mean: true, fit: true, msgHtml: `第 4 步：截距 b = ȳ − k·x̄ = ${fmt(my, 2)} − ${fmt(k, 3)}×${fmt(mx, 2)} = <b>${fmt(b, 3)}</b>，得到 y = ${fmt(k, 3)}x ${b < 0 ? '−' : '+'} ${fmt(Math.abs(b), 3)}`, line: 4 });
    const sse = P.reduce((a, [x, y]) => a + (y - (k * x + b)) ** 2, 0);
    F.push({ rows: n, sums: true, fit: true, resid: true, msgHtml: `检验：红色竖线是残差（点 − 直线），红色方块面积就是残差平方。总和 SSE = <b>${fmt(sse, 3)}</b>，换任何别的直线这个数都会更大。点图上可以加点。`, line: 5 });
    return F.map(f => Object.assign(f, { P, k, b, mx, my, sxy, sxx }));
  }
  function lsqDraw(stage, f, st) {
    const p = plot(stage, [0, 10, 0, 10], { ratio: 0.62, onClick: (x, y) => { if (st.pts.length < 10) { st.pts.push([+x.toFixed(1), +y.toFixed(1)]); st.toEnd = true; st.rebuild(); } } });
    const { P, k, b, mx, my } = f;
    if (f.mean) { p.line(0, my, 'pl-mean'); svgEl('line', { x1: p.X(mx), y1: p.Y(0), x2: p.X(mx), y2: p.Y(10), class: 'pl-mean' }, p.svg); }
    if (f.cur != null) svgEl('rect', { x: Math.min(p.X(mx), p.X(P[f.cur][0])), y: Math.min(p.Y(my), p.Y(P[f.cur][1])), width: Math.abs(p.X(P[f.cur][0]) - p.X(mx)), height: Math.abs(p.Y(P[f.cur][1]) - p.Y(my)), class: 'pl-dev' }, p.svg);
    if (f.resid) P.forEach(([x, y]) => {
      const yh = k * x + b, d = Math.abs(p.Y(y) - p.Y(yh));
      svgEl('rect', { x: p.X(x), y: Math.min(p.Y(y), p.Y(yh)), width: d, height: d, class: 'pl-sq' }, p.svg);
      svgEl('line', { x1: p.X(x), y1: p.Y(y), x2: p.X(x), y2: p.Y(yh), class: 'pl-res' }, p.svg);
    });
    if (f.fit) p.line(k, b, 'pl-fit');
    P.forEach(([x, y], i) => p.dot(x, y, 'pl-pt' + (i === f.cur ? ' cur' : '')));
    if (f.mean) p.dot(mx, my, 'pl-c', 6);
    // 表格
    let t = '<div class="tbl"><table class="calc"><tr><th>#</th><th>x</th><th>y</th><th>x−x̄</th><th>y−ȳ</th><th>(x−x̄)(y−ȳ)</th><th>(x−x̄)²</th></tr>';
    P.forEach(([x, y], i) => {
      const on = i < f.rows;
      t += `<tr class="${i === f.cur ? 'on' : ''}"><td>${i + 1}</td><td>${x}</td><td>${y}</td>` + (on ? `<td>${fmt(x - mx, 2)}</td><td>${fmt(y - my, 2)}</td><td>${fmt((x - mx) * (y - my), 2)}</td><td>${fmt((x - mx) ** 2, 2)}</td>` : '<td></td><td></td><td></td><td></td>') + '</tr>';
    });
    if (f.sums) t += `<tr class="sum"><td>Σ</td><td colspan="2">x̄=${fmt(mx, 2)} ȳ=${fmt(my, 2)}</td><td></td><td></td><td>${fmt(f.sxy, 2)}</td><td>${fmt(f.sxx, 2)}</td></tr>`;
    stage.insertAdjacentHTML('beforeend', t + '</table></div>');
  }

  /* ================= RANSAC ================= */
  function ransacData(seed) {
    const R = rng(seed), P = [], k = 0.55 + R() * 0.2, b = 1.5 + R();
    for (let i = 0; i < 14; i++) { const x = 0.5 + i * 0.68 + R() * 0.2; P.push([x, k * x + b + (R() - 0.5) * 0.5, 1]); }
    [[6, 9], [7, 9.6], [8.2, 9.3], [8.8, 8.4], [2.2, 8], [9.3, 9.8], [3.2, 0.6]].forEach(([x, y]) => P.push([x + (R() - 0.5) * 0.6, Math.min(9.8, y + (R() - 0.5) * 0.6), 0]));
    return P;
  }
  function ransacGen(args, st) {
    st.seed = st.seed || 7;
    const P = ransacData(st.seed), R = rng(st.seed * 31 + 1), t = 0.5, K = 8, F = [];
    const dist = (k, b, [x, y]) => Math.abs(k * x - y + b) / Math.hypot(k, 1);
    let best = { n: -1 };
    F.push({ P, msgHtml: `${P.length} 个点，其中有一些明显不在线上的"离群点"（坏数据）。RANSAC 的办法：<b>随便挑 2 个点连一条线，数一数有多少点离它很近</b>，重复多次，留下票最多的。`, line: 0 });
    for (let it = 0; it < K; it++) {
      let i = Math.floor(R() * P.length), j = Math.floor(R() * P.length);
      while (j === i) j = Math.floor(R() * P.length);
      if (it === K - 2 && best.n < 10) { const ins = P.map((p, q) => p[2] ? q : -1).filter(q => q >= 0); i = ins[2]; j = ins[ins.length - 3]; }
      const [a, c] = [P[i], P[j]], k = (c[1] - a[1]) / (c[0] - a[0] || 1e-6), b = a[1] - k * a[0];
      F.push({ P, it, pick: [i, j], k, b, best, msgHtml: `第 ${it + 1} 次：随机挑 2 个点（橙色），连成一条候选线`, line: 2 });
      const inl = P.map((p, q) => dist(k, b, p) < t ? q : -1).filter(q => q >= 0);
      const better = inl.length > best.n;
      const nb = better ? { n: inl.length, k, b, inl, it } : best;
      F.push({ P, it, pick: [i, j], k, b, inl, band: true, best: nb, msgHtml: `数一数：离候选线不到 ${t} 的点有 <b>${inl.length}</b> 个（绿色）。${better ? `比之前最好的 ${best.n < 0 ? 0 : best.n} 个多，<b>记为当前最优</b>。` : `不如当前最优的 ${best.n} 个，扔掉。`}`, line: better ? 6 : 4 });
      best = nb;
    }
    const fin = fitLSQ(best.inl.map(q => P[q])), all = fitLSQ(P);
    F.push({ P, k: best.k, b: best.b, inl: best.inl, best, final: fin, all, msgHtml: `${K} 次后，最优模型有 ${best.n} 个内点。最后<b>只用这些内点</b>做一次最小二乘（绿实线）得到精确结果 y = ${fmt(fin.k, 3)}x + ${fmt(fin.b, 3)}。红虚线是直接用全部点做最小二乘——被离群点拉歪了。`, line: 7 });
    return F;
  }
  function ransacDraw(stage, f) {
    const p = plot(stage, [0, 10, 0, 10], { ratio: 0.62 });
    const inl = new Set(f.inl || []);
    if (f.band && f.k != null) {
      const h = 0.5 * Math.hypot(f.k, 1), xs = [0, 10];
      const pts = [[xs[0], f.k * xs[0] + f.b + h], [xs[1], f.k * xs[1] + f.b + h], [xs[1], f.k * xs[1] + f.b - h], [xs[0], f.k * xs[0] + f.b - h]];
      svgEl('polygon', { points: pts.map(([x, y]) => `${p.X(x)},${p.Y(y)}`).join(' '), class: 'pl-band' }, p.svg);
    }
    if (f.all) p.line(f.all.k, f.all.b, 'pl-bad');
    if (f.best && f.best.n > 0 && !f.final && f.best.it !== f.it) p.line(f.best.k, f.best.b, 'pl-best');
    if (f.final) p.line(f.final.k, f.final.b, 'pl-fit');
    else if (f.k != null) p.line(f.k, f.b, 'pl-cand');
    f.P.forEach(([x, y], i) => p.dot(x, y, 'pl-pt' + (inl.has(i) ? ' in' : f.inl || f.final ? ' out' : '')));
    (f.pick || []).forEach(i => p.dot(f.P[i][0], f.P[i][1], 'pl-pick', 7));
  }

  /* ================= ICP（二维） ================= */
  // 一条折线（像货架/墙角的轮廓）：目标 = 地图上密集采样，源 = 传感器稀疏扫到的点（采样位置和目标不同）
  const ICP_PL = [[1, 4.4], [0, 4], [0, 0], [6, 0], [6.7, 0.7], [7.3, 1.5]];
  function icpSample(step, off) {
    const out = []; let carry = off;
    for (let i = 0; i < ICP_PL.length - 1; i++) {
      const a = ICP_PL[i], b = ICP_PL[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      let d = carry;
      while (d <= L + 1e-9) { out.push([a[0] + (b[0] - a[0]) * d / L, a[1] + (b[1] - a[1]) * d / L]); d += step; }
      carry = d - L;
    }
    return out;
  }
  function icpRun(maxIt) {
    const T = icpSample(0.2, 0), th0 = 32 * Math.PI / 180, t0 = [2.4, 1.6], R = rng(3);
    let S = icpSample(0.9, 0.3).map(([x, y]) => [Math.cos(th0) * x - Math.sin(th0) * y + t0[0] + (R() - 0.5) * 0.15, Math.sin(th0) * x + Math.cos(th0) * y + t0[1] + (R() - 0.5) * 0.15]);
    const its = [];
    for (let it = 0; it < maxIt; it++) {
      const match = S.map(p => { let bi = 0, bd = Infinity; T.forEach((q, j) => { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < bd) { bd = d; bi = j; } }); return [bi, bd]; });
      const err = match.reduce((a, m) => a + m[1], 0) / S.length;
      const Q = match.map(m => T[m[0]]), n = S.length;
      const pc = [S.reduce((a, p) => a + p[0], 0) / n, S.reduce((a, p) => a + p[1], 0) / n], qc = [Q.reduce((a, p) => a + p[0], 0) / n, Q.reduce((a, p) => a + p[1], 0) / n];
      let sc = 0, ss = 0;
      S.forEach((p, i) => { const px = p[0] - pc[0], py = p[1] - pc[1], qx = Q[i][0] - qc[0], qy = Q[i][1] - qc[1]; sc += px * qx + py * qy; ss += px * qy - py * qx; });
      const th = Math.atan2(ss, sc), c = Math.cos(th), s = Math.sin(th);
      const t = [qc[0] - (c * pc[0] - s * pc[1]), qc[1] - (s * pc[0] + c * pc[1])];
      const S2 = S.map(([x, y]) => [c * x - s * y + t[0], s * x + c * y + t[1]]);
      its.push({ S, match, err, pc, qc, th, t, S2 });
      S = S2;
      if (Math.abs(th) < 1e-4 && Math.hypot(t[0], t[1]) < 1e-4) break;
    }
    const fe = S.map(p => Math.min(...T.map(q => Math.hypot(p[0] - q[0], p[1] - q[1])))).reduce((a, b) => a + b, 0) / S.length;
    return { T, its, S, fe };
  }
  function icpGen() {
    const { T, its, S, fe } = icpRun(30), F = [];
    F.push({ T, S: its[0].S, msgHtml: '蓝点是"目标"（地图上密密的轮廓），橙点是"源"（传感器刚扫到的同一个轮廓，点更稀，位置和角度都不对）。ICP 要算出把橙点挪到蓝点上的<b>旋转 + 平移</b>。', line: 0 });
    its.forEach((s, i) => {
      if (i < 4 || i === its.length - 1) {
        F.push({ T, S: s.S, match: s.match, msgHtml: `第 ${i + 1} 轮 ① 找对应：每个橙点去找<b>离它最近</b>的蓝点，假设它们是同一个点（灰线）。平均距离 = ${fmt(s.err, 3)}`, line: 2 });
        F.push({ T, S: s.S, match: s.match, pc: s.pc, qc: s.qc, msgHtml: `① 求两组对应点的中心（×）：源中心 (${fmt(s.pc[0], 2)}, ${fmt(s.pc[1], 2)})，目标中心 (${fmt(s.qc[0], 2)}, ${fmt(s.qc[1], 2)})`, line: 3 });
        F.push({ T, S: s.S2, ghost: s.S, msgHtml: `② 求最佳变换并挪过去：旋转 ${fmt(s.th * 180 / Math.PI, 2)}°，平移 (${fmt(s.t[0], 2)}, ${fmt(s.t[1], 2)})。对应关系可能还不全对，所以要再来一轮。`, line: 5 });
      } else F.push({ T, S: s.S2, ghost: s.S, msgHtml: `第 ${i + 1} 轮：找对应 → 求变换 → 移动。旋转 ${fmt(s.th * 180 / Math.PI, 3)}°，平均距离 ${fmt(s.err, 4)}`, line: 5 });
    });
    F.push({ T, S, msgHtml: `收敛了：共 ${its.length} 轮，变换越来越小直到几乎为 0，平均距离 = ${fmt(fe, 4)}（只剩一点噪声）。橙点和蓝点重合，配准完成。`, line: 6 });
    return F;
  }
  let icpBox = null;
  function icpDraw(stage, f) {
    if (!icpBox) { const r = icpRun(30), all = r.T.concat(...r.its.map(s => s.S)); icpBox = [Math.floor(Math.min(...all.map(p => p[0]))) - 1, Math.ceil(Math.max(...all.map(p => p[0]))) + 1, Math.floor(Math.min(...all.map(p => p[1]))) - 1, Math.ceil(Math.max(...all.map(p => p[1]))) + 1]; }
    const p = plot(stage, icpBox, { ratio: 0.7, equal: true });
    if (f.ghost) f.ghost.forEach(([x, y], i) => { svgEl('line', { x1: p.X(x), y1: p.Y(y), x2: p.X(f.S[i][0]), y2: p.Y(f.S[i][1]), class: 'pl-move' }, p.svg); p.dot(x, y, 'pl-ghost', 4); });
    if (f.match) f.match.forEach(([j], i) => svgEl('line', { x1: p.X(f.S[i][0]), y1: p.Y(f.S[i][1]), x2: p.X(f.T[j][0]), y2: p.Y(f.T[j][1]), class: 'pl-match' }, p.svg));
    f.T.forEach(([x, y]) => p.dot(x, y, 'pl-tgt', 3.5));
    f.S.forEach(([x, y]) => p.dot(x, y, 'pl-src'));
    const cross = (c, cls) => { const x = p.X(c[0]), y = p.Y(c[1]); svgEl('path', { d: `M${x - 8} ${y - 8}L${x + 8} ${y + 8}M${x - 8} ${y + 8}L${x + 8} ${y - 8}`, class: cls }, p.svg); };
    if (f.pc) { cross(f.pc, 'pl-cx src'); cross(f.qc, 'pl-cx tgt'); }
  }

  Viz.icpRun = icpRun;

  /* ================= 登记 ================= */
  Object.assign(ALGOS, {
    dijkstra: {
      title: 'Dijkstra 最短路径', cat: '图搜索', kind: 'custom', tag: 'O((V+E) log V)', desc: '带权图里，每次确定一个离起点最近的点，再用它去"松弛"邻居。',
      gen: djGen, draw: djDraw, speed: 1100, ds: djDs, buttons: [['regen', '随机权重'], ['reset', '默认']],
      actions: { regen(a, st) { const R = rng(Date.now() & 0xffff); st.edges = DJ_E.map(([x, y]) => [x, y, 1 + Math.floor(R() * 9)]); }, reset(a, st) { st.edges = null; } },
      legend: [['--c-swap', '当前确定的点'], ['--c-front', '队列里待处理'], ['--c-done', '已确定'], ['--c-cmp', '正在松弛的边'], ['--accent', '最短路树']],
      code: ['dist = {全部点: ∞}', 'dist[start] = 0; pq = [(0, start)]', 'while pq:', '    d, u = heappop(pq)          # 取出最近的点', '    if d > dist[u]: continue    # 过期记录', '    for v, w in graph[u]:', '        if dist[u] + w < dist[v]:   # 松弛', '            dist[v] = dist[u] + w; prev[v] = u', '            heappush(pq, (dist[v], v))']
    },
    astar: {
      title: 'A* 寻路', cat: '图搜索', kind: 'custom', tag: 'f = g + h', desc: '在 BFS/Dijkstra 的基础上加一个"离终点还有多远"的估计，搜得更快。',
      gen: asGen, draw: asDraw, speed: 380, hint: '点格子加/删墙；格子里的数字是 f = g + h', buttons: [['clear', '清空墙'], ['reset', '默认迷宫']],
      actions: { clear(a, st) { st.walls = new Set(); }, reset(a, st) { st.walls = null; } },
      legend: [['--c-front', 'open 待展开'], ['--c-visit', 'closed 已展开'], ['--c-swap', '当前'], ['--c-path', '路径'], ['--c-wall', '墙']],
      code: ['open = {start}; g[start] = 0', 'while open:', '    cur = open 里 f = g + h 最小的', '    if cur == goal: break', '    open.remove(cur); closed.add(cur)', '    for nxt in 上下左右(cur):', '        if 墙 or nxt in closed: continue', '        if g[cur] + 1 < g.get(nxt, ∞):', '            g[nxt] = g[cur] + 1; parent[nxt] = cur', '            open.add(nxt)    # f = g + h(nxt)']
    },
    conv: {
      title: '二维卷积', cat: '图像处理', kind: 'custom', tag: '3×3 核滑动相乘求和', desc: '把一个小权重表在图上滑动，对应相乘再相加，模糊、锐化、边缘检测都是它。',
      gen: convGen, draw: convDraw, speed: 650, defaults: { kernel: 'blur' }, inputs: [['kernel', '卷积核', 190]],
      buttons: [['k-blur', '均值'], ['k-gauss', '高斯'], ['k-sharpen', '锐化'], ['k-edge', '边缘'], ['k-sobelx', 'Sobel X']],
      actions: Object.fromEntries(Object.keys(KER).map(k => ['k-' + k, (a, st, root) => { a.kernel = k; root.querySelector('[data-k=kernel]').value = k; }])),
      legend: [['--c-cmp', '当前窗口'], ['--c-swap', '当前相乘的格'], ['--accent', '正在写入的输出']],
      code: ['out = zeros(H - 2, W - 2)', 'for i in range(H - 2):', '    for j in range(W - 2):', '        s = sum(img[i+m][j+n] * k[m][n] for m in 0..2 for n in 0..2)', '        out[i][j] = s / 归一化系数', '# 输出比输入小一圈（不补边时）']
    },
    sobel: {
      title: 'Sobel 边缘检测', cat: '图像处理', kind: 'custom', tag: '两个 3×3 核求梯度', desc: '分别算左右、上下的亮度变化，合成梯度大小和方向，边缘就是梯度大的地方。',
      gen: sobelGen, draw: sobelDraw, speed: 650,
      legend: [['--c-cmp', '当前窗口'], ['--accent', '当前输出'], ['--c-swap', '正值'], ['--c-visit', '负值']],
      code: ['Kx = [[-1,0,1],[-2,0,2],[-1,0,1]]', 'Ky = [[-1,-2,-1],[0,0,0],[1,2,1]]', 'Gx = conv(img, Kx)   # 左右变化', 'Gy = conv(img, Ky)   # 上下变化', 'G = sqrt(Gx**2 + Gy**2); theta = atan2(Gy, Gx)', 'edges = G > 阈值']
    },
    hough: {
      title: '霍夫直线变换', cat: '图像处理', kind: 'custom', tag: '投票找直线', desc: '每个点给所有可能穿过它的直线投票，票数最多的参数就是图里的直线。',
      gen: houghGen, draw: houghDraw, speed: 900, hint: '点左图加点', buttons: [['regen', '随机点'], ['clear', '清空'], ['reset', '默认']],
      actions: { regen(a, st) { st.seed = (st.seed || 1) + 1; st.pts = houghRandom(st.seed * 97); }, clear(a, st) { st.pts = []; }, reset(a, st) { st.pts = null; } },
      legend: [['--c-swap', '当前点和它的曲线'], ['--accent', '已投票的点'], ['--c-done', '检测出的直线1'], ['--c-pivot', '直线2']],
      code: ['acc = zeros(θ格数, ρ格数)       # 投票箱', 'for (x, y) in 边缘点:', '    for θ in 0°..180°:', '        ρ = x·cos θ + y·sin θ;  acc[θ][ρ] += 1', '# 票多 = 很多点的曲线在这里相交', '取 acc 里的峰值 (θ, ρ) → 直线 x·cos θ + y·sin θ = ρ']
    },
    lsq: {
      title: '最小二乘直线拟合', cat: '拟合与配准', kind: 'custom', tag: '闭式解', desc: '找一条直线让所有点到它的竖直距离平方和最小，有现成公式一步算出。',
      gen: lsqGen, draw: lsqDraw, speed: 1000, hint: '点图上加点（最多 10 个）', buttons: [['regen', '随机点'], ['reset', '默认']],
      actions: { regen(a, st) { const R = rng(Date.now() & 0xffff), k = 0.3 + R() * 0.9, b = 0.5 + R() * 2; st.pts = range(6 + Math.floor(R() * 3)).map(i => { const x = +(0.8 + i * 1.2 + R() * 0.4).toFixed(1); return [x, +Math.min(9.6, k * x + b + (R() - 0.5) * 1.4).toFixed(1)]; }); }, reset(a, st) { st.pts = null; } },
      legend: [['--accent', '数据点'], ['--c-pivot', '重心 (x̄, ȳ)'], ['--c-done', '拟合直线'], ['--c-swap', '残差']],
      code: ['n = len(xs)', 'mx, my = mean(xs), mean(ys)', 'sxy = Σ (x - mx) * (y - my); sxx = Σ (x - mx) ** 2', 'k = sxy / sxx', 'b = my - k * mx', 'SSE = Σ (y - (k*x + b)) ** 2   # 最小']
    },
    ransac: {
      title: 'RANSAC 鲁棒拟合', cat: '拟合与配准', kind: 'custom', tag: '随机采样 + 投票', desc: '数据里有大量坏点时，反复随机抽最少的点建模型，选支持者最多的那个。',
      gen: ransacGen, draw: ransacDraw, speed: 1100, buttons: [['regen', '换一组数据']],
      actions: { regen(a, st) { st.seed = (st.seed || 7) + 13; } },
      legend: [['--c-cmp', '随机挑的点'], ['--c-done', '内点'], ['--c-dim', '离群点'], ['--c-swap', '全部点最小二乘']],
      code: ['best = None', 'for it in range(K):', '    p, q = random.sample(points, 2)', '    model = 过 p, q 的直线', '    inliers = [x for x in points if dist(x, model) < t]', '    if len(inliers) > len(best_inliers):', '        best, best_inliers = model, inliers', 'final = 最小二乘(best_inliers)']
    },
    icp: {
      title: 'ICP 点云配准', cat: '拟合与配准', kind: 'custom', tag: '迭代最近点', desc: '反复"找最近点当对应 → 求最佳旋转平移 → 挪过去"，把两片点云对齐。',
      gen: icpGen, draw: icpDraw, speed: 1100,
      legend: [['--accent', '目标点云'], ['--c-cmp', '源点云'], ['--c-dim', '最近点对应']],
      code: ['src = 源点云; T = 单位变换', 'for it in range(max_iter):', '    pairs = [(p, 最近的目标点(p)) for p in src]', '    pc, qc = 两组对应点各自的中心', '    R, t = 最佳刚体变换(pairs)   # SVD 或 atan2', '    src = R @ src + t', '    if 变化很小: break']
    }
  });
})();
