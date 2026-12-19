// Jupyter notebook rendering (notebook/loader.html): Markdown cells,
// highlighted code and the outputs saved with it. Nothing in a notebook
// is run: code is only shown, HTML outputs and Markdown go through
// evSanitize, images are shown from their base64 data, text with
// textContent.
//
// render() builds the DOM; Markdown, highlighting and sanitising come in
// as functions, so this file needs neither marked nor highlight.js and
// can be tested on its own.
(function (global) {
  'use strict';

  // A notebook field that may be a string or a list of lines.
  function text(v) {
    return Array.isArray(v) ? v.join('') : (v == null ? '' : String(v));
  }

  // Terminal colour codes in tracebacks (ESC [ ... m and the like).
  function stripAnsi(s) {
    return s.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').replace(/\x1b\][^\x07]*\x07/g, '');
  }

  // nbformat 4, and 3 (cells in worksheets, "input" for source, outputs
  // as "pyout"/"pyerr" with their data at the top level). Returns
  // { cells, language, error }.
  function parse(source) {
    var nb;
    try { nb = JSON.parse(source); }
    catch (e) { return { cells: [], language: '', error: 'Not a valid notebook (JSON): ' + e.message }; }
    if (!nb || typeof nb !== 'object') return { cells: [], language: '', error: 'Not a valid notebook.' };
    var meta = nb.metadata || {};
    var language = (meta.kernelspec && meta.kernelspec.language) ||
                   (meta.language_info && meta.language_info.name) || meta.language || 'python';
    var cells = nb.cells;
    if (!Array.isArray(cells) && Array.isArray(nb.worksheets))
      cells = nb.worksheets.reduce(function (all, w) { return all.concat(w.cells || []); }, []);
    if (!Array.isArray(cells)) return { cells: [], language: language, error: 'Not a valid notebook: no cells.' };
    return {
      cells: cells.map(function (c) {
        return {
          type: c.cell_type === 'heading' ? 'markdown' : c.cell_type,
          source: c.cell_type === 'heading'
            ? new Array((c.level || 1) + 1).join('#') + ' ' + text(c.source) : text(c.source != null ? c.source : c.input),
          count: c.execution_count != null ? c.execution_count : c.prompt_number,
          outputs: (c.outputs || []).map(normaliseOutput),
          attachments: c.attachments || {}
        };
      }),
      language: String(language).toLowerCase(),
      error: ''
    };
  }

  function normaliseOutput(o) {
    var type = { pyout: 'execute_result', pyerr: 'error' }[o.output_type] || o.output_type;
    var data = o.data;
    if (!data && (type === 'execute_result' || type === 'display_data')) {
      // nbformat 3: the bundle's types are keys of the output itself.
      data = {};
      var v3 = { text: 'text/plain', html: 'text/html', png: 'image/png', jpeg: 'image/jpeg',
                 svg: 'image/svg+xml', latex: 'text/latex', markdown: 'text/markdown', json: 'application/json' };
      for (var k in v3) if (o[k] != null) data[v3[k]] = o[k];
    }
    return { type: type, name: o.name || o.stream, text: text(o.text), data: data || {},
             count: o.execution_count != null ? o.execution_count : o.prompt_number,
             ename: o.ename, evalue: o.evalue, traceback: o.traceback || [] };
  }

  // What to show of a rich output, best first.
  var MIME_ORDER = ['image/svg+xml', 'image/png', 'image/jpeg', 'image/gif', 'text/html', 'text/markdown',
                    'text/latex', 'application/json', 'text/plain'];
  function pickMime(data) {
    for (var i = 0; i < MIME_ORDER.length; i++) if (data[MIME_ORDER[i]] != null) return MIME_ORDER[i];
    return null;
  }

  // Base64 as stored in a notebook (possibly wrapped), or null if it holds
  // anything else: it goes into a data: URL.
  function base64(v) {
    var s = text(v).replace(/\s+/g, '');
    return /^[A-Za-z0-9+/]*={0,2}$/.test(s) ? s : null;
  }

  // Math ($...$, $$...$$, \(...\), \[...\]) kept out of Markdown, which
  // would read its underscores and asterisks as emphasis, and put back
  // as escaped text for MathJax. Code spans and blocks are left alone.
  function protectMath(md) {
    var saved = [];
    var out = md.replace(/(```[\s\S]*?```|`[^`\n]*`)|(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$(?!\s)[^$\n]+?\$)/g,
      function (all, code, math) {
        if (code) return code;
        saved.push(math);
        return '\uE000' + (saved.length - 1) + '\uE001';
      });
    return {
      text: out,
      restore: function (html) {
        return html.replace(/\uE000(\d+)\uE001/g, function (all, n) {
          return saved[+n].replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        });
      }
    };
  }

  // Markdown of a cell with its attachments ("attachment:name") as data:
  // URLs, since the sanitizer drops unknown schemes.
  function withAttachments(md, attachments) {
    return md.replace(/attachment:([^\s)"']+)/g, function (all, name) {
      var bundle = attachments[decodeURIComponent(name)] || attachments[name];
      var mime = bundle && pickMime(bundle);
      var b64 = mime && mime.indexOf('image/') === 0 && base64(bundle[mime]);
      return b64 ? 'data:' + mime + ';base64,' + b64 : all;
    });
  }

  // Builds the notebook into `root`. env: { markdown(md) -> html,
  // highlight(code, language) -> html or null, sanitize(html) -> html }.
  function render(nb, root, env) {
    var doc = root.ownerDocument;
    function el(tag, cls, content) {
      var e = doc.createElement(tag);
      if (cls) e.className = cls;
      if (content != null) e.textContent = content;
      return e;
    }
    function prompt(label) { return el('div', 'prompt', label); }
    function markdown(md, attachments) {
      var m = protectMath(withAttachments(md, attachments || {}));
      var div = el('div', 'md');
      div.innerHTML = env.sanitize(m.restore(env.markdown(m.text)));
      return div;
    }
    function code(src, language) {
      var pre = el('pre', 'hljs source'), c = el('code');
      var html = env.highlight(src, language);
      if (html === null) c.textContent = src; else c.innerHTML = env.sanitize(html);
      pre.appendChild(c);
      return pre;
    }
    function image(mime, data) {
      var b64 = mime === 'image/svg+xml' ? btoa(unescape(encodeURIComponent(text(data)))) : base64(data);
      if (!b64) return el('pre', 'plain', '[' + mime + ' output that is not base64]');
      var img = el('img', 'image');
      img.alt = mime;
      img.src = 'data:' + mime + ';base64,' + b64;
      return img;
    }
    function output(o) {
      var box = el('div', 'output');
      box.appendChild(prompt(o.type === 'execute_result' && o.count != null ? 'Out[' + o.count + ']:' : ''));
      var body;
      if (o.type === 'stream') {
        body = el('pre', 'stream' + (o.name === 'stderr' ? ' stderr' : ''), stripAnsi(o.text));
      } else if (o.type === 'error') {
        var tb = o.traceback.length ? o.traceback.map(text).join('\n') : (o.ename || 'Error') + ': ' + (o.evalue || '');
        body = el('pre', 'error', stripAnsi(tb));
      } else {
        var mime = pickMime(o.data);
        if (!mime) return null;
        var v = o.data[mime];
        if (mime.indexOf('image/') === 0) body = image(mime, v);
        else if (mime === 'text/html') { body = el('div', 'html'); body.innerHTML = env.sanitize(text(v)); }
        else if (mime === 'text/markdown') body = markdown(text(v));
        else if (mime === 'application/json') body = el('pre', 'plain', JSON.stringify(v, null, 2));
        else body = el('pre', mime === 'text/latex' ? 'plain latex' : 'plain', text(v));
      }
      box.appendChild(body);
      return box;
    }

    nb.cells.forEach(function (c) {
      var cell = el('div', 'cell ' + c.type);
      var input = el('div', 'input');
      if (c.type === 'code') {
        input.append(prompt('In [' + (c.count != null ? c.count : ' ') + ']:'), code(c.source, nb.language));
        cell.appendChild(input);
        var outs = el('div', 'outputs');
        c.outputs.forEach(function (o) { var b = output(o); if (b) outs.appendChild(b); });
        if (outs.childNodes.length) cell.appendChild(outs);
      } else if (c.type === 'markdown') {
        input.append(prompt(''), markdown(c.source, c.attachments));
        cell.appendChild(input);
      } else {
        input.append(prompt(''), el('pre', 'raw', c.source));
        cell.appendChild(input);
      }
      root.appendChild(cell);
    });
  }

  global.evNotebook = {
    parse: parse,
    render: render,
    stripAnsi: stripAnsi,
    protectMath: protectMath,
    withAttachments: withAttachments,
    pickMime: pickMime
  };
})(window);
