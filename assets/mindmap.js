/* 思维导图：从缩进列表或标题层级生成，可折叠、缩放、拖动 */
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  const H = 34, VGAP = 10, HGAP = 46, PADX = 12, MAXCH = 22;

  function fromList(text) {
    const root = { text: '', children: [] };
    const stack = [{ ind: -1, node: root }];
    text.split('\n').forEach(l => {
      if (!l.trim()) return;
      const m = l.match(/^(\s*)(?:[-*+]|\d+[.)])?\s*(.*)$/);
      const ind = m[1].replace(/\t/g, '  ').length;
      const node = { text: MD.plain(m[2]), children: [] };
      while (stack.length > 1 && ind <= stack[stack.length - 1].ind) stack.pop();
      stack[stack.length - 1].node.children.push(node);
      stack.push({ ind, node });
    });
    return root.children.length === 1 ? root.children[0] : { text: '思维导图', children: root.children };
  }

  function fromHeads(title, heads) {
    const root = { text: title, children: [] };
    const stack = [{ level: 0, node: root }];
    heads.forEach(h => {
      const node = { text: h.text, id: h.id, children: [] };
      while (stack.length > 1 && h.level <= stack[stack.length - 1].level) stack.pop();
      stack[stack.length - 1].node.children.push(node);
      stack.push({ level: h.level, node });
    });
    // 只有一个一级标题时，把它当根
    if (root.children.length === 1 && root.children[0].children.length) {
      const only = root.children[0];
      return { text: only.text, id: only.id, children: only.children };
    }
    return root;
  }

  function label(t) { const a = [...t]; return a.length > MAXCH ? a.slice(0, MAXCH - 1).join('') + '…' : t; }
  function textW(t, size) { let w = 0; for (const ch of t) w += /[\u2E80-\uFFFF]/.test(ch) ? size : size * 0.58; return w; }
  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  function mount(host, tree, opts) {
    opts = opts || {};
    host.innerHTML = '';
    const box = document.createElement('div');
    box.className = 'mm-box';
    box.innerHTML = `<div class="mm-tools">
        <button class="btn" data-a="out" title="缩小">－</button>
        <button class="btn" data-a="in" title="放大">＋</button>
        <button class="btn" data-a="fit">适应宽度</button>
        <button class="btn" data-a="open">全部展开</button>
        <button class="btn" data-a="close">收到二级</button>
        <span class="hint">点节点折叠/展开${opts.onNavigate ? '，点末端跳到笔记' : ''}</span>
      </div><div class="mm-view${opts.full ? ' full' : ''}"></div>`;
    host.appendChild(box);
    const view = box.querySelector('.mm-view');
    let scale = 1, size = { w: 0, h: 0 };

    function walk(n, f, d = 0) { f(n, d); (n.children || []).forEach(c => walk(c, f, d + 1)); }
    if (opts.collapseDepth != null) walk(tree, (n, d) => { n._c = d >= opts.collapseDepth && n.children.length > 0; });

    function layout(n, depth, x, top, color) {
      n._label = label(n.text || '');
      const fs = depth === 0 ? 15 : 14;
      n._w = Math.ceil(textW(n._label, fs) + PADX * 2 + (n.children.length && n._c ? 22 : 0));
      n._x = x; n._d = depth; n._color = color;
      const kids = n._c ? [] : n.children;
      if (!kids.length) { n._y = top + H / 2; return H; }
      let y = top, total = 0;
      kids.forEach((c, i) => {
        const col = depth === 0 ? `var(--mm${(i % 6) + 1})` : color;
        const h = layout(c, depth + 1, x + n._w + HGAP, y, col);
        y += h + VGAP; total += h + (i ? VGAP : 0);
      });
      n._y = (kids[0]._y + kids[kids.length - 1]._y) / 2;
      if (total < H) { const off = (H - total) / 2; kids.forEach(c => shift(c, off)); n._y = top + H / 2; return H; }
      return total;
    }
    function shift(n, dy) { n._y += dy; if (!n._c) n.children.forEach(c => shift(c, dy)); }

    function draw() {
      const totalH = layout(tree, 0, 12, 12, 'var(--mm1)');
      let maxX = 0;
      walk(tree, n => { if (n._x != null) maxX = Math.max(maxX, n._x + n._w); });
      size = { w: maxX + 24, h: totalH + 24 };
      view.innerHTML = '';
      const svg = el('svg', { viewBox: `0 0 ${size.w} ${size.h}`, width: size.w * scale, height: size.h * scale }, view);
      const gl = el('g', {}, svg), gn = el('g', {}, svg);
      (function rec(n) {
        const kids = n._c ? [] : n.children;
        kids.forEach(c => {
          const x1 = n._x + n._w, y1 = n._y, x2 = c._x, y2 = c._y, mx = (x1 + x2) / 2;
          el('path', { d: `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`, class: 'mm-link', stroke: c._color }, gl);
          rec(c);
        });
        const g = el('g', { class: 'mm-node' + (n._d === 0 ? ' root' : ''), transform: `translate(${n._x},${n._y - H / 2 + 3})` }, gn);
        const r = el('rect', { width: n._w, height: H - 6, rx: 8, stroke: n._color }, g);
        if (n._d === 0) r.setAttribute('style', 'fill:var(--accent)');
        const t = el('text', { x: PADX, y: (H - 6) / 2 }, g);
        t.textContent = n._label;
        if (n._label !== n.text) { const tt = el('title', {}, g); tt.textContent = n.text; }
        if (n.children.length && n._c) {
          el('circle', { cx: n._w - 13, cy: (H - 6) / 2, r: 8, class: 'mm-fold', stroke: n._color }, g);
          const ft = el('text', { x: n._w - 13, y: (H - 6) / 2, class: 'mm-fold-t', fill: n._color }, g);
          ft.textContent = n.children.length;
        }
        g.addEventListener('click', () => {
          if (moved) return;
          if (n.children.length) { n._c = !n._c; draw(); }
          else if (n.id && opts.onNavigate) opts.onNavigate(n.id);
        });
      })(tree);
    }

    function setScale(s) {
      scale = Math.max(0.3, Math.min(2.5, s));
      const svg = view.querySelector('svg');
      if (svg) { svg.setAttribute('width', size.w * scale); svg.setAttribute('height', size.h * scale); }
    }
    function fit() { setScale(Math.min(1, (view.clientWidth - 4) / size.w)); }

    box.querySelector('.mm-tools').addEventListener('click', e => {
      const a = e.target.closest('[data-a]'); if (!a) return;
      const act = a.dataset.a;
      if (act === 'in') setScale(scale * 1.2);
      else if (act === 'out') setScale(scale / 1.2);
      else if (act === 'fit') fit();
      else if (act === 'open') { walk(tree, n => { n._c = false; }); draw(); }
      else if (act === 'close') { walk(tree, (n, d) => { n._c = d >= 1 && n.children.length > 0; }); draw(); }
    });

    // 鼠标拖动平移（触屏用原生滚动）
    let drag = null, moved = false;
    view.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'mouse') return;
      drag = { x: e.clientX, y: e.clientY, l: view.scrollLeft, t: view.scrollTop }; moved = false;
    });
    window.addEventListener('pointermove', e => {
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) { moved = true; view.classList.add('dragging'); }
      view.scrollLeft = drag.l - dx; view.scrollTop = drag.t - dy;
    });
    window.addEventListener('pointerup', () => { drag = null; view.classList.remove('dragging'); setTimeout(() => { moved = false; }, 0); });

    draw();
    if (!opts.full) view.style.maxHeight = Math.min(size.h + 4, 560) + 'px';
    if (size.w > view.clientWidth) setScale(Math.max(0.7, (view.clientWidth - 4) / size.w));
  }

  window.MindMap = { fromList, fromHeads, mount };
})();
