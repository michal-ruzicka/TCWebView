// "Copy formatted": a flat button at the top right of every rendered view
// that puts the selection, or the whole document when nothing is
// selected, on the clipboard as HTML with its colours and fonts written
// into style attributes, and as plain text. Mail programs and Word read
// no stylesheet, so classes alone would paste as black text.
//
// evRichCopy.init({ root, whole, mount }):
//   root  - the element holding the document (default #content)
//   whole - optional; returns what to copy when nothing is selected:
//           { node, text } to be styled from the page (a node attached to
//           the page, e.g. a hidden staging element), or { html, text }
//           ready to use, or { text, note } for plain text only. A note
//           is what the button says afterwards instead of "Copied".
//           Or { refuse }: nothing is copied, and the button says why.
//           Views that lay out or highlight only what is in view (data,
//           CSV) build the whole file here.
//   mount - optional element to put the button in instead of the corner
//   source - optional; the document's source text (Markdown, AsciiDoc,
//           reStructuredText), the plain text of a whole-document copy:
//           a text editor gets the source, Word the rendering. Views
//           that load another document call evRichCopy.setSource().
//   sourceOf - optional function(range): the source of a selection, as
//           plain text, or null to copy the text selected.
//
// The clipboard is written from the button's click through a copy event
// (document.execCommand), which works in every engine the plugin uses and
// needs no clipboard permission. Nothing leaves the page.
(function (global) {
  'use strict';

  var options = { root: null, whole: null, source: null, sourceOf: null };
  var SKIP = '.ev-toc, #ev-toc-button, #ev-copy, #md-nav-bar, #rst-nav-bar, .gutter, mjx-assistive-mml, ' +
             'script, style, link, meta, template, noscript, button, select, textarea, input:not([type=checkbox])';
  // Inherited properties: written only where they differ from the parent.
  var INHERITED = ['color', 'font-family', 'font-size', 'font-weight', 'font-style', 'text-align', 'white-space'];
  // Box properties: written for block elements, where they are set.
  var BOX = ['margin-top', 'margin-bottom', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
             'border-top', 'border-right', 'border-bottom', 'border-left', 'border-collapse', 'vertical-align'];
  var INLINE_HTML = /^(A|ABBR|B|BDI|BDO|BR|CITE|CODE|DATA|DEL|DFN|EM|I|IMG|INS|KBD|MARK|Q|S|SAMP|SMALL|SPAN|STRONG|SUB|SUP|TIME|U|VAR|WBR)$/;
  var KNOWN_HTML = /^(A|ABBR|ADDRESS|ARTICLE|ASIDE|B|BDI|BDO|BLOCKQUOTE|BR|CAPTION|CITE|CODE|COL|COLGROUP|DATA|DD|DEL|DETAILS|DFN|DIV|DL|DT|EM|FIGCAPTION|FIGURE|FOOTER|H[1-6]|HEADER|HR|I|IMG|INS|KBD|LI|MAIN|MARK|NAV|OL|P|PRE|Q|S|SAMP|SECTION|SMALL|SPAN|STRONG|SUB|SUMMARY|SUP|TABLE|TBODY|TD|TFOOT|TH|THEAD|TIME|TR|U|UL|VAR|WBR)$/;

  function transparent(c) { return !c || c === 'transparent' || /rgba\(.*,\s*0\)$/.test(c); }

  // A copy of src (and of its descendants that `keep` accepts, cut to
  // `range` at its ends) with the computed look as style attributes.
  function styledClone(src, range, doc) {
    var cache = new Map();

    function styleOf(el, parentStyle) {
      var cs = getComputedStyle(el);
      var key = parentStyle && el.tagName === 'SPAN' && !el.style.cssText ? parentStyle.key + '|' + el.className : null;
      if (key && cache.has(key)) return cache.get(key);
      var decl = [];
      INHERITED.forEach(function (p) {
        var v = cs.getPropertyValue(p);
        if (!parentStyle || parentStyle.values[p] !== v) decl.push(p + ':' + v);
      });
      var deco = cs.getPropertyValue('text-decoration-line');
      if (deco && deco !== 'none') decl.push('text-decoration:' + deco);
      var bg = cs.getPropertyValue('background-color');
      if (!transparent(bg)) decl.push('background-color:' + bg);
      if (cs.display !== 'inline') {
        BOX.forEach(function (p) {
          var v = cs.getPropertyValue(p);
          if (p.indexOf('border-') === 0 && p !== 'border-collapse') {
            if (parseFloat(v) > 0 && !/none|hidden/.test(v)) decl.push(p + ':' + v);
          } else if (v && v !== '0px' && v !== 'auto' && v !== 'separate' && v !== 'baseline') decl.push(p + ':' + v);
        });
      }
      var values = {};
      INHERITED.forEach(function (p) { values[p] = cs.getPropertyValue(p); });
      var result = { css: decl.join(';'), values: values, key: (parentStyle ? parentStyle.key : '') + '>' + el.tagName + '.' + el.className,
                     display: cs.display, hidden: cs.display === 'none' || cs.visibility === 'hidden' };
      if (key) cache.set(key, result);
      return result;
    }

    function image(img) {
      var out = doc.createElement('img');
      out.alt = img.alt || '';
      if (img.width) out.width = img.width;
      if (img.height) out.height = img.height;
      var src = img.currentSrc || img.src || '';
      if (/^data:image\//.test(src)) { out.src = src; return out; }
      // Elsewhere the address means nothing to the program it is pasted
      // into: the picture goes along as a data: URL when the engine lets
      // the page read it, else its description stays.
      try {
        var c = doc.createElement('canvas');
        c.width = img.naturalWidth; c.height = img.naturalHeight;
        c.getContext('2d').drawImage(img, 0, 0);
        out.src = c.toDataURL('image/png');
        return out;
      } catch (e) {
        return img.alt ? doc.createTextNode('[' + img.alt + ']') : null;
      }
    }

    function walk(node, parentStyle) {
      if (range && !range.intersectsNode(node)) return null;
      if (node.nodeType === 3) {
        var t = node.data;
        if (range) {
          var end = node === range.endContainer ? range.endOffset : t.length;
          t = t.slice(node === range.startContainer ? range.startOffset : 0, end);
        }
        return t ? doc.createTextNode(t) : null;
      }
      if (node.nodeType !== 1 || node.matches(SKIP)) return null;
      if (node.tagName === 'MJX-CONTAINER') {
        // MathJax: its MathML, which Word turns into an equation.
        var mml = node.querySelector('mjx-assistive-mml math');
        return mml ? mml.cloneNode(true) : null;
      }
      if (node.tagName === 'svg' || node.namespaceURI === 'http://www.w3.org/2000/svg') return node.cloneNode(true);
      if (node.tagName === 'IMG') return image(node);
      if (node.tagName === 'INPUT') return doc.createTextNode(node.checked ? '☑ ' : '☐ ');
      var st = styleOf(node, parentStyle);
      if (st.hidden) return null;
      var tag = KNOWN_HTML.test(node.tagName) ? node.tagName
              : (st.display === 'inline' || INLINE_HTML.test(node.tagName) ? 'SPAN' : 'DIV');
      var out = doc.createElement(tag);
      ['href', 'colspan', 'rowspan', 'start', 'align'].forEach(function (a) {
        if (node.hasAttribute(a)) out.setAttribute(a, node.getAttribute(a));
      });
      var href = out.hasAttribute('href') && !/^#/.test(out.getAttribute('href')) ? portableHref(node.href) : null;
      if (href) out.setAttribute('href', href);
      else out.removeAttribute('href');
      if (st.css) out.setAttribute('style', st.css);
      for (var ch = node.firstChild; ch; ch = ch.nextSibling) {
        var c = walk(ch, st);
        if (c) out.appendChild(c);
      }
      return out;
    }

    return walk(src, null);
  }

  // The fragment wrapped in the page's own font, colour and background,
  // so it reads the same on whatever it is pasted on.
  function wrap(node, root) {
    var cs = getComputedStyle(root);
    var body = getComputedStyle(document.body);
    var bg = !transparent(cs.backgroundColor) ? cs.backgroundColor : body.backgroundColor;
    var div = document.createElement('div');
    div.setAttribute('style', 'font-family:' + cs.fontFamily + ';font-size:' + cs.fontSize + ';color:' + cs.color +
                     (transparent(bg) ? '' : ';background-color:' + bg));
    div.appendChild(node);
    return '<meta charset="utf-8">' + div.outerHTML;
  }

  function write(html, text) {
    var done = false;
    function onCopy(e) {
      e.stopImmediatePropagation();
      e.preventDefault();
      if (html !== null) e.clipboardData.setData('text/html', html);
      e.clipboardData.setData('text/plain', text);
      done = true;
    }
    document.addEventListener('copy', onCopy, true);
    try { document.execCommand('copy'); } finally { document.removeEventListener('copy', onCopy, true); }
    return done;
  }

  // What to copy now: { html, text, what }, or { refuse }.
  function collect() {
    var root = options.root;
    var sel = global.getSelection();
    if (sel && sel.rangeCount && !sel.isCollapsed) {
      var range = sel.getRangeAt(0);
      if (root.contains(range.commonAncestorContainer) || range.intersectsNode(root)) {
        var scope = root.contains(range.commonAncestorContainer) ? range.commonAncestorContainer : root;
        if (scope.nodeType === 3) scope = scope.parentNode;
        // Within one block of code: keep its <pre>, or the lines run together.
        var pre = scope.closest('pre');
        if (pre && root.contains(pre)) scope = pre;
        var node = styledClone(scope, range, document);
        var src = options.sourceOf ? options.sourceOf(range) : null;
        return { html: node ? wrap(node, root) : null, text: typeof src === 'string' ? src : sel.toString(), what: 'selection' };
      }
    }
    var w = options.whole ? options.whole()
          : { node: root, text: typeof options.source === 'string' ? options.source : root.innerText };
    if (w.refuse) return { refuse: w.refuse };
    if (w.html !== undefined) return { html: w.html, text: w.text, what: 'document', note: w.note };
    if (!w.node) return { html: null, text: w.text, what: 'document', note: w.note };
    try {
      var clone = styledClone(w.node, null, document);
      return { html: clone ? wrap(clone, root) : null, text: w.text, what: 'document' };
    } finally {
      if (w.done) w.done();
    }
  }

  function flash(button, label, refused) {
    button.textContent = label;
    button.classList.toggle('refused', !!refused);
    clearTimeout(button.evTimer);
    button.evTimer = setTimeout(function () { button.textContent = 'Copy'; button.classList.remove('refused'); }, refused ? 6000 : 1800);
  }

  function init(opts) {
    options.root = (opts && opts.root) || document.getElementById('content');
    options.whole = (opts && opts.whole) || null;
    if (opts && typeof opts.source === 'string') options.source = opts.source;
    options.sourceOf = (opts && opts.sourceOf) || null;
    if (document.getElementById('ev-copy')) return;
    var b = document.createElement('button');
    b.id = 'ev-copy';
    b.type = 'button';
    b.textContent = 'Copy';
    b.title = 'Copy formatted, for mail or Word: the selection, or the whole document when nothing is selected';
    // Keep the selection: a click on a button would otherwise clear it.
    b.addEventListener('mousedown', function (e) { e.preventDefault(); });
    b.addEventListener('click', function () {
      var r;
      try { r = collect(); } catch (e) { console.log('copy:', e); flash(b, 'Copy failed'); return; }
      if (r.refuse) { flash(b, r.refuse, true); return; }
      var ok = write(r.html, r.text);
      flash(b, !ok ? 'Copy failed' : r.note ? r.note : r.what === 'selection' ? 'Copied the selection' : 'Copied');
    });
    var style = document.createElement('style');
    style.textContent =
      '#ev-copy { border: none; border-radius: 4px; background: rgba(128,128,128,0.15); color: inherit;' +
      '  font: 12px/28px "Segoe UI", system-ui, sans-serif; height: 28px; padding: 0 10px; cursor: pointer;' +
      '  opacity: 0.75; user-select: none; }' +
      '#ev-copy:hover { opacity: 1; background: rgba(128,128,128,0.25); }' +
      '#ev-copy.refused { opacity: 1; background: #cf222e; color: #ffffff; height: auto; line-height: 16px; padding: 6px 10px; }' +
      '#ev-copy.corner { position: fixed; top: 6px; right: 8px; z-index: 9999; }' +
      '@media print { #ev-copy { display: none; } }';
    document.head.appendChild(style);
    // The back/forward bar of in-viewer navigation ([Markdown]
    // NavigationUI=1) takes the button in, at its right end, so the two
    // never overlap however wide the bar's counter grows; a bar made
    // after this adopts it (adoptInto).
    var bar = document.getElementById('md-nav-bar') || document.getElementById('rst-nav-bar');
    if (opts && opts.mount) {
      opts.mount.appendChild(b);
    } else if (bar) {
      bar.appendChild(b);
    } else {
      b.className = 'corner';
      document.body.appendChild(b);
    }
  }

  // A toolbar at the top right made after init(): the corner button
  // moves into it, at its end.
  function adoptInto(bar) {
    var b = document.getElementById('ev-copy');
    if (!b || !b.classList.contains('corner')) return;
    b.classList.remove('corner');
    bar.appendChild(b);
  }

  // The viewer's own hosts: local.example maps the file's folder, the
  // others the plugin's assets. Their addresses mean nothing outside it.
  var VIRTUAL_HOST = /^(local|assets|lister)\.example$/i;

  // The href to paste for a link the page resolved to `abs`: web and
  // mail addresses as they are; a file next to the document as a path
  // relative to the document's folder (`base`, default document.baseURI,
  // which the loaders set to it), as it was written in the source;
  // anything else, nothing.
  function portableHref(abs, base) {
    var u, b;
    try { u = new URL(abs); } catch (e) { return null; }
    if (u.protocol === 'mailto:') return u.href;
    if (!VIRTUAL_HOST.test(u.hostname)) return /^https?:$/.test(u.protocol) ? u.href : null;
    if (!/^(https?|evh):$/.test(u.protocol)) return null;
    try { b = new URL(base || document.baseURI); } catch (e) { return null; }
    if (b.hostname.toLowerCase() !== u.hostname.toLowerCase() || !/^local\./i.test(u.hostname)) return null;
    var from = b.pathname.split('/'), to = u.pathname.split('/');
    from.pop();
    var name = to.pop(), i = 0;
    while (i < from.length && i < to.length && from[i] === to[i]) i++;
    var path = new Array(from.length - i + 1).join('../') + to.slice(i).concat(name).join('/');
    return (path || './') + u.search + u.hash;
  }

  function setSource(text) { options.source = typeof text === 'string' ? text : null; }

  global.evRichCopy = { init: init, adoptInto: adoptInto, setSource: setSource, styledClone: styledClone, collect: collect, portableHref: portableHref };
})(window);
