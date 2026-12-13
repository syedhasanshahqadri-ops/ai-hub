/* Tiny, safe Markdown renderer. All text is HTML-escaped before any tag is produced. */
(function () {
  var ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return ESC[c]; }); }

  var KW = new Set(("const let var function return if else for while do switch case break continue new class extends import from export default " +
    "async await try catch finally throw typeof instanceof in of this null true false undefined def lambda None True False elif pass with as is not " +
    "and or print self public private protected static void int float double string bool char struct enum interface type package fn mut use impl match " +
    "pub echo foreach end then local nil select where insert update delete create table values limit order group by join on").split(" "));
  var HASH_LANGS = new Set(["py", "python", "bash", "sh", "shell", "zsh", "yaml", "yml", "ruby", "rb", "toml", "r", "powershell", "ps1", "dockerfile"]);
  var RE_C = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_$][\w$]*)/g;
  var RE_H = /(#[^\n]*)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(\b\d+(?:\.\d+)?\b)|([A-Za-z_$][\w$]*)/g;

  function highlight(code, lang) {
    var re = new RegExp((HASH_LANGS.has(lang) ? RE_H : RE_C).source, "g");
    var out = "", last = 0, m;
    while ((m = re.exec(code))) {
      out += esc(code.slice(last, m.index));
      var t = m[0];
      if (m[1]) out += '<span class="tk-c">' + esc(t) + "</span>";
      else if (m[2]) out += '<span class="tk-s">' + esc(t) + "</span>";
      else if (m[3]) out += '<span class="tk-n">' + esc(t) + "</span>";
      else if (KW.has(t)) out += '<span class="tk-k">' + esc(t) + "</span>";
      else if (code.charAt(re.lastIndex) === "(") out += '<span class="tk-f">' + esc(t) + "</span>";
      else out += esc(t);
      last = re.lastIndex;
      if (t.length === 0) re.lastIndex++;
    }
    return out + esc(code.slice(last));
  }

  var AR = "\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF";
  var AR_RUN = new RegExp("<[^>]*>|[" + AR + "][" + AR + "\u200C\u200D\u00A0 ]*", "g");
  /* Arabic with harakat (Quran, duas) gets its own font even inside Urdu text */
  function arabicSpans(h) {
    return h.replace(AR_RUN, function (r) {
      if (r.charAt(0) === "<" || !/[\u064B-\u065F\u0670]/.test(r) || /[\u0679\u0688\u0691\u06BA\u06BE\u06C1\u06D2\u06A9\u06AF\u0686\u067E\u0698\u06CC]/.test(r)) return r;
      var tail = (r.match(/[ \u00A0]+$/) || [""])[0];
      return '<span class="ar" dir="rtl">' + r.slice(0, r.length - tail.length) + "</span>" + tail;
    });
  }
  function inline(src) {
    var codes = [];
    var s = src.replace(/`([^`\n]+)`/g, function (m, c) { codes.push(c); return "\u0000" + (codes.length - 1) + "\u0000"; });
    var maths = [];
    s = s.replace(/\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$([^\s$](?:[^$\n]*?[^\s$])?)\$(?!\d)/g, function (x, a, b, c, d) {
      var tex = a || b || c || d;
      if (d !== undefined && !/[\\^_{}=+*\/<>-]|^[A-Za-z]$|^\d+$/.test(tex)) return x;
      maths.push({ tex: tex.trim(), block: a !== undefined || b !== undefined });
      return "\u0001" + (maths.length - 1) + "\u0001";
    });
    s = esc(s);
    s = s.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>")
         .replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, "$1<em>$2</em>")
         .replace(/~~([^~\n]+)~~/g, "<del>$1</del>")
         .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, function (m, t, u) { return '<a' + (/^[\u00B9\u00B2\u00B3\u2070-\u2079]+$/.test(t) ? ' class="cite"' : '') + ' href="' + u + '" target="_blank" rel="noopener noreferrer">' + t + '</a>'; })
         .replace(/(^|[\s(])(https?:\/\/[^\s<)]+[^\s<).,;:!?])/g, '$1<a href="$2" target="_blank" rel="noopener noreferrer">$2</a>');
    s = arabicSpans(s);
    s = s.replace(/\u0001(\d+)\u0001/g, function (x, i) { var q = maths[+i]; return '<span class="math' + (q.block ? " block" : "") + '" data-tex="' + esc(q.tex) + '">' + esc(q.tex) + "</span>"; });
    return s.replace(/\u0000(\d+)\u0000/g, function (m, i) { return "<code>" + esc(codes[+i]) + "</code>"; });
  }

  var PREVIEWABLE = { html: 1, htm: 1, svg: 1 };
  function codeBlock(code, lang, file) {
    var l = (lang || "").toLowerCase();
    var looksHtml = !l && /^\s*(<!doctype html|<html[\s>])/i.test(code);
    var pv = PREVIEWABLE[l] || looksHtml;
    return '<div class="codeblock' + (file ? ' asfile" data-name="' + esc(file) : '') + '"><div class="code-head"><span>' + esc(file || l || "code") + '</span><span class="code-btns">' +
      (pv ? '<button type="button" class="code-btn run" data-preview-code>Preview</button>' : "") +
      (file ? '<button type="button" class="code-btn" data-zip>ZIP (all files)</button>' : '') +
      '<button type="button" class="code-btn" data-dl-code data-lang="' + esc(l) + '">Download</button>' +
      '<button type="button" class="code-btn" data-copy-code>Copy</button></span></div><pre><code>' +
      highlight(code, l) + "</code></pre></div>";
  }

  var LIST_RE = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
  var TABLE_SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
  function cells(line) { return line.trim().replace(/^\||\|$/g, "").split("|").map(function (c) { return c.trim(); }); }

  function buildList(items) {
    var html = "", stack = [];
    items.forEach(function (it) {
      var tag = it.ordered ? "ol" : "ul";
      while (stack.length && it.indent < stack[stack.length - 1].indent) html += "</li></" + stack.pop().tag + ">";
      var top = stack[stack.length - 1];
      if (!top || it.indent > top.indent) { html += "<" + tag + "><li>"; stack.push({ indent: it.indent, tag: tag }); }
      else html += "</li><li>";
      html += inline(it.text);
    });
    while (stack.length) html += "</li></" + stack.pop().tag + ">";
    return html;
  }

  function isBlockStart(line, next) {
    return /^\s*```/.test(line) || /^#{1,4}\s/.test(line) || /^\s*>/.test(line) || LIST_RE.test(line) ||
      /^\s*([-*_])(\s*\1){2,}\s*$/.test(line) || (line.indexOf("|") >= 0 && next !== undefined && TABLE_SEP.test(next));
  }

  function render(src) {
    var lines = String(src || "").replace(/\r\n?/g, "\n").split("\n");
    var out = [], i = 0, m;
    while (i < lines.length) {
      var line = lines[i];
      if ((m = line.match(/^\s*```\s*([\w+#.-]*)(?:[ \t]+([\w.\/-]+\.\w+))?\s*$/))) {
        var buf = []; i++;
        while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) buf.push(lines[i++]);
        i++;
        out.push(codeBlock(buf.join("\n"), m[1], m[2]));
        continue;
      }
      if (/^\s*$/.test(line)) { i++; continue; }
      if ((m = line.match(/^(#{1,4})\s+(.*)$/))) { var n = m[1].length + 1; out.push("<h" + n + ">" + inline(m[2]) + "</h" + n + ">"); i++; continue; }
      if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) { out.push("<hr>"); i++; continue; }
      if (/^\s*>/.test(line)) {
        var q = [];
        while (i < lines.length && /^\s*>/.test(lines[i])) q.push(lines[i++].replace(/^\s*>\s?/, ""));
        out.push("<blockquote>" + render(q.join("\n")) + "</blockquote>");
        continue;
      }
      if (LIST_RE.test(line)) {
        var items = [];
        while (i < lines.length) {
          var lm = lines[i].match(LIST_RE);
          if (lm) { items.push({ indent: lm[1].replace(/\t/g, "    ").length, ordered: /\d/.test(lm[2]), text: lm[3] }); i++; }
          else if (/^\s*$/.test(lines[i]) && i + 1 < lines.length && LIST_RE.test(lines[i + 1])) i++;
          else break;
        }
        out.push(buildList(items));
        continue;
      }
      if (line.indexOf("|") >= 0 && i + 1 < lines.length && TABLE_SEP.test(lines[i + 1])) {
        var head = cells(line); i += 2;
        var rows = [];
        while (i < lines.length && lines[i].indexOf("|") >= 0 && !/^\s*$/.test(lines[i])) rows.push(cells(lines[i++]));
        out.push('<div class="table-wrap"><table><thead><tr>' + head.map(function (c) { return "<th>" + inline(c) + "</th>"; }).join("") +
          "</tr></thead><tbody>" + rows.map(function (r) { return "<tr>" + r.map(function (c) { return "<td>" + inline(c) + "</td>"; }).join("") + "</tr>"; }).join("") +
          "</tbody></table></div>");
        continue;
      }
      var para = [line]; i++;
      while (i < lines.length && !/^\s*$/.test(lines[i]) && !isBlockStart(lines[i], lines[i + 1])) para.push(lines[i++]);
      out.push("<p>" + para.map(inline).join("<br>") + "</p>");
    }
    return out.join("");
  }

  var KX = "https://cdnjs.cloudflare.com/ajax/libs/KaTeX/0.16.9/katex.min.";
  function loadKatex(cb) {
    if (window.katex) return cb();
    if (loadKatex.q) return loadKatex.q.push(cb);
    loadKatex.q = [cb];
    var l = document.createElement("link"); l.rel = "stylesheet"; l.href = KX + "css"; document.head.appendChild(l);
    var s = document.createElement("script"); s.src = KX + "js";
    s.onload = function () { loadKatex.q.forEach(function (f) { f(); }); };
    s.onerror = function () { loadKatex.q = null; };
    document.head.appendChild(s);
  }
  function math(root) {
    var n = root.querySelectorAll(".math:not([data-k])");
    if (!n.length) return;
    loadKatex(function () {
      n.forEach(function (e) {
        e.setAttribute("data-k", "1");
        try { e.innerHTML = window.katex.renderToString(e.getAttribute("data-tex"), { displayMode: e.classList.contains("block"), throwOnError: false, trust: false }); } catch (_) {}
      });
    });
  }
  window.AIHubMD = { render: render, esc: esc, math: math };
})();
