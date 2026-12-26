// Formatting for the data viewer (data/loader.html): JSON and XML are
// re-indented, YAML and diffs are shown as written. Plain functions on
// strings, no DOM output, so they can be tested outside the viewer.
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

  // ---- Diffs and patches -----------------------------------------------
  // The three formats of diff(1) and git: unified (diff -u, git diff,
  // git format-patch, also several patches in one mailbox), context
  // (diff -c) and normal (plain diff). Lines are classified by where they
  // stand, not by their first character alone: every hunk header says how
  // many lines its body has, so a commit message's "- item", a mail
  // signature "-- " or a quoted "> " line is never taken for a change.
  var HUNK = /^@@ -\d+(?:,(\d+))? \+\d+(?:,(\d+))? @@/;
  var CTX_OLD = /^\*\*\* (\d+)(?:,(\d+))? \*\*\*\*$/;
  var CTX_NEW = /^--- (\d+)(?:,(\d+))? ----$/;
  var NORMAL = /^(\d+)(?:,(\d+))?([acd])(\d+)(?:,(\d+))?$/;
  var FILE_HEADER = new RegExp('^(?:diff |index [0-9a-f]|Index: |={67}$|(?:new|deleted) file mode |' +
    'old mode |new mode |similarity index |dissimilarity index |rename (?:from|to) |copy (?:from|to) |' +
    'Binary files |GIT binary patch$|Only in |Files .* differ$|Common subdirectories: )');
  var MAIL_FROM = /^From [0-9a-f]{40} /;
  var DIFF_START = /^(?:diff |Index: |From [0-9a-f]{40} |--- \S|\*\*\* \S|\d+(?:,\d+)?[acd]\d+(?:,\d+)?\r?\n)/;

  // Lines a range "a,b" (or "a") covers; a context diff writes "0" for
  // an empty side.
  function rangeLines(a, b) {
    return b === undefined ? (+a === 0 ? 0 : 1) : +b - +a + 1;
  }

  // One kind per line: '' plain (commit message, anything else), 'ctx'
  // (a hunk's context), 'add', 'del', 'note' ("\ No newline at end of file"),
  // 'hunk', 'file' (file headers), 'hdr' / 'subject' (mail headers),
  // 'sep' (the "---" before a diffstat or between a normal diff's
  // sides, the "***************" between context hunks), 'stat'
  // (diffstat lines), 'sig' ("-- " and the signature after it).
  function diffKinds(lines) {
    var kinds = [], state = 'text';
    var old = 0, add = 0;                    // unified hunk: lines to come
    var cOld = 0, cFresh = false, cNew = 0;  // context hunk: its two sides
    var nOld = 0, nSep = false, nNew = 0;    // normal hunk: <, ---, >
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i], c = l.charAt(0), k = '';
      if (c === '\\' && (old || add || cOld || cNew || nOld || nNew || nSep)) { kinds.push('note'); continue; }
      if (old > 0 || add > 0) {
        if (c === '-' && old > 0) { k = 'del'; old--; }
        else if (c === '+' && add > 0) { k = 'add'; add--; }
        else if ((c === ' ' || l === '') && old > 0 && add > 0) { k = 'ctx'; old--; add--; }
        else old = add = 0;  // a hunk cut short: read the line afresh
        if (k) { kinds.push(k); continue; }
      }
      // A context hunk's old side is left out when it only adds lines,
      // its new side when it only removes them.
      if (cOld > 0) {
        if (cFresh && CTX_NEW.test(l)) cOld = 0;
        else if (/^[-!] /.test(l) || /^  /.test(l) || l === '' || l === ' ') {
          kinds.push(c === '-' || c === '!' ? 'del' : 'ctx');
          cOld--; cFresh = false;
          continue;
        } else cOld = 0;
      }
      if (cNew > 0) {
        if (/^[+!] /.test(l) || /^  /.test(l) || l === '' || l === ' ') {
          kinds.push(c === '+' || c === '!' ? 'add' : 'ctx');
          cNew--;
          continue;
        }
        cNew = 0;
      }
      if (nOld > 0) {
        if (/^<(?:[ \t]|$)/.test(l)) { kinds.push('del'); nOld--; continue; }
        nOld = 0; nSep = false;
      }
      if (nSep) {
        nSep = false;
        if (l === '---') { kinds.push('sep'); continue; }
        nNew = 0;
      }
      if (nNew > 0) {
        if (/^>(?:[ \t]|$)/.test(l)) { kinds.push('add'); nNew--; continue; }
        nNew = 0;
      }
      var m;
      if ((m = HUNK.exec(l))) {
        old = m[1] === undefined ? 1 : +m[1];
        add = m[2] === undefined ? 1 : +m[2];
        state = 'diff';
        k = 'hunk';
      } else if ((m = CTX_OLD.exec(l)) && state !== 'mail' && state !== 'message') {
        cOld = rangeLines(m[1], m[2]);
        cFresh = true;
        state = 'diff';
        k = 'hunk';
      } else if ((m = CTX_NEW.exec(l)) && state === 'diff') {
        cNew = rangeLines(m[1], m[2]);
        k = 'hunk';
      } else if (l === '***************' && state === 'diff') {
        k = 'sep';
      } else if ((m = NORMAL.exec(l)) && (state === 'text' || state === 'diff')) {
        // "a,bcc,d": lines a..b of the old file changed into c..d; "a"
        // adds after line a, "d" deletes (the other side's number is
        // only a position).
        nOld = m[3] === 'a' ? 0 : rangeLines(m[1], m[2]);
        nSep = m[3] === 'c';
        nNew = m[3] === 'd' ? 0 : rangeLines(m[4], m[5]);
        state = 'diff';
        k = 'hunk';
      } else if (c === '\\' && state === 'diff') {
        // "\ No newline at end of file" after a hunk's last line
        k = 'note';
      } else if (MAIL_FROM.test(l)) {
        state = 'mail';
        k = 'hdr';
      } else if (state === 'mail' && (/^[A-Za-z][\w-]*: /.test(l) || /^[ \t]\S/.test(l))) {
        k = /^Subject: /.test(l) || (/^[ \t]/.test(l) && kinds[i - 1] === 'subject') ? 'subject' : 'hdr';
      } else if (FILE_HEADER.test(l)) {
        state = 'diff';
        k = 'file';
      } else if ((/^--- /.test(l) && /^\+\+\+ /.test(lines[i + 1] || '')) ||
                 (/^\*\*\* \S/.test(l) && /^--- \S/.test(lines[i + 1] || '') && !CTX_NEW.test(lines[i + 1]))) {
        // A unified (---, +++) or context (***, ---) pair of file names
        kinds.push('file', 'file');
        i++;
        state = 'diff';
        continue;
      } else if (l === '-- ' && state !== 'text') {
        state = 'sig';
        k = 'sig';
      } else if (state === 'sig') {
        k = 'sig';
      } else if (state === 'mail' || state === 'message') {
        // Mail headers end at the first blank line; the message runs to
        // the "---" line git puts before the diffstat.
        state = l === '---' ? 'stat' : 'message';
        k = l === '---' ? 'sep' : '';
      } else if (state === 'stat' && /^ \S.* \| +(?:\d+ ?[+-]*|Bin\b.*)$/.test(l)) {
        k = 'stat';
      } else if (state === 'stat' && /^ (?:(?:create|delete) mode \d+ |mode change \d+ => \d+ |rename |copy )\S/.test(l)) {
        k = 'statmode';
      }
      kinds.push(k);
    }
    return kinds;
  }

  var DIFF_CLASS = { add: 'dl d-add', del: 'dl d-del', note: 'd-note', hunk: 'dl d-hunk', file: 'd-file',
                     subject: 'd-subject', sep: 'd-note', sig: 'd-note' };

  // File headers: what comes before a path, the path(s), what follows.
  // A pattern's groups alternate text and path, starting with text.
  var FILE_PATHS = [
    /^(diff(?: +-\S+)* +)(.*)()$/,                       // diff --git a/x b/x, diff -ru a/x b/x
    /^(--- |\+\+\+ |\*\*\* )([^\t]*)(.*)$/,              // --- a/x<TAB>date
    /^((?:rename|copy) (?:from|to) |Index: )(.*)()$/,
    /^(Only in )(.*?)(: )(.*)()$/,
    /^((?:Binary )?[Ff]iles )(.*?)( and )(.*?)( differ)$/,
    /^(Common subdirectories: )(.*?)( and )(.*)()$/
  ];
  // File headers with no path: object names, modes, similarity.
  var FILE_META = /^(?:index |(?:old|new|deleted|new file) mode |(?:new|deleted) file mode |(?:dis)?similarity index |GIT binary patch$|={67}$)/;

  // Text and paths of a line by one of FILE_PATHS, or null.
  function withPaths(l, patterns, outer) {
    for (var p = 0; p < patterns.length; p++) {
      var m = patterns[p].exec(l);
      if (!m) continue;
      var html = '';
      for (var g = 1; g < m.length; g++)
        html += g % 2 ? escText(m[g] || '') : '<span class="d-path">' + escText(m[g] || '') + '</span>';
      return '<span class="' + outer + '">' + html + '</span>';
    }
    return null;
  }

  // Diffstat path of " path | 12 ++--" and of " create mode 100644 path"
  var STAT_MODE = [/^( (?:(?:create|delete) mode \d+|mode change \d+ => \d+|rename|copy) )(.*?)( \(\d+%\))?$/];

  // The file a diffstat line's path names: the first of `files` after
  // line `after` (the patch the diffstat belongs to) with that path, else
  // any; -1 if none. git shortens long paths to ".../tail" and writes
  // renames as "dir/{old => new}.c" or "old => new".
  function statFile(path, files, after) {
    var p = path.trim(), m = /^(.*)\{(.*) => (.*)\}(.*)$/.exec(p);
    if (m) p = (m[1] + m[3] + m[4]).replace(/\/\//g, '/');
    else if ((m = /^.* => (.*)$/.exec(p))) p = m[1];
    var tail = /^\.\.\.\//.test(p) ? p.slice(4) : null;
    var fits = function (f) {
      return tail ? f.path === tail || f.path.slice(-tail.length - 1) === '/' + tail : f.path === p;
    };
    var any = -1;
    for (var i = 0; i < files.length; i++) {
      if (!fits(files[i])) continue;
      if (files[i].line > after) return i;
      if (any < 0) any = i;
    }
    return any;
  }

  // ---- Diff layout ------------------------------------------------------
  // Where each line of a diff stands, beyond its kind: the file it belongs
  // to (an index into files, -1 before the first), the hunk (-1 outside
  // hunk bodies), the side of a hunk body line ('old', 'new', or 'both'
  // for unified context), and the width of its marker column (1 in
  // unified diffs, "+x"; 2 in context and normal ones, "+ x", "> x").
  // files: path (the new name; '' when the diff names none), header line,
  // and the numbers of added and removed lines.
  var NEW_FILE = /^(?:diff |Index: |Only in |(?:Binary )?[Ff]iles .* differ$)/;

  function diffLayout(lines, kinds) {
    var file = [], hunk = [], side = [], mark = [], files = [];
    var f = -1, h = -1, w = 1, ctxSide = 'both', m;
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i], k = kinds[i];
      if (k === 'file') {
        if ((kinds[i - 1] !== 'file' || NEW_FILE.test(l)) && !/^Common subdirectories: /.test(l)) {
          files.push({ path: '', line: i, adds: 0, dels: 0 });
          f = files.length - 1;
        }
        var F = files[f];
        if (F) {
          // git names files a/x and b/x; other diffs give real folders.
          if ((m = /^diff --git (?:"?a\/)?.*? "?b\/(.*?)"?$/.exec(l))) { F.path = m[1]; F.git = true; }
          else if ((m = /^(?:\+\+\+|---|\*\*\*) ([^\t]+)/.exec(l)) && m[1] !== '/dev/null')
            F.path = F.git ? m[1].replace(/^[ab]\//, '') : m[1];
          else if ((m = /^(?:Index:|rename to|copy to) (.+)$/.exec(l))) F.path = m[1];
          else if ((m = /^Only in (.*?): (.*)$/.exec(l))) F.path = m[1].replace(/\/$/, '') + '/' + m[2];
          else if ((m = /^(?:Binary )?[Ff]iles .*? and (.*) differ$/.exec(l))) F.path = m[1];
          else if (!F.path && (m = /^diff(?: +-\S+)* +\S+ +(.+)$/.exec(l))) F.path = m[1];
        }
      } else if (k === 'hdr' && MAIL_FROM.test(l)) {
        f = -1;
      } else if (k === 'hunk') {
        if (CTX_NEW.test(l)) ctxSide = 'new';
        else {
          h++;
          w = l.charAt(0) === '@' ? 1 : 2;
          ctxSide = CTX_OLD.test(l) ? 'old' : 'both';
        }
      }
      var body = k === 'add' || k === 'del' || k === 'ctx';
      file.push(f);
      hunk.push(body ? h : -1);
      side.push(k === 'add' ? 'new' : k === 'del' ? 'old' : k === 'ctx' ? ctxSide : '');
      mark.push(w);
      if (f >= 0 && k === 'add') files[f].adds++;
      if (f >= 0 && k === 'del') files[f].dels++;
    }
    return { file: file, hunk: hunk, side: side, mark: mark, files: files };
  }

  // A diff in chunks of at most CHUNK_LINES lines that never mix files:
  // every file's header lines are a chunk of their own ("head"), followed
  // by its body; mail headers and anything before the first file are
  // chunks of no file. The viewer collapses a file by hiding its body.
  function diffChunks(lines, kinds, layout) {
    var chunks = [], start = 0;
    function cut(end) {
      if (end <= start) return;
      var head = kinds[start] === 'file' && layout.file[start] >= 0;
      chunks.push({
        text: lines.slice(start, end).join('\n') + '\n', lines: end - start,
        kinds: kinds.slice(start, end), hunks: layout.hunk.slice(start, end),
        sides: layout.side.slice(start, end), marks: layout.mark.slice(start, end),
        file: layout.file[start], head: head
      });
      start = end;
    }
    for (var i = 1; i < lines.length; i++) {
      var startsFile = layout.file[i] !== layout.file[i - 1] ||
        (kinds[i] === 'file' && layout.files[layout.file[i]] && layout.files[layout.file[i]].line === i);
      var endsHead = kinds[i - 1] === 'file' && kinds[i] !== 'file';
      if (startsFile || endsHead || i - start >= CHUNK_LINES) cut(i);
    }
    cut(lines.length);
    return chunks;
  }

  // ---- Changes within a line --------------------------------------------
  // Words, runs of white space, single other characters.
  function diffTokens(s) { return s.match(/\w+|\s+|[^\w\s]/g) || []; }

  // The parts of two lines that differ, as [start, end) character ranges
  // of each, by the longest common subsequence of their tokens; null when
  // the lines have too little in common for word marks to help (the
  // whole line's tint says it all then).
  function changedRanges(a, b) {
    var ta = diffTokens(a), tb = diffTokens(b), n = ta.length, m = tb.length;
    if (!n || !m || n * m > 250000) return null;
    var dp = new Uint16Array((n + 1) * (m + 1)), W = m + 1, i, j;
    for (i = n - 1; i >= 0; i--)
      for (j = m - 1; j >= 0; j--)
        dp[i * W + j] = ta[i] === tb[j] ? dp[(i + 1) * W + j + 1] + 1 : Math.max(dp[(i + 1) * W + j], dp[i * W + j + 1]);
    var keepA = [], keepB = [], same = 0;
    for (i = 0, j = 0; i < n && j < m;) {
      if (ta[i] === tb[j]) { keepA[i] = keepB[j] = true; same += ta[i].length; i++; j++; }
      else if (dp[(i + 1) * W + j] >= dp[i * W + j + 1]) i++;
      else j++;
    }
    // Mostly different lines: no word marks. Identical ones (white space
    // aside, which the tokens keep): nothing to mark either.
    if (same * 2 < Math.max(a.length, b.length) || (same === a.length && same === b.length)) return null;
    function ranges(tokens, keep) {
      var out = [], pos = 0;
      for (var t = 0; t < tokens.length; t++) {
        var end = pos + tokens[t].length;
        if (!keep[t]) {
          var last = out[out.length - 1];
          if (last && last[1] === pos) last[1] = end; else out.push([pos, end]);
        }
        pos = end;
      }
      return out;
    }
    return [ranges(ta, keepA), ranges(tb, keepB)];
  }

  // Wraps the characters in `ranges` of a line's markup (escaped text
  // and spans) in "d-word" spans, closing and reopening them around the
  // markup's own tags so the spans nest.
  function markRanges(html, ranges) {
    if (!ranges || !ranges.length) return html;
    var out = '', pos = 0, r = 0, inWord = false, re = /<[^>]*>|&[^;]*;|[^<&]/g, t;
    while ((t = re.exec(html))) {
      var tok = t[0];
      if (tok.charAt(0) === '<') {
        out += inWord ? '</span>' + tok + '<span class="d-word">' : tok;
        continue;
      }
      while (r < ranges.length && pos >= ranges[r][1]) r++;
      var want = r < ranges.length && pos >= ranges[r][0];
      if (want !== inWord) { out += want ? '<span class="d-word">' : '</span>'; inWord = want; }
      out += tok;
      pos++;
    }
    return out + (inWord ? '</span>' : '');
  }

  // Splits highlighted markup at its line breaks into one piece per line,
  // closing the spans open at a break and reopening them on the next line.
  function splitLines(html) {
    var lines = [], cur = '', open = [], re = /<span[^>]*>|<\/span>|\n|[^<\n]+|</g, t;
    while ((t = re.exec(html))) {
      var tok = t[0];
      if (tok === '\n') {
        lines.push(cur + new Array(open.length + 1).join('</span>'));
        cur = open.join('');
      } else {
        if (tok.indexOf('<span') === 0) open.push(tok);
        else if (tok === '</span>') open.pop();
        cur += tok;
      }
    }
    lines.push(cur + new Array(open.length + 1).join('</span>'));
    return lines;
  }

  // The markup of one chunk of a diff (pretty.js stays free of the DOM and
  // of highlight.js: `highlight(code, path)` gives highlighted markup of a
  // file's lines, or null). Code lines are highlighted per hunk and side,
  // so a token running over lines keeps its colour; changed words of a
  // removed line and the added line that replaces it are marked. Only
  // spans around escaped text: the view's text stays the file's.
  function diffHtml(text, kinds, chunk, highlight, path) {
    var lines = text.replace(/\n$/, '').split('\n'), out = [], code = [];
    chunk = chunk || {};
    var hunks = chunk.hunks || [], sides = chunk.sides || [], marks = chunk.marks || [];
    // Code of each line (after its marker), escaped or highlighted
    for (var i = 0; i < lines.length; i++)
      code[i] = hunks[i] >= 0 ? escText(lines[i].slice(marks[i])) : null;
    if (highlight && path) {
      var groups = {};
      for (i = 0; i < lines.length; i++) {
        if (!(hunks[i] >= 0)) continue;
        var g = groups[hunks[i]] || (groups[hunks[i]] = { old: [], new: [] });
        if (sides[i] !== 'new') g.old.push(i);
        if (sides[i] !== 'old') g.new.push(i);
      }
      for (var h in groups) {
        ['old', 'new'].forEach(function (s) {
          var idx = groups[h][s];
          if (!idx.length) return;
          var html = highlight(idx.map(function (n) { return lines[n].slice(marks[n]); }).join('\n'), path);
          if (html === null) return;
          var parts = splitLines(html);
          idx.forEach(function (n, q) {
            // Context of a unified hunk is on both sides: the new one shows.
            if (s === 'new' || sides[n] !== 'both') code[n] = parts[q];
          });
        });
      }
    }
    // Pairs of a removed and an added line: runs of removed lines followed
    // by as many added ones (unified, normal "c", context "!" blocks in
    // order).
    var words = {};
    function pair(dels, adds) {
      for (var q = 0; q < Math.min(dels.length, adds.length); q++) {
        var a = dels[q], b = adds[q], r = changedRanges(lines[a].slice(marks[a]), lines[b].slice(marks[b]));
        if (r) { words[a] = r[0]; words[b] = r[1]; }
      }
    }
    var dels = [], k;
    for (i = 0; i < lines.length; i++) {
      k = kinds[i];
      if (marks[i] === 2 && lines[i].charAt(0) === '!') continue;  // context "!" lines: below
      if (k === 'del') dels.push(i);
      else if (k === 'add') {
        var adds = [];
        while (i < lines.length && kinds[i] === 'add' && lines[i].charAt(0) !== '!') adds.push(i++);
        i--;
        pair(dels, adds);
        dels = [];
      } else if (k !== 'note' && k !== 'sep') dels = [];
    }
    var blocks = {};
    for (i = 0; i < lines.length; i++) {
      if (!(hunks[i] >= 0) || marks[i] !== 2 || lines[i].charAt(0) !== '!') continue;
      var B = blocks[hunks[i]] || (blocks[hunks[i]] = { old: [], new: [] }), list = B[sides[i]];
      if (!list.length || list[list.length - 1].end !== i) list.push({ lines: [], end: i });
      list[list.length - 1].lines.push(i);
      list[list.length - 1].end = i + 1;
    }
    for (var hb in blocks)
      for (var c = 0; c < Math.min(blocks[hb].old.length, blocks[hb].new.length); c++)
        pair(blocks[hb].old[c].lines, blocks[hb].new[c].lines);

    for (i = 0; i < lines.length; i++) {
      var l = lines[i], m;
      k = kinds[i] || '';
      if (code[i] !== null) {
        var body = escText(l.slice(0, marks[i])) + markRanges(code[i], words[i]);
        out.push(DIFF_CLASS[k] ? '<span class="' + DIFF_CLASS[k] + '">' + body + '</span>' : body);
      } else if ((k === 'hdr' || k === 'subject') && (m = /^([A-Za-z][\w-]*:|From(?= ))(.*)$/.exec(l))) {
        // A header's name, then its value (the subject's in bold)
        out.push('<span class="d-key">' + escText(m[1]) + '</span>' +
                 (k === 'subject' ? '<span class="d-subject">' + escText(m[2]) + '</span>' : escText(m[2])));
      } else if (k === 'hunk') {
        // The line range in colour; a unified hunk's function name after it
        m = /^(@@[^@]*@@)(.*)$/.exec(l) || [l, l, ''];
        out.push('<span class="dl d-hunk"><span class="d-range">' + escText(m[1]) + '</span>' + escText(m[2]) + '</span>');
      } else if (k === 'stat' && (m = /^( )(.*?)( +\| +)(.*)$/.exec(l))) {
        var n = /^(\d* ?)(\+*)(-*)$/.exec(m[4]);
        out.push(m[1] + '<span class="d-path d-jump" title="Go to this file">' + escText(m[2]) + '</span>' + escText(m[3]) +
                 (n ? escText(n[1]) + (n[2] ? '<span class="d-plus">' + n[2] + '</span>' : '') +
                      (n[3] ? '<span class="d-minus">' + n[3] + '</span>' : '') : escText(m[4])));
      } else if (k === 'statmode' && (m = withPaths(l, STAT_MODE, 'd-statmode'))) {
        out.push(m);
      } else if (k === 'file' && FILE_META.test(l)) {
        out.push('<span class="d-meta">' + escText(l) + '</span>');
      } else if (k === 'file' && (m = withPaths(l, FILE_PATHS, 'd-file'))) {
        out.push(m);
      } else if (DIFF_CLASS[k]) {
        out.push('<span class="' + DIFF_CLASS[k] + '">' + escText(l) + '</span>');
      } else {
        out.push(escText(l));
      }
    }
    return out.join('\n') + '\n';
  }

  // ---- Windows INI highlighting ----------------------------------------
  // highlight.js's "ini" grammar is TOML's: a key is [A-Za-z0-9_-] parts
  // joined by dots, so "user@host.example=1" or "host:22:ssh=..." got
  // only a part coloured, and numbers and on/off/yes/no were coloured
  // anywhere inside a value ("agent-runner-on-x", "%20255%20"). In a
  // Windows INI file a key is everything before the first "=", and a
  // value is text: coloured as a number or a literal only as a whole,
  // and its quoted parts as strings. ; and # start a comment only at
  // the start of a line. TOML keeps highlight.js's grammar, which knows
  // its typed values and multi-line strings.
  var LANGUAGE = { ini: 'ev-ini', toml: 'ini', properties: 'properties' };
  function iniGrammar() {
    return {
      name: 'INI (Windows)',
      case_insensitive: true,
      contains: [
        { className: 'comment', begin: /(?<=^[ \t]*)[;#]/, end: /$/, relevance: 0 },
        { className: 'section', begin: /(?<=^[ \t]*)\[[^\]\n]*\]/, relevance: 0 },
        { className: 'attr', begin: /(?<=^[ \t]*)[^\s=;#\[][^=\n]*?(?=[ \t]*=)/, relevance: 0 },
        { begin: /=/, end: /$/, relevance: 0, contains: [
          { className: 'string', begin: /"/, end: /"|$/, relevance: 0 },
          { className: 'number', begin: /(?<==[ \t]*)[-+]?(?:0x[0-9a-f]+|\d+(?:\.\d+)?)(?=[ \t]*$)/, relevance: 0 },
          { className: 'literal', begin: /(?<==[ \t]*)(?:true|false|yes|no|on|off)(?=[ \t]*$)/, relevance: 0 }
        ] }
      ]
    };
  }
  if (global.hljs && !global.hljs.getLanguage('ev-ini')) global.hljs.registerLanguage('ev-ini', iniGrammar);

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
    if (ext === 'diff' || ext === 'patch') return 'diff';
    // JSON Lines: one JSON value per line, shown as written.
    if (ext === 'jsonl' || ext === 'ndjson') return 'jsonl';
    // INI and TOML; Java properties and .env files, key=value with #
    // comments.
    if (ext === 'ini') return 'ini';
    if (ext === 'toml') return 'toml';
    if (ext === 'properties' || ext === 'env') return 'properties';
    if (DIFF_START.test(text)) return 'diff';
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
    if ((kind === 'xml' || kind === 'xml-source') && !global.evCharset.bomEncoding(bytes)) label = xmlDeclaredEncoding(bytes) || label;
    return new TextDecoder(label).decode(bytes);
  }

  function format(bytes, fileName, detectCharset) {
    // The extension decides; only an unknown one needs the text to guess.
    var guess = kindOf(fileName, String.fromCharCode.apply(null, bytes.subarray(0, 64)));
    var text = decode(bytes, guess, detectCharset);
    var view = formatText(text, kindOf(fileName, text));
    // The file's line break, for Copy's plain text: the view as shown
    // (re-indented JSON and XML too), with the line breaks of the file.
    var lineBreak = /\r\n|\n|\r/.exec(text);
    view.lineBreak = lineBreak ? lineBreak[0] : '\n';
    return view;
  }

  // ---- Any other file (PlainProcessor) --------------------------------
  // A file of a type no viewer knows: its text as written, without
  // colours or folding, or a hex dump when it is not text. The bar can
  // choose otherwise: `choice` is { mode, encoding, breaks }, each empty
  // for what is detected.
  var BREAKS = { crlf: '\r\n', lf: '\n', cr: '\r' };

  // UTF-16 without a BOM: text of mostly Latin letters has a zero in every
  // other byte. Returns the encoding, or null.
  function bareUtf16(sample) {
    var even = 0, odd = 0, half = sample.length >> 1;
    if (half < 2) return null;
    for (var i = 0; i + 1 < sample.length; i += 2) {
      if (!sample[i]) even++;
      if (!sample[i + 1]) odd++;
    }
    if (odd > half * 0.4 && even < half * 0.02) return 'utf-16le';
    if (even > half * 0.4 && odd < half * 0.02) return 'utf-16be';
    return null;
  }
  function isBinary(sample) {
    var control = 0;
    for (var i = 0; i < sample.length; i++) {
      var b = sample[i];
      if (!b) return true;
      if (b < 32 && !(b >= 8 && b <= 13) && b !== 27) control++;
    }
    return control * 20 > sample.length;
  }
  // Without the last, possibly cut line (and character) of a file of which
  // only the start was read.
  function wholeLines(bytes, encoding) {
    var wide = /^utf-16/i.test(encoding || ''), from = bytes.length - 1;
    for (var i = from; i >= 0; i--) {
      if (bytes[i] !== 10) continue;
      if (!wide) return bytes.subarray(0, i + 1);
      if (/be$/i.test(encoding) ? i % 2 === 1 && !bytes[i - 1] : i % 2 === 0 && bytes[i + 1] === 0)
        return bytes.subarray(0, i % 2 ? i + 1 : i + 2);
    }
    if (wide) return bytes.subarray(0, bytes.length & ~1);
    while (from > 0 && (bytes[from] & 0xC0) === 0x80) from--;  // one long line: the last character off
    return bytes.subarray(0, bytes[from] >= 0xC0 ? from : bytes.length);
  }
  function hexLines(bytes) {
    var lines = [], hex = [];
    for (var h = 0; h < 256; h++) hex.push((h < 16 ? '0' : '') + h.toString(16).toUpperCase());
    for (var at = 0; at < bytes.length; at += 16) {
      var line = ('0000000' + at.toString(16).toUpperCase()).slice(-8) + ' ', chars = '';
      for (var i = 0; i < 16; i++) {
        if (i % 8 === 0) line += ' ';
        if (at + i >= bytes.length) { line += '   '; continue; }
        var b = bytes[at + i];
        line += hex[b] + ' ';
        chars += b >= 32 && b < 127 ? String.fromCharCode(b) : '.';
      }
      lines.push(line + ' ' + chars);
    }
    return lines;
  }
  // The dump's columns apart: offset, bytes, characters. Spaces are marked
  // (data.css, "ws") among the characters alone: decorate() would mark the
  // gaps between the columns and the bytes too.
  function hexHtml(text) {
    return text.replace(/^(.{8})(.{52})(.*)$/gm, function (line, offset, hex, chars) {
      return '<span class="h-off">' + offset + '</span>' + hex + '<span class="h-chr">' +
             escText(chars).replace(/ +/g, '<span class="w sp">$&</span>') + '</span>';
    });
  }
  function sizeText(n) {
    return n < 1024 ? n + ' bytes' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' :
           n < 1073741824 ? (n / 1048576).toFixed(1) + ' MB' : (n / 1073741824).toFixed(1) + ' GB';
  }
  // The line breaks of a text by kind, as "CRLF", or "CRLF 12, LF 3".
  function breaksText(text) {
    var n = { CRLF: 0, LF: 0, CR: 0 }, re = /\r\n|\n|\r/g, m;
    while ((m = re.exec(text))) n[m[0] === '\n' ? 'LF' : m[0] === '\r' ? 'CR' : 'CRLF']++;
    var found = Object.keys(n).filter(function (k) { return n[k]; });
    return found.length > 1 ? found.map(function (k) { return k + ' ' + n[k]; }).join(', ') : found[0] || 'no line break';
  }
  // `size`: the whole file's, of which `bytes` may be the start only.
  // The view says what it is: `mode` ("text" or "hex") and `info`, and
  // `raw` is the text as decoded, for Copy; `cut` that it is not the whole file.
  function formatPlain(bytes, size, detectCharset, choice) {
    choice = choice || {};
    if (!bytes.length) return { language: 'none', chunks: [], numbered: false, lineBreak: '\n', mode: 'text', info: '', error: 'The file is empty.' };
    var sample = bytes.subarray(0, 65536), cut = bytes.length < size, view;
    var encoding = global.evCharset.bomEncoding(bytes) || bareUtf16(sample);
    if ((choice.mode || (!encoding && isBinary(sample) ? 'hex' : 'text')) === 'hex') {
      view = { language: 'hex', chunks: chunk(hexLines(bytes)), numbered: false, lineBreak: '\r\n', mode: 'hex', cut: cut,
               columns: 76, info: sizeText(size) };
      if (cut) view.error = 'Only the first ' + sizeText(bytes.length) + ' of ' + sizeText(size) + ' are shown.';
      return view;
    }
    encoding = choice.encoding || encoding;
    var shown = cut ? wholeLines(bytes, encoding) : bytes;
    encoding = encoding || detectCharset(shown);
    var raw = new TextDecoder(encoding).decode(shown), text;
    var chosen = BREAKS[choice.breaks], first = /\r\n|\n|\r/.exec(raw);
    if (!chosen) text = raw.replace(/\r\n?/g, '\n');
    // Only the chosen break ends a line; the other characters stay in it,
    // as the symbols for them, since a page would break the line there.
    else text = raw.split(chosen).map(function (line) {
      return line.replace(/\r/g, '\u240D').replace(/\n/g, '\u240A');
    }).join('\n');
    var lines = text.replace(/\n$/, '').split('\n');
    view = { language: 'none', chunks: chunk(lines), numbered: true, folds: lines.map(function () { return -1; }),
             mode: 'text', cut: cut, raw: raw, lineBreak: chosen || (first ? first[0] : '\n'),
             info: encoding + (choice.encoding ? ' (chosen)' : ' (detected)') + ' \u00B7 ' + breaksText(raw) + ' \u00B7 ' + sizeText(size) };
    if (cut) view.error = 'Only the first ' + sizeText(shown.length) + ' of ' + sizeText(size) + ' are shown.';
    else asWritten(view, text);
    return view;
  }

  // The bar above such a file. Its path (an internet shortcut's target,
  // which nothing else on the page names) is a link that opens the file's
  // menu, as a link to such a file in a document does: `openMenu`; the
  // plugin knows the file itself. Then Text or Hex, the encoding and the
  // line breaks: `choose` gets { mode, encoding, breaks } and returns the
  // view, whose `mode` and `info` the bar shows. The bar stays in view: the
  // page starts below it, however many rows it takes.
  function fileBar(bar, path, openMenu, choose) {
    var doc = bar.ownerDocument, choice = { mode: '', encoding: '', breaks: '' };
    function add(parent, tag, cls, text) {
      var e = doc.createElement(tag);
      if (cls) e.className = cls;
      e.textContent = text;
      parent.appendChild(e);
      return e;
    }
    function apply() {
      var view = choose(choice);
      modes.forEach(function (b) { b.setAttribute('aria-pressed', String(b.value === view.mode)); });
      // Neither means anything to a hex dump.
      selects.forEach(function (s) { s.disabled = view.mode === 'hex'; });
      info.textContent = view.info;
    }
    // Shown without the controls that would put the name in another order.
    // No href: a click must never navigate.
    var file = add(bar, 'span', 'file', '');
    var link = add(file, 'a', 'path', path.replace(/[\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, ''));
    link.setAttribute('role', 'link');
    link.tabIndex = 0;
    link.title = 'Right-click for the file\'s menu';
    function menu(e) { e.preventDefault(); openMenu(); }
    link.addEventListener('click', menu);
    link.addEventListener('contextmenu', menu);
    link.addEventListener('keydown', function (e) { if (e.key === 'Enter') menu(e); });
    // The path as it is, through a copy event as in richcopy.js.
    var copy = add(file, 'button', 'copy-path', 'Copy path'), copyTimer = 0;
    copy.type = 'button';
    copy.title = 'Copy the full path of the file';
    // The text selected in the view stays selected.
    copy.addEventListener('mousedown', function (e) { e.preventDefault(); });
    copy.addEventListener('click', function () {
      var done = false;
      function onCopy(e) {
        e.stopImmediatePropagation();
        e.preventDefault();
        e.clipboardData.setData('text/plain', path);
        done = true;
      }
      doc.addEventListener('copy', onCopy, true);
      try { doc.execCommand('copy'); } finally { doc.removeEventListener('copy', onCopy, true); }
      copy.textContent = done ? 'Copied' : 'Copy failed';
      clearTimeout(copyTimer);
      copyTimer = setTimeout(function () { copy.textContent = 'Copy path'; }, 1800);
    });

    var group = add(bar, 'span', 'modes', '');
    var modes = [['text', 'Text'], ['hex', 'Hex']].map(function (m) {
      var b = add(group, 'button', '', m[1]);
      b.type = 'button';
      b.value = m[0];
      b.addEventListener('click', function () { choice.mode = m[0]; apply(); });
      return b;
    });
    function select(label, key, options) {
      var box = add(bar, 'label', '', label + ' '), s = add(box, 'select', '', '');
      [['', 'Auto']].concat(options).forEach(function (o) { add(s, 'option', '', o[1]).value = o[0]; });
      s.addEventListener('change', function () { choice[key] = s.value; apply(); });
      return s;
    }
    var selects = [
      select('Encoding', 'encoding', global.evCharset.CHOICES.map(function (e) { return [e, e]; })),
      select('Line breaks', 'breaks', [['crlf', 'CRLF (Windows)'], ['lf', 'LF (Unix)'], ['cr', 'CR (old Mac)']])
    ];
    var info = add(bar, 'span', 'info', '');
    bar.hidden = false;
    function reserve() { doc.documentElement.style.setProperty('--bar', bar.offsetHeight + 'px'); }
    apply();
    reserve();
    new ResizeObserver(reserve).observe(bar);
  }

  function formatText(text, kind) {
    text = text.replace(/\r\n?/g, '\n');
    // Chunks end in a line break of their own.
    var body = text.replace(/\n$/, '');
    if (kind === 'jsonl') {
      // Every line is checked; the first that does not parse is named.
      var jl = body.split('\n'), bad = 0, first = '';
      for (var n = 0; n < jl.length; n++) {
        if (!/\S/.test(jl[n])) continue;
        try { JSON.parse(jl[n]); } catch (e) { if (!bad++) first = 'line ' + (n + 1) + ': ' + e.message; }
      }
      var v = asWritten({ language: 'json', chunks: chunk(jl), numbered: true }, text);
      if (bad) v.error = (bad === 1 ? 'One line is' : bad + ' lines are') + ' not valid JSON; the first is ' + first;
      return v;
    }
    if (kind === 'ini' || kind === 'toml' || kind === 'properties') {
      var il = body.split('\n');
      return asWritten({ language: LANGUAGE[kind], chunks: chunk(il), numbered: true,
                         folds: kind === 'properties' ? undefined : sectionRanges(il) }, text);
    }
    if (kind === 'diff') {
      // Kinds and layout are read from the whole file (a hunk may
      // straddle a chunk); each chunk carries its lines' share.
      var lines = body.split('\n'), kinds = diffKinds(lines), layout = diffLayout(lines, kinds);
      return asWritten({ language: 'diff', chunks: diffChunks(lines, kinds, layout), numbered: true,
                         files: layout.files }, text);
    }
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

  // INI and TOML: a [section] (or [[table]]) folds up to the next one,
  // blank lines at its end excluded; within it, blocks by indentation
  // (multi-line TOML arrays and tables).
  function sectionRanges(lines) {
    var ends = foldRanges(lines), start = -1, last = -1;
    for (var i = 0; i <= lines.length; i++) {
      var header = i < lines.length && /^\s*\[/.test(lines[i]);
      if (header || i === lines.length) {
        if (start >= 0 && last > start) ends[start] = last;
        if (header) { start = i; last = i; }
      } else if (/\S/.test(lines[i])) {
        last = i;
      }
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
    formatPlain: formatPlain,
    hexHtml: hexHtml,
    fileBar: fileBar,
    indentUnit: indentUnit,
    lineInfo: lineInfo,
    decorate: decorate,
    wrapBreaks: wrapBreaks,
    wrap: wrap,
    unwrap: unwrap,
    foldRanges: foldRanges,
    sectionRanges: sectionRanges,
    escText: escText,
    diffKinds: diffKinds,
    diffHtml: diffHtml,
    diffLayout: diffLayout,
    changedRanges: changedRanges,
    splitLines: splitLines,
    markRanges: markRanges,
    prettyJson: prettyJson,
    prettyXml: prettyXml,
    kindOf: kindOf,
    // A chunk this large (one huge line) is shown without colours:
    // highlight.js would hold up the viewer for seconds.
    statFile: statFile,
    HIGHLIGHT_LIMIT: 500000
  };
})(window);
