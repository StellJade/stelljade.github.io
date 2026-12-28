/* 算法动态演示：每个算法先生成"帧"序列，播放器逐帧绘制，可前进/后退/拖动/调速，旁边高亮对应代码行 */
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const range = n => Array.from({ length: n }, (_, i) => i);

  function parseNums(s) {
    return String(s).split(/[\s,，、]+/).filter(Boolean).map(Number).filter(v => Number.isFinite(v)).slice(0, 20);
  }
  function randNums(n) { return range(n).map(() => 1 + Math.floor(Math.random() * 40)); }

  /* ---------- 帧生成：数组类 ---------- */
  function recorder(a) {
    const F = [], done = new Set();
    const snap = o => F.push(Object.assign({ a: a.slice(), done: [...done] }, o));
    return { F, done, snap };
  }
  function ptr(pairs) { // [[idx,'i'],[idx,'j']] → {idx:'i,j'}
    const o = {};
    pairs.forEach(([k, v]) => { if (k == null || k < 0) return; o[k] = o[k] ? o[k] + ',' + v : v; });
    return o;
  }

  function bubble(input) {
    const a = input.slice(), n = a.length, { F, done, snap } = recorder(a);
    snap({ msg: '初始数组。每一轮把相邻两个比较，大的往后换，最大的会"冒"到最后。', line: -1 });
    for (let i = 0; i < n - 1; i++) {
      let swapped = false;
      for (let j = 0; j < n - 1 - i; j++) {
        snap({ c: { [j]: 'cmp', [j + 1]: 'cmp' }, p: ptr([[j, 'j'], [j + 1, 'j+1']]), msg: `第 ${i + 1} 轮：比较 a[${j}]=${a[j]} 和 a[${j + 1}]=${a[j + 1]}`, line: 3 });
        if (a[j] > a[j + 1]) {
          [a[j], a[j + 1]] = [a[j + 1], a[j]]; swapped = true;
          snap({ c: { [j]: 'swap', [j + 1]: 'swap' }, p: ptr([[j, 'j'], [j + 1, 'j+1']]), msg: `${a[j + 1]} > ${a[j]}，交换`, line: 4 });
        }
      }
      done.add(n - 1 - i);
      snap({ msg: `第 ${i + 1} 轮结束：${a[n - 1 - i]} 已经在最终位置 ${n - 1 - i}`, line: 2 });
      if (!swapped) { range(n).forEach(k => done.add(k)); snap({ msg: '这一轮一次都没交换，说明已经有序，提前结束', line: 7 }); return F; }
    }
    range(n).forEach(k => done.add(k));
    snap({ msg: '排序完成', line: -1 });
    return F;
  }

  function quick(input) {
    const a = input.slice(), n = a.length, { F, done, snap } = recorder(a);
    snap({ msg: '初始数组。快速排序：选一个基准，把小的放左边、大的放右边，再分别递归。', line: -1 });
    (function qs(lo, hi) {
      if (lo > hi) return;
      if (lo === hi) { done.add(lo); snap({ r: [lo, hi], msg: `区间 [${lo}] 只有一个元素，直接就位`, line: 1 }); return; }
      const pv = a[hi];
      snap({ r: [lo, hi], c: { [hi]: 'pivot' }, msg: `处理区间 [${lo}, ${hi}]，取最后一个 ${pv} 作基准`, line: 2 });
      let i = lo;
      for (let j = lo; j < hi; j++) {
        const less = a[j] < pv;
        snap({ r: [lo, hi], c: { [hi]: 'pivot', [j]: 'cmp' }, p: ptr([[i, 'i'], [j, 'j']]), msg: `a[${j}]=${a[j]} ${less ? '<' : '≥'} 基准 ${pv}${less ? '，要放到左边' : '，留在右边'}`, line: 5 });
        if (less) {
          if (i !== j) {
            [a[i], a[j]] = [a[j], a[i]];
            snap({ r: [lo, hi], c: { [hi]: 'pivot', [i]: 'swap', [j]: 'swap' }, p: ptr([[i, 'i'], [j, 'j']]), msg: `交换 a[${i}] 和 a[${j}]，小的换到左边`, line: 6 });
          }
          i++;
        }
      }
      [a[i], a[hi]] = [a[hi], a[i]];
      done.add(i);
      snap({ r: [lo, hi], c: { [i]: 'done' }, p: ptr([[i, 'i']]), msg: `基准 ${pv} 放到位置 ${i}：左边都比它小，右边都不比它小`, line: 8 });
      qs(lo, i - 1); qs(i + 1, hi);
    })(0, n - 1);
    range(n).forEach(k => done.add(k));
    snap({ msg: '排序完成', line: -1 });
    return F;
  }

  function merge(input) {
    const a = input.slice(), n = a.length, { F, done, snap } = recorder(a);
    snap({ msg: '初始数组。归并排序：一直对半拆到单个元素，再两两合并成有序段。', line: -1 });
    (function ms(lo, hi) {
      if (lo >= hi) return;
      const mid = (lo + hi) >> 1;
      snap({ r: [lo, hi], p: ptr([[lo, 'lo'], [mid, 'mid'], [hi, 'hi']]), msg: `拆分 [${lo}, ${hi}] → 左 [${lo}, ${mid}]，右 [${mid + 1}, ${hi}]`, line: 2 });
      ms(lo, mid); ms(mid + 1, hi);
      const L = a.slice(lo, mid + 1), R = a.slice(mid + 1, hi + 1);
      let i = 0, j = 0, k = lo;
      snap({ r: [lo, hi], msg: `合并两个有序段：左 [${L}]，右 [${R}]`, line: 5 });
      while (i < L.length || j < R.length) {
        const fromL = j >= R.length || (i < L.length && L[i] <= R[j]);
        const v = fromL ? L[i++] : R[j++];
        a[k] = v;
        snap({ r: [lo, hi], c: { [k]: 'swap' }, p: ptr([[k, 'k']]), msg: `取${fromL ? '左' : '右'}段较小的 ${v} 放到位置 ${k}　剩余：左 [${L.slice(i)}] 右 [${R.slice(j)}]`, line: 6 });
        k++;
      }
      if (lo === 0 && hi === n - 1) range(n).forEach(x => done.add(x));
      snap({ r: [lo, hi], c: Object.fromEntries(range(hi - lo + 1).map(x => [lo + x, 'cmp'])), msg: `[${lo}, ${hi}] 合并完成，这一段已有序`, line: 7 });
    })(0, n - 1);
    range(n).forEach(k => done.add(k));
    snap({ msg: '排序完成', line: -1 });
    return F;
  }

  function binary(input, args) {
    const a = input.slice().sort((x, y) => x - y), n = a.length;
    const t = Number(args.target);
    const { F, done, snap } = recorder(a);
    snap({ msg: `二分查找要求数组有序（已自动排序）。目标 target = ${t}`, line: -1 });
    let lo = 0, hi = n - 1;
    snap({ r: [lo, hi], dimOut: true, p: ptr([[lo, 'lo'], [hi, 'hi']]), msg: `搜索区间 [${lo}, ${hi}]`, line: 0 });
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      snap({ r: [lo, hi], dimOut: true, c: { [mid]: 'cmp' }, p: ptr([[lo, 'lo'], [mid, 'mid'], [hi, 'hi']]), msg: `mid = (${lo} + ${hi}) // 2 = ${mid}，a[mid] = ${a[mid]}`, line: 2 });
      if (a[mid] === t) {
        done.add(mid);
        snap({ r: [lo, hi], dimOut: true, c: { [mid]: 'done' }, p: ptr([[mid, 'mid']]), msg: `a[${mid}] = ${t}，找到了！只比较了 ${F.filter(f => f.line === 2).length} 次`, line: 3 });
        return F;
      } else if (a[mid] < t) {
        snap({ r: [lo, hi], dimOut: true, c: { [mid]: 'swap' }, p: ptr([[lo, 'lo'], [mid, 'mid'], [hi, 'hi']]), msg: `${a[mid]} < ${t}，目标在右半边，lo = mid + 1 = ${mid + 1}`, line: 4 });
        lo = mid + 1;
      } else {
        snap({ r: [lo, hi], dimOut: true, c: { [mid]: 'swap' }, p: ptr([[lo, 'lo'], [mid, 'mid'], [hi, 'hi']]), msg: `${a[mid]} > ${t}，目标在左半边，hi = mid - 1 = ${mid - 1}`, line: 5 });
        hi = mid - 1;
      }
    }
    snap({ r: [Math.min(lo, n - 1), Math.max(hi, 0)], dimOut: true, c: {}, all: 'dim', msg: `lo(${lo}) > hi(${hi})，区间为空，没找到，返回 -1。lo = ${lo} 正好是 ${t} 应该插入的位置`, line: 6 });
    return F;
  }

  /* ---------- 帧生成：网格 BFS / DFS ---------- */
  const DIRS = [[-1, 0], [0, 1], [1, 0], [0, -1]];
  const DEF_WALLS = '1,3 2,3 3,3 4,3 4,4 4,5 4,6 1,6 1,7 1,8 2,8 5,8 6,8 6,1 6,2 6,3 3,10 4,10';
  function gridSearch(mode) {
    return function (g) {
      const { R, C, walls, s, t } = g, F = [];
      const id = (r, c) => r * C + c, rc = k => `(${Math.floor(k / C)},${k % C})`;
      const visited = new Set(), parent = new Map();
      const snap = o => F.push(Object.assign({ visited: [...visited], path: [] }, o));
      const nb = k => {
        const r = Math.floor(k / C), c = k % C, out = [];
        DIRS.forEach(([dr, dc]) => { const nr = r + dr, nc = c + dc; if (nr >= 0 && nr < R && nc >= 0 && nc < C && !walls.has(id(nr, nc))) out.push(id(nr, nc)); });
        return out;
      };
      const pathTo = k => { const p = []; while (k != null) { p.push(k); k = parent.get(k); } return p.reverse(); };
      let found = false;
      if (mode === 'bfs') {
        const q = [s]; visited.add(s);
        snap({ front: q.slice(), msg: '起点 S 入队并标记已访问。BFS 用队列：先进先出，一圈一圈往外扩。', line: 0 });
        while (q.length) {
          const cur = q.shift();
          snap({ cur, front: q.slice(), msg: `出队 ${rc(cur)}`, line: 2 });
          if (cur === t) { found = true; break; }
          const add = [];
          nb(cur).forEach(nx => { if (!visited.has(nx)) { visited.add(nx); parent.set(nx, cur); q.push(nx); add.push(nx); } });
          snap({ cur, front: q.slice(), msg: add.length ? `把 ${rc(cur)} 的邻居 ${add.map(rc).join(' ')} 入队` : `${rc(cur)} 没有新的邻居`, line: add.length ? 7 : 4 });
        }
      } else {
        const st = [[s, null]];
        snap({ front: [s], msg: '起点 S 入栈。DFS 用栈：后进先出，一条路走到底，走不通再回头。', line: 0 });
        while (st.length) {
          const [cur, from] = st.pop();
          if (visited.has(cur)) { snap({ cur, front: st.map(x => x[0]), msg: `弹出 ${rc(cur)}，但已访问过，跳过`, line: 3 }); continue; }
          visited.add(cur); if (from != null) parent.set(cur, from);
          snap({ cur, front: st.map(x => x[0]), msg: `弹出 ${rc(cur)}，标记已访问`, line: 4 });
          if (cur === t) { found = true; break; }
          const add = [];
          nb(cur).reverse().forEach(nx => { if (!visited.has(nx)) { st.push([nx, cur]); add.push(nx); } });
          snap({ cur, front: st.map(x => x[0]), msg: add.length ? `邻居 ${add.map(rc).join(' ')} 入栈（最后入栈的先走）` : `${rc(cur)} 是死路，回溯`, line: 7 });
        }
      }
      if (found) {
        const p = pathTo(t);
        snap({ path: p, front: [], msg: `到达终点 T！共访问 ${visited.size} 格，找到的路径长 ${p.length - 1} 步${mode === 'bfs' ? '（BFS 保证是最短路径）' : '（DFS 不保证最短）'}`, line: -1 });
      } else snap({ front: [], msg: '队列/栈空了也没到终点：起点和终点不连通', line: -1 });
      return F;
    };
  }

  /* ---------- 帧生成：最长公共子序列 DP ---------- */
  function lcs(_, args) {
    const A = (args.a || 'ABCBDAB').slice(0, 10), B = (args.b || 'BDCABA').slice(0, 10);
    const m = A.length, n = B.length;
    const dp = range(m + 1).map(() => Array(n + 1).fill(0));
    const F = [];
    let k = 0; // 已填格数（按行优先）
    F.push({ A, B, dp, k: 0, msg: `求 "${A}" 和 "${B}" 的最长公共子序列。dp[i][j] = A 前 i 个字符和 B 前 j 个字符的 LCS 长度，第 0 行/列都是 0。`, line: 0 });
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
      k++;
      if (A[i - 1] === B[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
        F.push({ A, B, dp, k, cur: [i, j], src: [[i - 1, j - 1]], hit: true, msg: `A[${i - 1}]=B[${j - 1}]='${A[i - 1]}' 相同：dp[${i}][${j}] = 左上 ${dp[i - 1][j - 1]} + 1 = ${dp[i][j]}`, line: 4 });
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
        F.push({ A, B, dp, k, cur: [i, j], src: [[i - 1, j], [i, j - 1]], msg: `'${A[i - 1]}' ≠ '${B[j - 1]}'：dp[${i}][${j}] = max(上 ${dp[i - 1][j]}, 左 ${dp[i][j - 1]}) = ${dp[i][j]}`, line: 6 });
      }
    }
    // 回溯
    let i = m, j = n; const path = []; let s = '';
    while (i > 0 && j > 0) {
      if (A[i - 1] === B[j - 1]) { path.push([i, j]); s = A[i - 1] + s; i--; j--; }
      else if (dp[i - 1][j] >= dp[i][j - 1]) i--; else j--;
      F.push({ A, B, dp, k, path: path.slice(), msg: `从右下角往回找：相同字符走左上并记下，否则往较大的方向走。当前得到 "${s}"`, line: 7 });
    }
    F.push({ A, B, dp, k, path: path.slice(), msg: `完成：LCS 长度 = ${dp[m][n]}，其中一个是 "${s}"`, line: 7 });
    return F;
  }

  /* ---------- 算法登记表 ---------- */
  const CODE = {
    bubble: ['for i in range(n - 1):', '    swapped = False', '    for j in range(n - 1 - i):', '        if a[j] > a[j + 1]:', '            a[j], a[j + 1] = a[j + 1], a[j]', '            swapped = True', '    if not swapped:', '        break'],
    quick: ['def quick_sort(a, lo, hi):', '    if lo >= hi: return', '    pivot = a[hi]', '    i = lo', '    for j in range(lo, hi):', '        if a[j] < pivot:', '            a[i], a[j] = a[j], a[i]', '            i += 1', '    a[i], a[hi] = a[hi], a[i]', '    quick_sort(a, lo, i - 1)', '    quick_sort(a, i + 1, hi)'],
    merge: ['def merge_sort(a, lo, hi):', '    if lo >= hi: return', '    mid = (lo + hi) // 2', '    merge_sort(a, lo, mid)', '    merge_sort(a, mid + 1, hi)', '    L, R = a[lo:mid+1], a[mid+1:hi+1]', '    依次取 L、R 开头较小的写回 a[k]', '    # 这一段有序了'],
    binary: ['lo, hi = 0, n - 1', 'while lo <= hi:', '    mid = (lo + hi) // 2', '    if a[mid] == target: return mid', '    elif a[mid] < target: lo = mid + 1', '    else: hi = mid - 1', 'return -1'],
    bfs: ['queue = [start]; visited = {start}', 'while queue:', '    cur = queue.pop(0)        # 队头出', '    if cur == goal: break', '    for nxt in 上下左右(cur):', '        if 能走 and nxt not in visited:', '            visited.add(nxt); parent[nxt] = cur', '            queue.append(nxt)    # 队尾进'],
    dfs: ['stack = [start]', 'while stack:', '    cur = stack.pop()         # 栈顶出', '    if cur in visited: continue', '    visited.add(cur)', '    if cur == goal: break', '    for nxt in 上下左右(cur):', '        if 能走 and nxt not in visited: stack.append(nxt)'],
    lcs: ['dp = [[0] * (n + 1) for _ in range(m + 1)]', 'for i in range(1, m + 1):', '    for j in range(1, n + 1):', '        if A[i-1] == B[j-1]:', '            dp[i][j] = dp[i-1][j-1] + 1', '        else:', '            dp[i][j] = max(dp[i-1][j], dp[i][j-1])', '# 从 dp[m][n] 回溯出具体子序列']
  };
  const LEG_ARR = [['--c-cmp', '比较中'], ['--c-swap', '交换/写入'], ['--c-pivot', '基准'], ['--c-done', '已就位']];
  const ALGOS = {
    bubble: { title: '冒泡排序', cat: '排序', kind: 'array', tag: 'O(n²) · 稳定', desc: '相邻比较、大的往后换，每轮确定一个最大值。', gen: bubble, defaults: { data: '5,1,4,2,8,3,7,6' } },
    quick: { title: '快速排序', cat: '排序', kind: 'array', tag: '平均 O(n log n) · 不稳定', desc: '选基准分区，小的左、大的右，递归处理两边。', gen: quick, defaults: { data: '6,3,9,1,7,2,8,5,4' } },
    merge: { title: '归并排序', cat: '排序', kind: 'array', tag: 'O(n log n) · 稳定', desc: '对半拆到底，再把有序段两两合并。', gen: merge, defaults: { data: '8,3,5,1,9,6,2,7' } },
    binary: { title: '二分查找', cat: '查找', kind: 'array', tag: 'O(log n)', desc: '有序数组里每次砍掉一半区间。', gen: binary, defaults: { data: '2,5,8,12,16,23,38,45,56,72,91', target: '23' } },
    bfs: { title: 'BFS 广度优先搜索', cat: '图搜索', kind: 'grid', tag: 'O(V+E) · 最短步数', desc: '用队列一圈圈往外扩，网格里能找到最短路径。', gen: gridSearch('bfs') },
    dfs: { title: 'DFS 深度优先搜索', cat: '图搜索', kind: 'grid', tag: 'O(V+E)', desc: '用栈一条路走到底，走不通再回溯。', gen: gridSearch('dfs') },
    lcs: { title: '最长公共子序列', cat: '动态规划', kind: 'dp', tag: 'O(mn)', desc: '二维 DP 表逐格填写，再从右下角回溯。', gen: lcs, defaults: { a: 'ABCBDAB', b: 'BDCABA' } }
  };

  /* ---------- 绘制 ---------- */
  function svgEl(tag, attrs, parent, text) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }

  function drawArray(stage, f) {
    const W = Math.max(300, stage.clientWidth - 4), Hh = 230;
    const n = f.a.length, top = 22, base = Hh - 46;
    const maxV = Math.max(1, ...f.a), minV = Math.min(0, ...f.a);
    const slot = W / n, bw = Math.max(8, slot * 0.72);
    stage.innerHTML = '';
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${Hh}`, width: W, height: Hh }, stage);
    const done = new Set(f.done || []);
    if (f.r && !f.dimOut) {
      const x1 = f.r[0] * slot + 4, x2 = (f.r[1] + 1) * slot - 4;
      svgEl('line', { x1, y1: Hh - 6, x2, y2: Hh - 6, class: 'range-line' }, svg);
    }
    f.a.forEach((v, i) => {
      const h = Math.max(4, (v - minV) / (maxV - minV || 1) * (base - top));
      const x = i * slot + (slot - bw) / 2;
      let cls = 'bar';
      if (f.c && f.c[i]) cls += ' ' + f.c[i];
      else if (done.has(i)) cls += ' done';
      else if (f.all === 'dim' || (f.r && f.dimOut && (i < f.r[0] || i > f.r[1]))) cls += ' dim';
      else if (f.r && !f.dimOut && (i < f.r[0] || i > f.r[1])) cls += ' dim';
      svgEl('rect', { x, y: base - h, width: bw, height: h, rx: Math.min(6, bw / 4), class: cls }, svg);
      svgEl('text', { x: x + bw / 2, y: base - h - 6, class: 'bar-v', style: slot < 22 ? 'font-size:10px' : '' }, svg, v);
      svgEl('text', { x: x + bw / 2, y: base + 15, class: 'bar-i' }, svg, i);
      if (f.p && f.p[i]) svgEl('text', { x: x + bw / 2, y: base + 31, class: 'bar-p', style: slot < 26 ? 'font-size:10px' : '' }, svg, f.p[i]);
    });
  }

  function drawGrid(stage, f, g, onCell) {
    const W = Math.max(300, stage.clientWidth - 4);
    const cs = Math.min(40, Math.floor(W / g.C)), Hh = cs * g.R;
    stage.innerHTML = '';
    const svg = svgEl('svg', { viewBox: `0 0 ${cs * g.C} ${Hh}`, width: cs * g.C, height: Hh, style: `max-width:${cs * g.C}px;margin:0 auto` }, stage);
    const vis = new Set(f.visited), fr = new Set(f.front || []), path = new Set(f.path || []);
    for (let r = 0; r < g.R; r++) for (let c = 0; c < g.C; c++) {
      const k = r * g.C + c;
      let cls = 'cell';
      if (g.walls.has(k)) cls += ' wall';
      else if (path.has(k)) cls += ' path';
      else if (k === f.cur) cls += ' cur';
      else if (fr.has(k)) cls += ' front';
      else if (vis.has(k)) cls += ' visit';
      const rect = svgEl('rect', { x: c * cs, y: r * cs, width: cs, height: cs, rx: 4, class: cls }, svg);
      if (k === g.s || k === g.t) {
        if (!path.has(k) && k !== f.cur) rect.setAttribute('class', 'cell cell-se');
        svgEl('text', { x: c * cs + cs / 2, y: r * cs + cs / 2, class: 'cell-t' }, svg, k === g.s ? 'S' : 'T');
      }
      rect.addEventListener('click', () => onCell(k));
    }
  }

  function drawDP(stage, f) {
    const { A, B, dp } = f;
    const path = new Set((f.path || []).map(([i, j]) => i + ',' + j));
    const src = new Set((f.src || []).map(([i, j]) => i + ',' + j));
    const filled = (i, j) => i === 0 || j === 0 || ((i - 1) * B.length + j) <= f.k;
    let h = '<table class="dp"><tr><th></th><th>∅</th>' + [...B].map((ch, j) => `<th class="${f.cur && f.hit && f.cur[1] === j + 1 ? 'hit' : ''}">${esc(ch)}</th>`).join('') + '</tr>';
    for (let i = 0; i <= A.length; i++) {
      h += `<tr><th class="${f.cur && f.hit && f.cur[0] === i ? 'hit' : ''}">${i ? esc(A[i - 1]) : '∅'}</th>`;
      for (let j = 0; j <= B.length; j++) {
        const key = i + ',' + j;
        let cls = '';
        if (path.has(key)) cls = 'path';
        else if (f.cur && f.cur[0] === i && f.cur[1] === j) cls = 'cur';
        else if (src.has(key)) cls = 'src';
        else if (!filled(i, j)) cls = 'empty';
        h += `<td class="${cls}">${dp[i][j]}</td>`;
      }
      h += '</tr>';
    }
    stage.innerHTML = h + '</table>';
  }

  /* ---------- 播放器 ---------- */
  const live = new Set();
  function mount(host, name, args, opts) {
    const def = ALGOS[name];
    opts = opts || {};
    if (!def) { host.innerHTML = `<div class="viz"><div class="viz-msg">没有名为 "${esc(name)}" 的演示。可用：${Object.keys(ALGOS).join('、')}</div></div>`; return; }
    args = Object.assign({}, def.defaults || {}, args || {});
    const root = document.createElement('div');
    root.className = 'viz';
    let inputs = '';
    if (def.inputs) {
      inputs = def.inputs.map(([k, label, w]) => `<label>${label} <input ${w ? `style="width:${w}px"` : 'class="wide"'} data-k="${k}" value="${esc(args[k] ?? '')}"></label>`).join('') +
        (def.buttons || []).map(([a, t]) => `<button class="btn" data-a="${a}">${t}</button>`).join('') +
        (def.inputs.length ? '<button class="btn" data-a="apply">应用</button>' : '');
    } else if (def.kind === 'custom') {
      inputs = (def.buttons || []).map(([a, t]) => `<button class="btn" data-a="${a}">${t}</button>`).join('') + (def.hint ? `<span class="muted">${def.hint}</span>` : '');
    } else if (def.kind === 'array') {
      inputs = `<label>数组 <input class="wide" data-k="data" value="${esc(args.data)}"></label>` +
        (name === 'binary' ? `<label>目标 <input class="narrow" data-k="target" value="${esc(args.target)}"></label>` : '') +
        `<button class="btn" data-a="rand">随机</button><button class="btn" data-a="apply">应用</button>`;
    } else if (def.kind === 'dp') {
      inputs = `<label>A <input class="narrow" style="width:110px" data-k="a" value="${esc(args.a)}" maxlength="10"></label>` +
        `<label>B <input class="narrow" style="width:110px" data-k="b" value="${esc(args.b)}" maxlength="10"></label><button class="btn" data-a="apply">应用</button>`;
    } else {
      inputs = `<span class="muted">点格子可加/删墙，S 起点 T 终点</span><button class="btn" data-a="clear">清空墙</button><button class="btn" data-a="reset-walls">默认迷宫</button>`;
    }
    const legend = def.legend ? def.legend : def.kind === 'array' ? LEG_ARR : def.kind === 'grid'
      ? [['--c-front', name === 'bfs' ? '在队列里' : '在栈里'], ['--c-visit', '已访问'], ['--c-swap', '当前'], ['--c-path', '路径'], ['--c-wall', '墙']]
      : [['--c-cmp', '当前格'], ['--c-done', '回溯路径']];
    root.innerHTML = `
      <div class="viz-head"><b>${def.title}</b><span class="tag">${def.tag}</span><span class="grow"></span><button class="btn" data-a="full">放大</button></div>
      ${inputs ? `<div class="viz-in">${inputs}</div>` : ''}
      <div class="viz-stage"></div>
      <div class="viz-msg"></div>
      ${def.kind === 'grid' || def.ds ? '<div class="viz-ds"></div>' : ''}
      <div class="viz-ctrl">
        <button class="btn" data-a="first" title="回到开头">⏮</button>
        <button class="btn" data-a="prev" title="上一步">◀</button>
        <button class="btn primary" data-a="play" title="播放/暂停">▶ 播放</button>
        <button class="btn" data-a="next" title="下一步">▶|</button>
        <input type="range" min="0" value="0" aria-label="进度">
        <span class="step"></span>
        <select aria-label="速度"><option value="0.5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option></select>
      </div>
      <div class="viz-legend">${legend.map(([v, t]) => `<span><i style="background:var(${v})"></i>${t}</span>`).join('')}</div>
      <div class="viz-code">${(def.code || CODE[name]).map((l, i) => `<div data-l="${i}"><span class="ln">${i + 1}</span>${esc(l)}</div>`).join('')}</div>`;
    host.innerHTML = '';
    host.appendChild(root);

    const $ = s => root.querySelector(s);
    const stage = $('.viz-stage'), msg = $('.viz-msg'), slider = $('input[type=range]'), stepEl = $('.step'), playBtn = $('[data-a=play]'), speedSel = $('select');
    let frames = [], idx = 0, timer = null, grid = null;
    const state = { args, rebuild: () => build(), seed: 1 };

    function makeGrid(wallsStr) {
      const R = 8, C = 12, walls = new Set();
      (wallsStr || '').split(/\s+/).filter(Boolean).forEach(p => { const [r, c] = p.split(',').map(Number); if (r < R && c < C) walls.add(r * C + c); });
      return { R, C, walls, s: 0, t: R * C - 1 };
    }
    function build() {
      stop();
      if (def.kind === 'custom') {
        frames = def.gen(args, state);
      } else if (def.kind === 'array') {
        let data = parseNums(args.data);
        if (data.length < 2) data = parseNums(def.defaults.data);
        frames = def.gen(data, args);
      } else if (def.kind === 'grid') {
        if (!grid) grid = makeGrid(args.walls || DEF_WALLS);
        frames = def.gen(grid);
      } else frames = def.gen(null, args);
      slider.max = frames.length - 1;
      show(state.toEnd ? frames.length - 1 : 0);
      state.toEnd = false;
    }
    function show(i) {
      idx = Math.max(0, Math.min(frames.length - 1, i));
      const f = frames[idx];
      if (def.kind === 'custom') {
        def.draw(stage, f, state);
        if (def.ds) $('.viz-ds').innerHTML = typeof def.ds === 'function' ? def.ds(f) : (f.ds || '');
      } else if (def.kind === 'array') drawArray(stage, f);
      else if (def.kind === 'grid') {
        drawGrid(stage, f, grid, k => {
          if (k === grid.s || k === grid.t) return;
          grid.walls.has(k) ? grid.walls.delete(k) : grid.walls.add(k);
          build();
        });
        const ds = $('.viz-ds');
        const C = grid.C, list = (f.front || []).map(k => `(${Math.floor(k / C)},${k % C})`);
        ds.innerHTML = `${name === 'bfs' ? '队列（左边先出）' : '栈（右边先出）'}：` + (list.length ? list.slice(0, 14).map(x => `<span class="chip">${x}</span>`).join('') + (list.length > 14 ? ` …共 ${list.length} 个` : '') : '<span>空</span>');
      } else drawDP(stage, f);
      if (f.msgHtml) msg.innerHTML = f.msgHtml; else msg.textContent = f.msg || '';
      slider.value = idx;
      stepEl.textContent = `${idx + 1} / ${frames.length}`;
      root.querySelectorAll('.viz-code div').forEach(d => d.classList.toggle('on', +d.dataset.l === f.line));
    }
    function stop() { if (timer) clearInterval(timer); timer = null; playBtn.textContent = '▶ 播放'; }
    function play() {
      if (idx >= frames.length - 1) show(0);
      playBtn.textContent = '⏸ 暂停';
      const base = def.speed || (def.kind === 'grid' ? 260 : def.kind === 'dp' ? 450 : 700);
      const ms = base / Number(speedSel.value);
      timer = setInterval(() => { if (idx >= frames.length - 1) stop(); else show(idx + 1); }, ms);
    }

    root.addEventListener('click', e => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      const a = b.dataset.a;
      if (a === 'full') setFull(!root.classList.contains('max'));
      else if (a === 'play') timer ? stop() : play();
      else if (a === 'next') { stop(); show(idx + 1); }
      else if (a === 'prev') { stop(); show(idx - 1); }
      else if (a === 'first') { stop(); show(0); }
      else if (a === 'rand') {
        const nums = randNums(name === 'binary' ? 11 : 9);
        if (name === 'binary') { nums.sort((x, y) => x - y); $('[data-k=target]').value = nums[Math.floor(Math.random() * nums.length)]; }
        $('[data-k=data]').value = nums.join(',');
        readInputs(); build();
      }
      else if (a === 'apply') { readInputs(); build(); }
      else if (def.actions && def.actions[a]) { readInputs(); def.actions[a](args, state, root); build(); }
      else if (a === 'clear') { grid.walls.clear(); build(); }
      else if (a === 'reset-walls') { grid = makeGrid(DEF_WALLS); build(); }
    });
    root.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input[data-k]')) { readInputs(); build(); } });
    function readInputs() { root.querySelectorAll('input[data-k]').forEach(inp => { args[inp.dataset.k] = inp.value.trim(); }); }
    slider.addEventListener('input', () => { stop(); show(+slider.value); });
    speedSel.addEventListener('change', () => { if (timer) { stop(); play(); } });

    /* 放大到整个窗口，按 Esc 或再点一次还原 */
    function setFull(on) {
      root.classList.toggle('max', on);
      document.documentElement.classList.toggle('viz-lock', on);
      $('[data-a=full]').textContent = on ? '✕ 还原' : '放大';
    }
    const onEsc = e => { if (e.key === 'Escape' && root.classList.contains('max')) setFull(false); };
    document.addEventListener('keydown', onEsc);

    const ro = new ResizeObserver(() => { if (frames.length) show(idx); });
    ro.observe(stage);
    const inst = { destroy() { stop(); setFull(false); document.removeEventListener('keydown', onEsc); ro.disconnect(); live.delete(inst); } };
    live.add(inst);
    build();
    return inst;
  }

  function destroyAll() { [...live].forEach(p => p.destroy()); }

  window.Viz = { ALGOS, mount, destroyAll, svgEl, esc, parseNums, gridSearch, DIRS };
})();
