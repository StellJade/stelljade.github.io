/* 轻量 Markdown 渲染：标题、段落、列表、任务、表格、代码、引用/提示框、图片、链接、==高亮==
   特殊代码块：```viz 算法名``` 嵌入动态演示；```mindmap``` 嵌入思维导图 */
(function () {
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  function safeUrl(u) {
    u = u.replace(/&amp;/g, '&');
    if (/^\s*javascript:/i.test(u)) return '#';
    return esc(u);
  }
  function linkAttrs(u) {
    return /^#/.test(u) ? '' : ' target="_blank" rel="noopener"';
  }

  function inline(s) {
    const codes = [];
    s = s.replace(/`([^`]+)`/g, (m, c) => { codes.push(c); return '\u0000' + (codes.length - 1) + '\u0000'; });
    const maths = [];
    if (window.TeX) s = s.replace(/(^|[^\\$])\$([^\s$](?:[^$\n]*?[^\s$])?)\$(?!\d)/g, (m, p, c) => { maths.push(c); return p + '\u0001' + (maths.length - 1) + '\u0001'; });
    s = esc(s);
    s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (m, a, u) => `<img src="${safeUrl(u)}" alt="${a}" loading="lazy">`);
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, t, u) => `<a href="${safeUrl(u)}"${linkAttrs(u)}>${t}</a>`);
    s = s.replace(/(^|[\s(（：:，,])(https?:\/\/[^\s<)）\]，。]+)/g, (m, p, u) => `${p}<a href="${u}" target="_blank" rel="noopener">${u}</a>`);
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*])\*([^*\s][^*]*?)\*(?!\*)/g, '$1<em>$2</em>');
    s = s.replace(/~~([^~]+)~~/g, '<del>$1</del>');
    s = s.replace(/==([^=]+)==/g, '<mark>$1</mark>');
    s = s.replace(/\u0000(\d+)\u0000/g, (m, n) => `<code>${esc(codes[+n])}</code>`);
    s = s.replace(/\u0001(\d+)\u0001/g, (m, n) => TeX.inline(maths[+n]));
    return s;
  }

  function plain(s) {
    return s.replace(/`([^`]+)`/g, '$1').replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*~=]{1,2}([^*~=]+)[*~=]{1,2}/g, '$1').trim();
  }

  /* ---------- 代码高亮（够用就好） ---------- */
  const KW = new Set(('def return if elif else for while in not and or is None True False class import from as with try except finally raise ' +
    'lambda yield pass break continue global nonlocal del assert async await print range len ' +
    'int long float double char bool void auto const static struct public private protected new delete include using namespace std ' +
    'vector map set unordered_map queue stack pair string template typename nullptr this ' +
    'function let var const true false null undefined typeof instanceof switch case default').split(' '));
  function highlight(code, lang) {
    const hashComment = /^(py|python|sh|bash|shell|yaml|yml|toml|r)$/.test(lang);
    const re = hashComment
      ? /(#[^\n]*)|("""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|\b(\d+(?:\.\d+)?)\b|\b([A-Za-z_]\w*)\b/g
      : /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\b(\d+(?:\.\d+)?)\b|\b([A-Za-z_]\w*)\b/g;
    let out = '', last = 0, m;
    while ((m = re.exec(code))) {
      out += esc(code.slice(last, m.index));
      if (m[1]) out += `<span class="tk-c">${esc(m[1])}</span>`;
      else if (m[2]) out += `<span class="tk-s">${esc(m[2])}</span>`;
      else if (m[3]) out += `<span class="tk-n">${m[3]}</span>`;
      else out += KW.has(m[4]) ? `<span class="tk-k">${m[4]}</span>` : m[4];
      last = re.lastIndex;
    }
    return out + esc(code.slice(last));
  }

  function codeBlock(lang, info, code) {
    if (lang === 'viz') {
      const lines = code.split('\n').filter(l => l.trim());
      let name = info.trim();
      if (!name && lines.length) name = lines.shift().trim();
      const args = {};
      lines.forEach(l => { const m = l.match(/^\s*([\w-]+)\s*[:：]\s*(.*)$/); if (m) args[m[1]] = m[2].trim(); });
      return `<div class="viz-embed" data-viz="${esc(name)}" data-args="${esc(JSON.stringify(args))}"></div>`;
    }
    if (lang === 'mindmap') return `<div class="mm-embed" data-src="${esc(code)}"></div>`;
    if (lang === 'math' && window.TeX) return `<div class="math-block">${TeX.block(code)}</div>`;
    if (lang === 'fig') {
      // ```fig 名字  下面可写 caption: 说明文字 / 其它参数 key: value
      const lines = code.split('\n').filter(l => l.trim());
      let name = info.trim();
      if (!name && lines.length) name = lines.shift().trim();
      const args = {};
      lines.forEach(l => { const m = l.match(/^\s*([\w-]+)\s*[:：]\s*(.*)$/); if (m) args[m[1]] = m[2].trim(); });
      return `<figure class="fig"><div class="fig-embed" data-fig="${esc(name)}" data-args="${esc(JSON.stringify(args))}"></div>${args.caption ? `<figcaption>${inline(args.caption)}</figcaption>` : ''}</figure>`;
    }
    if (lang === 'steps') {
      // 分步卡片：每个 "- " 开头是一步
      const items = []; code.split('\n').forEach(l => { const m = l.match(/^\s*[-*]\s+(.*)$/); if (m) items.push(m[1]); else if (items.length && l.trim()) items[items.length - 1] += '\n' + l.trim(); });
      return `<ol class="steps">${items.map(t => `<li><div>${inline(t).replace(/\n/g, '<br>')}</div></li>`).join('')}</ol>`;
    }
    return `<pre class="code">${lang ? `<span class="code-lang">${esc(lang)}</span>` : ''}<code>${highlight(code, lang)}</code></pre>`;
  }

  const RE = {
    fence: /^\s*(```+|~~~+)\s*([\w+-]*)\s*(.*)$/,
    head: /^(#{1,6})\s+(.*?)\s*#*\s*$/,
    hr: /^\s*([-*_])(\s*\1){2,}\s*$/,
    quote: /^\s*>/,
    item: /^\s*([-*+]|\d+[.)])\s+/,
    tsep: /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/
  };
  const isTable = (l, n) => l.includes('|') && n !== undefined && RE.tsep.test(n) && n.includes('-');
  const isStart = (l, n) => RE.fence.test(l) || RE.head.test(l) || RE.hr.test(l) || RE.quote.test(l) || RE.item.test(l) || isTable(l, n);

  function list(lines) {
    const items = [];
    lines.forEach(l => {
      const m = l.match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
      if (m) items.push({ ind: m[1].replace(/\t/g, '    ').length, ord: /\d/.test(m[2]), text: m[3] });
      else if (items.length) items[items.length - 1].text += '\n' + l.trim();
    });
    let html = '';
    const stack = [];
    items.forEach(it => {
      while (stack.length && it.ind < stack[stack.length - 1].ind) html += '</li></' + stack.pop().tag + '>';
      const top = stack[stack.length - 1];
      if (!top || it.ind > top.ind) { const tag = it.ord ? 'ol' : 'ul'; stack.push({ ind: it.ind, tag }); html += `<${tag}>`; }
      else html += '</li>';
      const tm = it.text.match(/^\[([ xX])\]\s+([\s\S]*)$/);
      if (tm) html += `<li class="task"><input type="checkbox" disabled${tm[1] !== ' ' ? ' checked' : ''}>` + inline(tm[2]).replace(/\n/g, '<br>');
      else html += '<li>' + inline(it.text).replace(/\n/g, '<br>');
    });
    while (stack.length) html += '</li></' + stack.pop().tag + '>';
    return html;
  }

  function parse(src, nested) {
    const lines = String(src).replace(/\r\n?/g, '\n').split('\n');
    const out = [], heads = [];
    let i = 0, m;
    while (i < lines.length) {
      const l = lines[i];
      if (!l.trim()) { i++; continue; }

      if ((m = l.match(RE.fence))) {
        const fence = m[1], lang = m[2].toLowerCase(), info = m[3] || '', buf = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith(fence)) { buf.push(lines[i]); i++; }
        i++;
        out.push(codeBlock(lang, info, buf.join('\n')));
        continue;
      }
      if ((m = l.match(RE.head))) {
        const level = m[1].length, text = m[2];
        if (nested) out.push(`<h${level}>${inline(text)}</h${level}>`);
        else {
          const id = 'sec-' + heads.length, line = i;
          heads.push({ level, text: plain(text), id, line });
          out.push(`<h${level} id="${id}">${inline(text)}</h${level}>`);
        }
        i++; continue;
      }
      if (RE.hr.test(l)) { out.push('<hr>'); i++; continue; }
      if (RE.quote.test(l)) {
        const buf = [];
        while (i < lines.length && RE.quote.test(lines[i])) { buf.push(lines[i].replace(/^\s*>\s?/, '')); i++; }
        let cls = '', title = '';
        const cm = (buf[0] || '').match(/^\[!(NOTE|TIP|WARN|WARNING|IMPORTANT)\]\s*(.*)$/i);
        if (cm) {
          const k = cm[1].toUpperCase();
          cls = k === 'TIP' ? 'tip' : (k === 'NOTE' ? 'note' : 'warn');
          title = cm[2] || { tip: '提示', note: '说明', warn: '注意' }[cls];
          buf.shift();
        }
        out.push(`<blockquote${cls ? ` class="${cls}"` : ''}>${title ? `<span class="cl-title">${inline(title)}</span>` : ''}${parse(buf.join('\n'), true).html}</blockquote>`);
        continue;
      }
      if (isTable(l, lines[i + 1])) {
        const row = s => s.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
        const head = row(l);
        const al = row(lines[i + 1]).map(c => (c.startsWith(':') && c.endsWith(':')) ? 'center' : (c.endsWith(':') ? 'right' : ''));
        i += 2;
        const body = [];
        while (i < lines.length && lines[i].includes('|') && lines[i].trim()) { body.push(row(lines[i])); i++; }
        const st = k => al[k] ? ` style="text-align:${al[k]}"` : '';
        out.push('<div class="tbl"><table><thead><tr>' + head.map((c, k) => `<th${st(k)}>${inline(c)}</th>`).join('') +
          '</tr></thead><tbody>' + body.map(r => '<tr>' + head.map((_, k) => `<td${st(k)}>${inline(r[k] || '')}</td>`).join('') + '</tr>').join('') +
          '</tbody></table></div>');
        continue;
      }
      if (RE.item.test(l)) {
        const buf = [];
        while (i < lines.length && (RE.item.test(lines[i]) || (buf.length && /^\s+\S/.test(lines[i]) && !RE.fence.test(lines[i])))) { buf.push(lines[i]); i++; }
        out.push(list(buf));
        continue;
      }
      const buf = [l.trim()];
      i++;
      while (i < lines.length && lines[i].trim() && !isStart(lines[i], lines[i + 1])) { buf.push(lines[i].trim()); i++; }
      out.push('<p>' + inline(buf.join('\n')).replace(/\n/g, '<br>') + '</p>');
    }
    return { html: out.join('\n'), heads };
  }

  window.MD = { parse, inline, plain, esc };
})();
