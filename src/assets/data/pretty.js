// Formatting for the data viewer (data/loader.html): JSON and XML are
// re-indented, YAML is shown as written. Plain functions on strings, no
// DOM output, so they can be tested outside the viewer.
//
// The result comes in chunks of about CHUNK_LINES lines, cut only where
// no multi-line token (XML comment, CDATA, text; YAML block scalar) can
// continue, so the viewer can lay out and highlight each chunk on its
// own: a single <pre> of a few MB takes seconds to lay out.
//
// The formatted text never changes what the document says: JSON is
// re-indented token by token (numbers, key order and duplicate keys stay
// exactly as written, unlike JSON.parse + JSON.stringify), and XML
// elements whose whitespace may matter (mixed content, xml:space) are
// kept as written. A document that does not parse is shown unchanged,
// with the parser's message; JSON whose tokens are intact (several
// values separated by commas, say) is still re-indented, under it.
(function (global) {
  'use strict';

  var INDENT = '  ';

  // ---- JSON ----------------------------------------------------------
  // Strings, punctuation, and literals/numbers: all there is in valid
  // JSON (checked by JSON.parse first).
  var JSON_TOKEN = /"(?:[^"\\]|\\.)*"|[{}\[\],:]|[^\s{}\[\],:"]+/g;

  function prettyJson(text) {
    JSON.parse(text);
    return indentJson(text.match(JSON_TOKEN) || []);
  }

  // JSON that does not parse but still splits into tokens (several values
  // separated by commas, a trailing comma, a bracket too many), indented
  // as far as its brackets allow; null when a token is broken (an
  // unterminated string), which leaves only the text as written.
  function prettyJsonLenient(text) {
    if (/\S/.test(text.replace(JSON_TOKEN, ''))) return null;
    return indentJson(text.match(JSON_TOKEN) || []);
  }

  // Why a file of JSON values does not parse, when it is a common case.
  function jsonHint(text) {
    try {
      JSON.parse('[' + text.replace(/,\s*$/, '') + ']');
      return '. It holds several values separated by commas: in [ ] (without a trailing comma) it would be a valid array.';
    } catch (e) { return ''; }
  }

  function indentJson(tokens) {
    var out = [];
    var depth = 0;
    function newline() { out.push('\n' + INDENT.repeat(depth)); }
    for (var i = 0; i < tokens.length; i++) {
      var t = tokens[i];
      if (t === '{' || t === '[') {
        var close = t === '{' ? '}' : ']';
        if (tokens[i + 1] === close) { out.push(t + close); i++; continue; }
        out.push(t); depth++; newline();
      } else if (t === '}' || t === ']') {
        depth = Math.max(0, depth - 1); newline(); out.push(t);
      } else if (t === ',') {
        out.push(','); newline();
      } else if (t === ':') {
        out.push(': ');
      } else {
        out.push(t);
      }
    }
    return out.join('') + '\n';
  }

  // ---- XML -----------------------------------------------------------
  // Shown from the parsed document, so entity references (&name;) appear
  // as their replacement text and attribute quotes become double quotes.
  function escText(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function escAttr(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
      .replace(/\t/g, '&#9;').replace(/\n/g, '&#10;').replace(/\r/g, '&#13;');
  }
  function isBlank(node) {
    return node.nodeType === 3 && !/\S/.test(node.data);
  }
  function openTag(el) {
    var s = '<' + el.nodeName;
    for (var i = 0; i < el.attributes.length; i++)
      s += ' ' + el.attributes[i].name + '="' + escAttr(el.attributes[i].value) + '"';
    return s;
  }

  // A node exactly as written: no whitespace added or removed.
  function inline(node) {
    switch (node.nodeType) {
      case 1:
        if (!node.childNodes.length) return openTag(node) + '/>';
        var s = openTag(node) + '>';
        for (var i = 0; i < node.childNodes.length; i++) s += inline(node.childNodes[i]);
        return s + '</' + node.nodeName + '>';
      case 3: return escText(node.data);
      case 4: return '<![CDATA[' + node.data + ']]>';
      case 7: return '<?' + node.target + (node.data ? ' ' + node.data : '') + '?>';
      case 8: return '<!--' + node.data + '-->';
      default: return '';
    }
  }

  function preservesSpace(el) {
    for (var e = el; e && e.nodeType === 1; e = e.parentNode) {
      var v = e.getAttribute('xml:space');
      if (v) return v === 'preserve';
    }
    return false;
  }

  function block(node, depth, out) {
    var pad = INDENT.repeat(depth);
    if (node.nodeType !== 1) {
      var s = inline(node);
      if (node.nodeType === 3) s = s.trim();
      out.push(pad + s);
      return;
    }
    var kids = Array.prototype.filter.call(node.childNodes, function (n) { return !isBlank(n); });
    var hasText = kids.some(function (n) { return n.nodeType === 3 || n.nodeType === 4; });
    // Text only, mixed content or xml:space="preserve": whitespace may be
    // part of the content, so the element stays exactly as written.
    if (!kids.length || hasText || preservesSpace(node)) {
      out.push(pad + (kids.length ? inline(node) : openTag(node) + '/>'));
      return;
    }
    out.push(pad + openTag(node) + '>');
    kids.forEach(function (k) { block(k, depth + 1, out); });
    out.push(pad + '</' + node.nodeName + '>');
  }

  function prettyXml(text) { return xmlUnits(text).join('\n') + '\n'; }

  // The formatted XML as units, each a node on its own line(s).
  function xmlUnits(text) {
    var doc = new DOMParser().parseFromString(text, 'application/xml');
    var err = doc.getElementsByTagNameNS('http://www.w3.org/1999/xhtml', 'parsererror')[0];
    if (err) {
      // Chromium wraps the message ("error on line 1 at column 5: ...")
      // in text meant for its own error page.
      var msg = /error on line[^\n]*/.exec(err.textContent);
      throw new Error((msg ? msg[0] : err.textContent).replace(/\s+/g, ' ').trim());
    }
    var out = [];
    // The parser drops the XML declaration and keeps a DOCTYPE without its
    // internal subset: take both from the source.
    var decl = /^\s*(<\?xml\s[^?]*\?>)/.exec(text);
    if (decl) out.push(decl[1]);
    for (var i = 0; i < doc.childNodes.length; i++) {
      var n = doc.childNodes[i];
      if (n.nodeType === 10) {
        var dt = /<!DOCTYPE\s[^\[>]*(?:\[[\s\S]*?\]\s*)?>/i.exec(text);
        out.push(dt ? dt[0] : '<!DOCTYPE ' + n.name + '>');
      } else {
        block(n, 0, out);
      }
    }
    return out;
  }

  // ---- Chunks ----------------------------------------------------------
  var CHUNK_LINES = 1000;

  // YAML as written: a line that starts in column 0 (other than a comment
  // or a document marker's continuation) ends any block scalar or
  // indented flow above it, so a chunk may start there.
  function yamlUnits(text) {
    var lines = text.split('\n'), units = [], cur = [];
    for (var i = 0; i < lines.length; i++) {
      if (cur.length && /^[^\s#]/.test(lines[i])) { units.push(cur.join('\n')); cur = []; }
      cur.push(lines[i]);
    }
    if (cur.length) units.push(cur.join('\n'));
    return units;
  }

  function chunk(units) {
    var chunks = [], cur = [], lines = 0;
    for (var i = 0; i < units.length; i++) {
      var n = units[i].split('\n').length;
      // A unit far longer than a chunk (a whole YAML file below one key)
      // is cut at lines anyway; at worst a multi-line token loses colour.
      if (n > 4 * CHUNK_LINES) {
        var parts = units[i].split('\n');
        units.splice(i, 1);
        for (var k = parts.length - CHUNK_LINES; k > 0; k -= CHUNK_LINES) units.splice(i, 0, parts.slice(k, k + CHUNK_LINES).join('\n'));
        units.splice(i, 0, parts.slice(0, ((parts.length - 1) % CHUNK_LINES) + 1).join('\n'));
        n = units[i].split('\n').length;
      }
      cur.push(units[i]);
      lines += n;
      if (lines >= CHUNK_LINES) { chunks.push({ text: cur.join('\n') + '\n', lines: lines }); cur = []; lines = 0; }
    }
    if (cur.length) chunks.push({ text: cur.join('\n') + '\n', lines: lines });
    return chunks;
  }

  // ---- Detection and decoding ----------------------------------------
  function kindOf(fileName, text) {
    var ext = (/\.([^.\/\\]+)$/.exec(fileName) || [])[1];
    ext = ext ? ext.toLowerCase() : '';
    if (ext === 'json') return 'json';
    if (ext === 'yaml' || ext === 'yml') return 'yaml';
    if (ext === 'xml') return 'xml';
    // XSLT stylesheets and XML schemas: XML written by hand, whose tools
    // report errors by line, so they are shown as written.
    if (ext === 'xsl' || ext === 'xslt' || ext === 'xsd') return 'xml-source';
    var first = (/\S/.exec(text) || [''])[0];
    if (first === '<') return 'xml';
    if (first === '{' || first === '[') return 'json';
    return 'yaml';
  }

  // An XML file without a BOM may name its encoding in its declaration.
  function xmlDeclaredEncoding(bytes) {
    var head = String.fromCharCode.apply(null, bytes.subarray(0, 200));
    var m = /^<\?xml\s[^?]*encoding\s*=\s*["']([A-Za-z0-9._-]+)["']/.exec(head);
    if (!m) return null;
    try { new TextDecoder(m[1]); return m[1]; } catch (e) { return null; }
  }

  function decode(bytes, kind, detectCharset) {
    var label = detectCharset(bytes);
    var b = bytes;
    var hasBom = (b[0] === 0xEF && b[1] === 0xBB && b[2] === 0xBF) ||
      (b[0] === 0xFE && b[1] === 0xFF) || (b[0] === 0xFF && b[1] === 0xFE) ||
      (b[0] === 0 && b[1] === 0 && b[2] === 0xFE && b[3] === 0xFF);
    if ((kind === 'xml' || kind === 'xml-source') && !hasBom) label = xmlDeclaredEncoding(bytes) || label;
    return new TextDecoder(label).decode(bytes);
  }

  function format(bytes, fileName, detectCharset) {
    // The extension decides; only an unknown one needs the text to guess.
    var guess = kindOf(fileName, String.fromCharCode.apply(null, bytes.subarray(0, 64)));
    var text = decode(bytes, guess, detectCharset);
    var kind = kindOf(fileName, text);
    text = text.replace(/\r\n?/g, '\n');
    // Chunks end in a line break of their own.
    var body = text.replace(/\n$/, '');
    try {
      // JSON strings cannot hold a raw line break: every line is a unit.
      // Re-indented: the line numbers count the lines shown.
      if (kind === 'json') return { language: 'json', chunks: chunk(prettyJson(text).replace(/\n$/, '').split('\n')), numbered: true };
      if (kind === 'xml') return { language: 'xml', chunks: chunk(xmlUnits(text)), numbered: true };
      if (kind === 'xml-source') {
        xmlUnits(text);  // only to report a document that does not parse
        return asWritten({ language: 'xml', chunks: chunk(yamlUnits(body)), numbered: true }, text);
      }
    } catch (e) {
      var lenient = kind === 'json' ? prettyJsonLenient(text) : null;
      if (lenient !== null)
        return { language: 'json', chunks: chunk(lenient.replace(/\n$/, '').split('\n')), numbered: true,
                 error: 'Not valid JSON, re-indented anyway: ' + e.message + ' in the file' + jsonHint(text) };
      // As written; YAML's rule (cut at column 0) is safe for these too
      // unless a multi-line token starts a line, which only costs colour.
      var lang = kind === 'xml-source' ? 'xml' : kind;
      return asWritten({ language: lang, chunks: chunk(yamlUnits(body)), numbered: true,
               error: 'Not valid ' + lang.toUpperCase() + ', shown as is: ' + e.message }, text);
    }
    // Shown as written: line numbers are the file's own.
    return asWritten({ language: 'yaml', chunks: chunk(yamlUnits(body)), numbered: true }, text);
  }

  // A file shown as written that ends in a line break has an empty last
  // line, numbered as an editor numbers it. It is drawn by the viewer
  // (an empty box after the last chunk's text), not added to the text:
  // copying the view gives the file's text.
  function asWritten(view, text) {
    if (/\n$/.test(text) && view.chunks.length) {
      view.chunks[view.chunks.length - 1].lines += 1;
      view.finalEmptyLine = true;
    }
    return view;
  }

  // ---- Folding ------------------------------------------------------
  // Blocks by indentation: a non-blank line followed by more deeply
  // indented ones opens a block that runs to the last of them (blank
  // lines at its end excluded), so a closing "}" or "</a>" at the
  // opening line's own indentation stays visible. Returns, per line, the
  // index of the block's last line, or -1 when the line opens none.
  function foldRanges(lines) {
    var n = lines.length, ends = new Array(n), indent = new Array(n), i;
    for (i = 0; i < n; i++) {
      ends[i] = -1;
      indent[i] = /\S/.test(lines[i]) ? columns(/^[ \t]*/.exec(lines[i])[0]) : -1;
    }
    var stack = [], last = -1;
    for (i = 0; i < n; i++) {
      if (indent[i] < 0) continue;
      while (stack.length && indent[stack[stack.length - 1]] >= indent[i]) {
        var s = stack.pop();
        if (last > s) ends[s] = last;
      }
      stack.push(i);
      last = i;
    }
    while (stack.length) {
      var t = stack.pop();
      if (last > t) ends[t] = last;
    }
    return ends;
  }

  // ---- Indent guides and whitespace ------------------------------------
  // Tabs are drawn TAB_SIZE columns wide (data.css: tab-size).
  var TAB_SIZE = 4;

  function columns(lead) {
    var col = 0;
    for (var i = 0; i < lead.length; i++) col = lead[i] === '\t' ? (Math.floor(col / TAB_SIZE) + 1) * TAB_SIZE : col + 1;
    return col;
  }

  // The indentation step of a text: the most frequent increase in indent
  // from one non-blank line to the next (the smaller one on a tie), 2 if
  // the text has none.
  function indentUnit(text) {
    var count = {}, prev = 0, lines = text.split('\n');
    for (var i = 0; i < lines.length; i++) {
      if (!/\S/.test(lines[i])) continue;
      var col = columns(/^[ \t]*/.exec(lines[i])[0]);
      if (col > prev && col - prev <= 8) count[col - prev] = (count[col - prev] || 0) + 1;
      prev = col;
    }
    var best = 2, most = 0;
    for (var step in count)
      if (count[step] > most || (count[step] === most && +step < best)) { best = +step; most = count[step]; }
    return best;
  }

  // Per line of a chunk's text (which ends in a line break): where it
  // starts, its leading whitespace (characters, columns), where trailing
  // whitespace begins (-1 for none; a blank line has none), and for a
  // blank line the columns of guides to continue through it: the smaller
  // indent of the nearest non-blank lines around it.
  function lineInfo(text) {
    var lines = text.replace(/\n$/, '').split('\n'), info = [], start = 0;
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i], lead = /^[ \t]*/.exec(l)[0].length, blank = lead === l.length;
      info.push({ start: start, len: l.length, lead: lead, cols: columns(l.slice(0, lead)), blank: blank,
                  trail: blank ? -1 : l.search(/[ \t]+$/), pad: 0 });
      start += l.length + 1;
    }
    var before = 0;
    for (i = 0; i < info.length; i++) {
      if (!info[i].blank) { before = info[i].cols; continue; }
      var j = i + 1;
      while (j < info.length && info[j].blank) j++;
      var after = j < info.length ? info[j].cols : 0;
      info[i].pad = Math.max(0, Math.min(before, after) - info[i].cols);
    }
    return info;
  }

  // Wraps the whitespace of a <pre> (plain or highlighted: the text is
  // the same) in spans that data.css draws: "ind" leading whitespace
  // (indent guides, every --unit columns), "w" other whitespace, "tr"
  // trailing whitespace; "sp" spaces, "tab" tabs. A blank line inside an
  // indented block gets an empty "ind pad" box so the guides go on
  // through it. Only spans are added, only around text: copying and
  // find-in-page see the file's text.
  function decorate(pre) {
    var text = pre.textContent, info = lineInfo(text), li = 0;
    var doc = pre.ownerDocument;
    function lineAt(p) {
      while (li + 1 < info.length && info[li + 1].start <= p) li++;
      return info[li];
    }
    function kind(p) {
      var c = text[p];
      if (c !== ' ' && c !== '\t') return null;
      var L = lineAt(p), at = p - L.start, sub = c === ' ' ? ' sp' : ' tab';
      if (at < L.lead) return 'ind' + sub;
      return (L.trail >= 0 && at >= L.trail ? 'w tr' : 'w') + sub;
    }
    var pads = {};
    for (var i = 0; i < info.length; i++)
      if (info[i].pad) pads[info[i].start + info[i].len] = info[i];
    function span(cls, content, col, width) {
      var s = doc.createElement('span');
      s.className = cls;
      if (cls.indexOf('ind') === 0) s.style.setProperty('--c', col);
      if (width) s.style.width = width + 'ch';
      if (content) s.textContent = content;
      return s;
    }
    var walker = doc.createTreeWalker(pre, 4 /* NodeFilter.SHOW_TEXT */), nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    var pos = 0;
    for (var n = 0; n < nodes.length; n++) {
      var s = nodes[n].data, frag = doc.createDocumentFragment(), changed = false;
      for (var a = 0; a < s.length;) {
        var p = pos + a;
        if (pads[p]) {
          var B = pads[p];
          frag.appendChild(span('ind pad', '', B.cols, B.pad));
          delete pads[p];
          changed = true;
        }
        var k = kind(p), b = a + 1;
        while (b < s.length && !pads[pos + b] && kind(pos + b) === k) b++;
        if (k) {
          var L = lineAt(p);
          frag.appendChild(span(k, s.slice(a, b), k.indexOf('ind') === 0 ? columns(text.slice(L.start, p)) : 0));
          changed = true;
        } else {
          frag.appendChild(doc.createTextNode(s.slice(a, b)));
        }
        a = b;
      }
      if (changed) nodes[n].parentNode.replaceChild(frag, nodes[n]);
      pos += s.length;
    }
  }

  // ---- Wrapped lines ----------------------------------------------------
  // Lister's "Wrap text" (loader.html setWrap). The viewer breaks the
  // lines itself, at a width in columns, rather than leave it to CSS: the
  // gutter has to know how many rows each line takes, and the end of a
  // row that a line goes on from gets a mark. A break is an empty span
  // whose generated content (data.css) is the mark and a line break, then
  // an empty box as wide as the line's indent, through which the indent
  // guides go on: nothing is added to the text, so copying and
  // find-in-page still see the file's text.
  var WIDE = /[\u1100-\u115F\u2E80-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFF60\uFFE0-\uFFE6]/;
  // After these a row may end: whitespace, list separators, a tag's end.
  var BREAK_AFTER = /[ \t,;>]/;

  // The columns a character takes at column col: tabs to the next stop
  // (stops count from the row's start, as CSS counts them from the
  // block's edge), East Asian wide characters two.
  function charColumns(ch, col) {
    if (ch === '\t') return (Math.floor(col / TAB_SIZE) + 1) * TAB_SIZE - col;
    return WIDE.test(ch) ? 2 : 1;
  }

  // Where the lines of a chunk's text (ending in a line break) break into
  // rows `width` columns wide: the breaks ({ at: offset in the text of
  // the character that starts a row, hang: the row's indent in columns })
  // and how many rows each line takes. A row keeps its last column for
  // the mark. It ends after whitespace or one of , ; > when one falls in
  // its second half, else at the last column that fits; never inside the
  // leading whitespace, and never before it holds a character. A
  // continued row is indented like its line, at most half the width.
  function wrapBreaks(text, width) {
    var max = Math.max(width, 8) - 1, breaks = [], rows = [];
    var lines = text.replace(/\n$/, '').split('\n'), start = 0;
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i], lead = /^[ \t]*/.exec(l)[0].length, leadCols = columns(l.slice(0, lead));
      var hang = Math.min(leadCols, Math.floor(max / 2)), n = 1;
      var p = lead, col = leadCols, rowMin = leadCols, opp = -1, oppCol = 0;
      while (p < l.length) {
        var ch = String.fromCodePoint(l.codePointAt(p)), w = charColumns(ch, col);
        if (col + w > max && col > rowMin) {
          var at = opp > 0 && oppCol >= rowMin + (max - rowMin) / 2 ? opp : p;
          breaks.push({ at: start + at, hang: hang });
          n++;
          p = at;
          col = rowMin = hang;
          opp = -1;
          continue;
        }
        col += w;
        p += ch.length;
        if (BREAK_AFTER.test(ch)) { opp = p; oppCol = col; }
      }
      rows.push(n);
      start += l.length + 1;
    }
    return { breaks: breaks, rows: rows };
  }

  // Takes a <pre>'s breaks (wrap) out again.
  function unwrap(pre) {
    var old = pre.querySelectorAll('.wrap-br, .wrap-hang');
    if (!old.length) return;
    for (var i = 0; i < old.length; i++) old[i].remove();
    pre.normalize();
  }

  // Breaks the lines of a <pre> (plain, highlighted or decorated: the
  // text is the same) into rows `width` columns wide; the rows each line
  // takes, for the gutter.
  function wrap(pre, width) {
    unwrap(pre);
    var w = wrapBreaks(pre.textContent, width), doc = pre.ownerDocument;
    if (!w.breaks.length) return w.rows;
    var walker = doc.createTreeWalker(pre, 4 /* NodeFilter.SHOW_TEXT */), node, pos = 0, b = 0, todo = [];
    while (b < w.breaks.length && (node = walker.nextNode())) {
      var end = pos + node.data.length;
      for (; b < w.breaks.length && w.breaks[b].at < end; b++)
        todo.push({ node: node, offset: w.breaks[b].at - pos, hang: w.breaks[b].hang });
      pos = end;
    }
    // Last first, so the offsets of earlier breaks in the same text node
    // still hold after a split.
    for (var t = todo.length - 1; t >= 0; t--) {
      var next = todo[t].offset ? todo[t].node.splitText(todo[t].offset) : todo[t].node;
      var br = doc.createElement('span');
      br.className = 'wrap-br';
      next.parentNode.insertBefore(br, next);
      if (todo[t].hang) {
        var box = doc.createElement('span');
        box.className = 'ind pad wrap-hang';
        box.style.setProperty('--c', 0);
        box.style.width = todo[t].hang + 'ch';
        next.parentNode.insertBefore(box, next);
      }
    }
    return w.rows;
  }

  global.evPretty = {
    format: format,
    indentUnit: indentUnit,
    lineInfo: lineInfo,
    decorate: decorate,
    wrapBreaks: wrapBreaks,
    wrap: wrap,
    unwrap: unwrap,
    foldRanges: foldRanges,
    escText: escText,
    prettyJson: prettyJson,
    prettyXml: prettyXml,
    kindOf: kindOf,
    // A chunk this large (one huge line) is shown without colours:
    // highlight.js would hold up the viewer for seconds.
    HIGHLIGHT_LIMIT: 500000
  };
})(window);
