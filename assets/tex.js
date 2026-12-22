/* 迷你公式渲染（不依赖外网）：支持 \frac \sqrt ^ _ \sum \prod \int 希腊字母 矩阵 \text \hat \bar \vec 等常用写法
   Markdown 里：行内 $x^2$，整行公式用 ```math 代码块（每行一个公式） */
(function () {
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const SYM = {
    alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'ϑ',
    iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', phi: 'φ', varphi: 'φ',
    chi: 'χ', psi: 'ψ', omega: 'ω', Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
    cdot: '·', times: '×', div: '÷', pm: '±', mp: '∓', le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠', approx: '≈', equiv: '≡',
    sim: '∼', propto: '∝', infty: '∞', partial: '∂', nabla: '∇', in: '∈', notin: '∉', subset: '⊂', cup: '∪', cap: '∩', forall: '∀', exists: '∃',
    to: '→', rightarrow: '→', leftarrow: '←', Rightarrow: '⇒', Leftarrow: '⇐', leftrightarrow: '↔', mapsto: '↦', gets: '←',
    ldots: '…', cdots: '⋯', dots: '…', vdots: '⋮', circ: '∘', ast: '∗', star: '⋆', degree: '°', prime: '′', angle: '∠', perp: '⊥', parallel: '∥',
    lfloor: '⌊', rfloor: '⌋', lceil: '⌈', rceil: '⌉', langle: '⟨', rangle: '⟩', '{': '{', '}': '}', '|': '‖', ',': '\u2009', ';': '\u2005', ':': '\u2005', '!': '', ' ': '\u00a0',
    quad: '\u2003', qquad: '\u2003\u2003', min: 'min', max: 'max', log: 'log', ln: 'ln', exp: 'exp', sin: 'sin', cos: 'cos', tan: 'tan', arctan: 'arctan',
    atan2: 'atan2', det: 'det', arg: 'arg', argmin: 'argmin', argmax: 'argmax', sgn: 'sgn', mod: 'mod', lim: 'lim'
  };
  const FUNCS = new Set(['min', 'max', 'log', 'ln', 'exp', 'sin', 'cos', 'tan', 'arctan', 'atan2', 'det', 'arg', 'argmin', 'argmax', 'sgn', 'mod', 'lim']);
  const BIG = { sum: '∑', prod: '∏', int: '∫', iint: '∬', oint: '∮' };
  const REL = new Set(['=', '<', '>', '≤', '≥', '≠', '≈', '≡', '→', '⇒', '←', '↦', '∈', '∝', '∼']);
  const BIN = new Set(['+', '-', '−', '·', '×', '±', '÷', '∗', '∘']);

  function render(src, display) {
    const s = String(src);
    let i = 0;
    function peek() { return s[i]; }
    function skipWs() { while (i < s.length && /\s/.test(s[i])) i++; }
    function readCmd() { // 已在 \ 之后
      if (i < s.length && !/[A-Za-z]/.test(s[i])) return s[i++];
      let n = ''; while (i < s.length && /[A-Za-z]/.test(s[i])) n += s[i++];
      return n;
    }
    function readGroupRaw() { // 读 {...} 原文
      skipWs();
      if (s[i] !== '{') { const c = s[i++] || ''; return c === '\\' ? '\\' + readCmd() : c; }
      let d = 0, st = ++i;
      for (; i < s.length; i++) { if (s[i] === '\\') { i++; continue; } if (s[i] === '{') d++; else if (s[i] === '}') { if (d === 0) break; d--; } }
      const r = s.slice(st, i); i++; return r;
    }
    function arg() { return render(readGroupRaw(), false).inner; }
    function atom() { // 返回 {h, kind}
      skipWs();
      const c = s[i];
      if (c == null) return null;
      if (c === '{') return { h: arg(), kind: 'ord' };
      if (c === '}') { i++; return { h: '', kind: 'ord' }; }
      if (c === '\\') {
        i++;
        const n = readCmd();
        if (n === 'frac' || n === 'dfrac' || n === 'tfrac') { const a = arg(), b = arg(); return { h: `<span class="mfrac"><span class="mnum">${a}</span><span class="mden">${b}</span></span>`, kind: 'ord' }; }
        if (n === 'sqrt') {
          skipWs(); let idx = '';
          if (s[i] === '[') { const e = s.indexOf(']', i); idx = render(s.slice(i + 1, e)).inner; i = e + 1; }
          const a = arg();
          return { h: `<span class="msqrt">${idx ? `<sup class="mroot">${idx}</sup>` : ''}<span class="msq">√</span><span class="mrad">${a}</span></span>`, kind: 'ord' };
        }
        if (n === 'text' || n === 'mathrm' || n === 'textrm' || n === 'operatorname') { const raw = readGroupRaw(); return { h: `<span class="mtext">${n === 'text' ? esc(raw) : render(raw).inner.replace(/<\/?i>/g, '')}</span>`, kind: n === 'operatorname' ? 'op' : 'ord' }; }
        if (n === 'mathbf' || n === 'boldsymbol' || n === 'bm') return { h: `<b class="mbf">${arg().replace(/<\/?i>/g, '')}</b>`, kind: 'ord' };
        if (n === 'mathbb') { const raw = readGroupRaw(); const bb = { R: 'ℝ', N: 'ℕ', Z: 'ℤ', Q: 'ℚ', C: 'ℂ' }; return { h: bb[raw] || esc(raw), kind: 'ord' }; }
        if (n === 'hat' || n === 'bar' || n === 'vec' || n === 'tilde' || n === 'dot' || n === 'overline') {
          const a = arg(); return { h: `<span class="macc m-${n}">${a}</span>`, kind: 'ord' };
        }
        if (n === 'left' || n === 'right' || n === 'big' || n === 'Big' || n === 'bigg' || n === 'Bigg' || n === 'bigl' || n === 'bigr' || n === 'Bigl' || n === 'Bigr') {
          skipWs(); let d = s[i++];
          if (d === '\\') d = SYM[readCmd()] || '';
          if (d === '.') d = '';
          return { h: `<span class="mdelim">${esc(d)}</span>`, kind: n === 'left' || /l$/.test(n) ? 'open' : 'close' };
        }
        if (n === 'begin') {
          const env = readGroupRaw();
          const endTag = `\\end{${env}}`, e = s.indexOf(endTag, i);
          const body = s.slice(i, e < 0 ? s.length : e); i = e < 0 ? s.length : e + endTag.length;
          const rows = body.split(/\\\\/).map(r => r.trim()).filter(r => r.length).map(r => r.split('&').map(c => render(c).inner));
          const cols = Math.max(1, ...rows.map(r => r.length));
          const L = { bmatrix: '[', pmatrix: '(', vmatrix: '|', cases: '{', matrix: '' }[env] ?? '';
          const R = { bmatrix: ']', pmatrix: ')', vmatrix: '|', cases: '', matrix: '' }[env] ?? '';
          const cells = rows.map(r => Array.from({ length: cols }, (_, k) => `<span class="mcell">${r[k] || ''}</span>`).join('')).join('');
          const BR = { '[': 'sq', ']': 'sq', '(': 'rd', ')': 'rd', '|': 'vb', '{': 'cb' };
          return { h: `<span class="mmat${env === 'cases' ? ' mcases' : ''}">${L ? `<span class="mbr l ${BR[L]}"></span>` : ''}<span class="mgrid" style="grid-template-columns:repeat(${cols},auto)">${cells}</span>${R ? `<span class="mbr r ${BR[R]}"></span>` : ''}</span>`, kind: 'ord' };
        }
        if (BIG[n]) return { h: BIG[n], kind: 'big' };
        if (FUNCS.has(n)) return { h: `<span class="mfn">${SYM[n]}</span>`, kind: 'op' };
        if (n in SYM) { const v = SYM[n]; return { h: esc(v), kind: REL.has(v) ? 'rel' : BIN.has(v) ? 'bin' : 'ord' }; }
        return { h: esc('\\' + n), kind: 'ord' };
      }
      i++;
      if (/[A-Za-z]/.test(c)) return { h: `<i>${c}</i>`, kind: 'ord' };
      if (/[0-9.]/.test(c)) { let n = c; while (i < s.length && /[0-9.]/.test(s[i])) n += s[i++]; return { h: n, kind: 'ord' }; }
      if (c === '-') return { h: '−', kind: 'bin' };
      if (c === '*') return { h: '∗', kind: 'bin' };
      if (c === "'") return { h: '′', kind: 'ord' };
      if (c === '~') return { h: '\u00a0', kind: 'ord' };
      if (c === '(' || c === '[') return { h: c, kind: 'open' };
      if (c === ')' || c === ']') return { h: c, kind: 'close' };
      if (REL.has(c)) return { h: esc(c), kind: 'rel' };
      if (BIN.has(c)) return { h: esc(c), kind: 'bin' };
      if (c === ',') return { h: ',', kind: 'punct' };
      return { h: esc(c), kind: 'ord' };
    }
    const out = [], wrap = [];      // wrap：行内公式用，在 = + × 前和逗号后允许换行，手机上长公式不会被切掉
    let prevKind = 'start';
    while (i < s.length) {
      skipWs();
      if (i >= s.length) break;
      const a = atom();
      if (!a) break;
      // 上下标
      let sup = null, sub = null;
      for (;;) {
        skipWs();
        if (s[i] === '^') { i++; sup = atomOnly(); }
        else if (s[i] === '_') { i++; sub = atomOnly(); }
        else break;
      }
      let h = a.h;
      if (a.kind === 'big') {
        h = display
          ? `<span class="mbig">${sup != null ? `<span class="mlim">${sup}</span>` : ''}<span class="mbigs">${a.h}</span>${sub != null ? `<span class="mlim">${sub}</span>` : ''}</span>`
          : `<span class="mbigi">${a.h}</span>${scripts(sup, sub)}`;
      } else if (a.kind === 'op' && display && sub != null && /min|max|lim/.test(a.h)) {
        h = `<span class="mbig"><span class="mfn">${a.h}</span><span class="mlim">${sub}</span></span>` + (sup != null ? `<sup>${sup}</sup>` : '');
      } else h += scripts(sup, sub);
      let kind = a.kind === 'big' ? 'op' : a.kind;
      // 一元负号（开头、运算符后）不加空格
      if (kind === 'bin' && /start|rel|bin|open|punct|op/.test(prevKind)) kind = 'ord';
      out.push(kind === 'rel' ? `<span class="mrel">${h}</span>` : kind === 'bin' ? `<span class="mbin">${h}</span>` : kind === 'punct' ? `${h}<span class="mpunct"></span>` : kind === 'op' ? `<span class="mop">${h}</span>` : h);
      const piece = out[out.length - 1];
      wrap.push(kind === 'rel' || kind === 'bin' ? '<wbr>' + piece : kind === 'punct' ? piece + '<wbr>' : piece);
      prevKind = kind;
    }
    function atomOnly() { const a = atom(); return a ? a.h : ''; }
    function scripts(sup, sub) {
      if (sup != null && sub != null) return `<span class="msupsub"><span>${sup}</span><span>${sub}</span></span>`;
      if (sup != null) return `<sup>${sup}</sup>`;
      if (sub != null) return `<sub>${sub}</sub>`;
      return '';
    }
    const inner = out.join('');
    return { inner, html: display ? `<div class="math-d"><span class="math">${inner}</span></div>` : `<span class="math math-i">${wrap.join('')}</span>` };
  }

  window.TeX = {
    inline: src => { try { return render(src, false).html; } catch (e) { return esc(src); } },
    block: src => String(src).split('\n').map(l => l.trim()).filter(Boolean).map(l => {
      const m = l.match(/^(.*?)\s*\\tag\{([^}]*)\}\s*$/);
      try { return m ? render(m[1], true).html.replace('</div>', `<span class="math-tag">(${esc(m[2])})</span></div>`) : render(l, true).html; } catch (e) { return `<pre>${esc(l)}</pre>`; }
    }).join('')
  };
})();
