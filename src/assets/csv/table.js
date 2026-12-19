// CSV viewer logic (csv/loader.html): decoding, parsing (PapaParse),
// column types and sorting. No DOM here, so it can be tested on its own;
// the loader builds the table.
//
// Cells are only ever shown with textContent: a CSV file cannot add
// markup or script to the page.
(function (global) {
  'use strict';

  // ---- Encoding ------------------------------------------------------
  // A BOM decides; otherwise text that is valid UTF-8 is UTF-8 (legacy
  // code pages almost never are by accident); otherwise the code page set
  // in [CSV] Encoding; otherwise the system's ANSI code page, as Excel
  // reads such a file (jschardet cannot tell Central from Western
  // European text apart), unless jschardet is sure of a script outside
  // the Latin ones (Cyrillic, Greek, Hebrew, East Asian); Windows-1252
  // when nothing else applies.
  var CHARDET_TO_LABEL = {
    'windows-1250': 'windows-1250', 'iso-8859-2': 'iso-8859-2', 'windows-1251': 'windows-1251',
    'windows-1252': 'windows-1252', 'iso-8859-1': 'windows-1252', 'iso-8859-15': 'iso-8859-15',
    'koi8-r': 'koi8-r', 'iso-8859-5': 'iso-8859-5', 'x-mac-cyrillic': 'x-mac-cyrillic',
    'ibm866': 'ibm866', 'windows-1253': 'windows-1253', 'iso-8859-7': 'iso-8859-7',
    'windows-1255': 'windows-1255', 'iso-8859-8': 'iso-8859-8', 'shift_jis': 'shift_jis',
    'euc-jp': 'euc-jp', 'gb2312': 'gbk', 'gb18030': 'gb18030', 'big5': 'big5', 'euc-kr': 'euc-kr',
    'utf-16le': 'utf-16le', 'utf-16be': 'utf-16be'
  };

  function bomEncoding(b) {
    if (b[0] === 0xEF && b[1] === 0xBB && b[2] === 0xBF) return 'utf-8';
    if (b[0] === 0xFF && b[1] === 0xFE) return 'utf-16le';
    if (b[0] === 0xFE && b[1] === 0xFF) return 'utf-16be';
    return null;
  }

  function detectEncoding(bytes, fallback, ansi) {
    var bom = bomEncoding(bytes);
    if (bom) return { encoding: bom, how: 'BOM' };
    try {
      new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      return { encoding: 'utf-8', how: 'valid UTF-8' };
    } catch (e) { /* not UTF-8 */ }
    if (fallback) {
      try { new TextDecoder(fallback); return { encoding: fallback, how: 'setting' }; }
      catch (e) { /* unknown label: detect */ }
    }
    if (global.jschardet) {
      // jschardet takes a binary string; 64 KB is plenty for a guess.
      var sample = bytes.subarray(0, 65536), bin = '';
      for (var i = 0; i < sample.length; i += 8192)
        bin += String.fromCharCode.apply(null, sample.subarray(i, i + 8192));
      var res = null;
      try { res = global.jschardet.detect(bin); } catch (e) { res = null; }
      var label = res && res.encoding && CHARDET_TO_LABEL[res.encoding.toLowerCase()];
      var latin = /^(windows-125[02]|iso-8859-(1|2|15))$/.test(label || '');
      if (label && !latin && res.confidence >= 0.9) return { encoding: label, how: 'detected' };
      if (!ansi && label && res.confidence >= 0.5) return { encoding: label, how: 'detected' };
    }
    if (ansi) return { encoding: ansi, how: 'system code page' };
    return { encoding: 'windows-1252', how: 'default' };
  }

  function decode(bytes, encoding) {
    return new TextDecoder(encoding).decode(bytes);
  }

  // ---- Parsing -------------------------------------------------------
  var DELIMITERS = [',', ';', '\t', '|'];

  // The delimiter that splits the first lines into the same number of
  // fields most consistently (quotes respected, via PapaParse's own
  // guesser over our candidates). Besides the rows, where each row stands
  // in the text (raw(i) gives it as written, for Copy) and the text's
  // line break.
  function parse(text, delimiter) {
    var rows = [], errors = [], starts = [], ends = [], used = '', from = 0;
    global.Papa.parse(text, {
      delimiter: delimiter || '',
      delimitersToGuess: DELIMITERS,
      skipEmptyLines: 'greedy',
      step: function (res) {
        // The cursor is just past the row's line break; blank lines
        // skipped before the row are in front of it.
        var at = text.slice(from, res.meta.cursor);
        var lead = /^(?:[ \t]*(?:\r\n|\n|\r))*/.exec(at)[0].length;
        var tail = /(?:\r\n|\n|\r)$/.exec(at);
        starts.push(from + lead);
        ends.push(res.meta.cursor - (tail ? tail[0].length : 0));
        from = res.meta.cursor;
        used = res.meta.delimiter;
        // A ragged last field or a stray quote is reported, the data is kept.
        res.errors.forEach(function (e) { e.row = rows.length; errors.push(e); });
        rows.push(res.data);
      }
    });
    var lineBreak = /\r\n|\n|\r/.exec(text);
    return {
      rows: rows, delimiter: used, errors: errors,
      lineBreak: lineBreak ? lineBreak[0] : '\r\n',
      raw: function (i) { return text.slice(starts[i], ends[i]); }
    };
  }

  // ---- Column types --------------------------------------------------
  // A column is numeric when every non-empty cell is a number in one
  // notation: 1234.5 / 1,234.5 (decimal point) or 1234,5 / 1 234,5 /
  // 1.234,5 (decimal comma). Dates d.m.yyyy (Czech and German) and ISO
  // yyyy-mm-dd sort chronologically. Anything else sorts as text, with
  // digit runs compared as numbers ("item 2" before "item 10").
  var NUM_POINT = /^[+-]?(?:\d{1,3}(?:,\d{3})+|\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/;
  var NUM_COMMA = /^[+-]?(?:\d{1,3}(?:[ .  ]\d{3})+|\d*)(?:,\d+)?$/;
  var DATE_DMY = /^(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{3,4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/;
  var DATE_ISO = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/;

  function stripUnit(s) {
    // "12 %", "1 234,50 Kč", "$12.50": a currency or percent sign does
    // not stop a column from being numeric.
    return s.replace(/^[$€£¥]\s?/, '').replace(/\s?(?:%|Kč|CZK|EUR|USD|€|\$)$/i, '');
  }

  function columnType(rows, col, from) {
    var point = true, comma = true, dmy = true, iso = true, any = false;
    for (var r = from; r < rows.length; r++) {
      var v = (rows[r][col] || '').trim();
      if (!v) continue;
      any = true;
      var n = stripUnit(v);
      if (point && !(NUM_POINT.test(n) && /\d/.test(n))) point = false;
      if (comma && !(NUM_COMMA.test(n) && /\d/.test(n))) comma = false;
      if (dmy && !DATE_DMY.test(v)) dmy = false;
      if (iso && !DATE_ISO.test(v)) iso = false;
      if (!point && !comma && !dmy && !iso) return 'text';
    }
    if (!any) return 'text';
    // Plain integers fit both notations; either reads them the same.
    if (point) return 'number';
    if (comma) return 'number-comma';
    if (dmy) return 'date-dmy';
    if (iso) return 'date-iso';
    return 'text';
  }

  function sortKey(type, v) {
    v = (v || '').trim();
    if (!v) return null;
    if (type === 'number') return parseFloat(stripUnit(v).replace(/,/g, ''));
    if (type === 'number-comma')
      return parseFloat(stripUnit(v).replace(/[ .  ]/g, '').replace(',', '.'));
    if (type === 'date-dmy') {
      var m = DATE_DMY.exec(v);
      return Date.UTC(+m[3], +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
    }
    return v; // ISO dates and text compare as strings
  }

  var collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

  // Row order (indexes into rows) sorted by `col`, ascending or not.
  // Empty cells always go last; equal keys keep the file's order.
  function sortOrder(rows, from, col, type, ascending) {
    var keyed = [];
    for (var r = from; r < rows.length; r++) keyed.push({ r: r, k: sortKey(type, rows[r][col]) });
    var text = type === 'text' || type === 'date-iso';
    keyed.sort(function (a, b) {
      if (a.k === null || b.k === null)
        return a.k === null ? (b.k === null ? a.r - b.r : 1) : -1;
      var c = text ? collator.compare(a.k, b.k) : a.k - b.k;
      if (!ascending) c = -c;
      return c || a.r - b.r;
    });
    return keyed.map(function (x) { return x.r; });
  }

  // ---- Column filters ----------------------------------------------
  // What a column's filter box understands, for a column of `type`:
  //   text      cells containing it (case ignored)
  //   =text     cells equal to it (case ignored); "=" alone: empty cells
  //   !text     cells not containing it; "!" alone: cells not empty
  //   !=text    cells not equal to it
  //   >x >=x <x <=x  cells above or below x, as numbers or dates in a
  //             numeric or date column, else as text sorts; empty cells
  //             never match
  // Several, separated by "|": a cell passes when it matches one of the
  // others (if there are any) and every one starting with "!". So
  // "=a|=b" keeps a and b, "!=a|!=b" keeps everything else. "\|" is a
  // "|" in a value, "\\" a backslash.
  // Returns a test for a cell's value, or null when the box is empty.
  function splitFilter(expr) {
    var parts = [], cur = '';
    for (var i = 0; i < expr.length; i++) {
      var ch = expr.charAt(i);
      if (ch === '\\' && (expr.charAt(i + 1) === '|' || expr.charAt(i + 1) === '\\')) cur += expr.charAt(++i);
      else if (ch === '|') { parts.push(cur); cur = ''; }
      else cur += ch;
    }
    parts.push(cur);
    return parts.map(function (t) { return t.trim(); }).filter(function (t) { return t; });
  }

  function lowerCell(v) { return (v || '').trim().toLowerCase(); }

  function oneFilter(expr, type) {
    var m = /^(>=|<=|>|<)\s*(.*)$/.exec(expr);
    if (m && m[2]) {
      var op = m[1], text = type === 'text' || type === 'date-iso';
      var bound = sortKey(type, m[2]);
      if (bound === null || (!text && isNaN(bound))) return function () { return false; };
      return function (v) {
        var k = sortKey(type, v);
        if (k === null || (!text && isNaN(k))) return false;
        var c = text ? collator.compare(k, bound) : k - bound;
        return op === '>' ? c > 0 : op === '<' ? c < 0 : op === '>=' ? c >= 0 : c <= 0;
      };
    }
    m = /^(!=|=|!)(.*)$/.exec(expr);
    var want = lowerCell(m ? m[2] : expr);
    switch (m ? m[1] : '') {
      case '=': return function (v) { return lowerCell(v) === want; };
      case '!=': return function (v) { return lowerCell(v) !== want; };
      case '!': return want ? function (v) { return lowerCell(v).indexOf(want) < 0; }
                            : function (v) { return lowerCell(v) !== ''; };
      default: return function (v) { return lowerCell(v).indexOf(want) >= 0; };
    }
  }

  function cellFilter(expr, type) {
    var parts = splitFilter(expr || '');
    if (!parts.length) return null;
    var any = [], all = [];
    parts.forEach(function (p) { (p.charAt(0) === '!' ? all : any).push(oneFilter(p, type)); });
    return function (v) {
      for (var i = 0; i < all.length; i++) if (!all[i](v)) return false;
      if (!any.length) return true;
      for (i = 0; i < any.length; i++) if (any[i](v)) return true;
      return false;
    };
  }

  // The value list of a column's filter (the loader's ▾): from a box that
  // is only "=v" parts or only "!=v" parts, the values it keeps (in) or
  // drops (out); null for anything else.
  function filterValues(expr) {
    var parts = splitFilter(expr || '');
    if (!parts.length) return null;
    var neg = /^!=/.test(parts[0]);
    var values = [];
    for (var i = 0; i < parts.length; i++) {
      var m = (neg ? /^!=(.*)$/ : /^=(.*)$/).exec(parts[i]);
      if (!m) return null;
      values.push(lowerCell(m[1]));
    }
    return { keep: !neg, values: values };
  }

  // The box text for keeping `checked` of the column's distinct `all`
  // values: the shorter of "=a|=b" and "!=c|!=d"; "" when all are kept.
  function valuesFilter(all, checked) {
    var keep = {}, dropped = [];
    checked.forEach(function (v) { keep[v] = true; });
    all.forEach(function (v) { if (!keep[v]) dropped.push(v); });
    if (!dropped.length) return '';
    var esc = function (v) { return v.replace(/\\/g, '\\\\').replace(/\|/g, '\\|'); };
    if (checked.length && checked.length <= dropped.length)
      return checked.map(function (v) { return '=' + esc(v); }).join('|');
    return dropped.map(function (v) { return '!=' + esc(v); }).join('|');
  }

  // First row as header: none of its cells is empty or a number, while
  // at least one column below holds numbers or dates, or every cell of
  // it is distinct text and the table has more than one row.
  function looksLikeHeader(rows) {
    if (rows.length < 2) return false;
    var first = rows[0], seen = {};
    for (var c = 0; c < first.length; c++) {
      var v = (first[c] || '').trim();
      if (!v || NUM_POINT.test(stripUnit(v)) || NUM_COMMA.test(stripUnit(v)) || seen[v]) return false;
      seen[v] = true;
    }
    for (c = 0; c < first.length; c++)
      if (columnType(rows, c, 1) !== 'text') return true;
    // All-text tables: a header usually differs from every row below.
    for (var r = 1; r < Math.min(rows.length, 50); r++)
      for (c = 0; c < first.length; c++)
        if ((rows[r][c] || '').trim() === first[c].trim()) return false;
    return true;
  }

  global.evCsv = {
    detectEncoding: detectEncoding,
    decode: decode,
    parse: parse,
    columnType: columnType,
    sortOrder: sortOrder,
    cellFilter: cellFilter,
    filterValues: filterValues,
    valuesFilter: valuesFilter,
    looksLikeHeader: looksLikeHeader,
    DELIMITERS: DELIMITERS
  };
})(window);
