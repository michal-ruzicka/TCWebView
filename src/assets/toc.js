// Table of contents in a sidebar for rendered documents (Markdown,
// AsciiDoc, reStructuredText loaders): evToc.build(root) lists root's
// headings, marks the one being read, and scrolls to one on a click (a
// step evHistory can undo, history.js). A
// button at the top left shows and hides it. Entries are text only
// (textContent) and point at the heading elements themselves, so no id
// or href from the document is needed or trusted.
//
// window.__EV_TOC__: true opens the sidebar when the window is wide
// enough ([<type>] TOC=1, the default), false starts with it closed.
(function (global) {
  'use strict';

  var MIN_HEADINGS = 2;   // fewer: no sidebar and no button
  var DEPTH = 3;          // levels shown, from the document's top level
  var WIDE = 900;         // px of window width to open it at start
  var state = { entries: [], opened: null, frame: 0 };

  // The headings worth listing, in document order: { el, level, text }.
  function entries(root) {
    var list = [];
    var hs = root.querySelectorAll('h1, h2, h3, h4, h5, h6');
    for (var i = 0; i < hs.length; i++) {
      var h = hs[i];
      if (h.closest('.ev-toc, .sr-only, #toc, .toc, nav') || h.classList.contains('sr-only')) continue;
      var text = h.textContent.replace(/\s+/g, ' ').trim();
      if (text) list.push({ el: h, level: +h.tagName.charAt(1), text: text });
    }
    if (!list.length) return list;
    var top = Math.min.apply(null, list.map(function (e) { return e.level; }));
    return list.filter(function (e) { return e.level < top + DEPTH; })
               .map(function (e) { e.depth = e.level - top; return e; });
  }

  function style() {
    if (document.getElementById('ev-toc-style')) return;
    var s = document.createElement('style');
    s.id = 'ev-toc-style';
    s.textContent =
      'html.ev-toc-open { padding-left: 250px; }' +
      '.ev-toc { position: fixed; top: 0; bottom: 0; left: 0; width: 240px; box-sizing: border-box;' +
      '  padding: 42px 8px 16px 10px; overflow-y: auto; border-right: 1px solid rgba(128,128,128,0.3);' +
      '  font: 13px/1.35 "Segoe UI", system-ui, sans-serif; user-select: none; z-index: 9998; }' +
      'html:not(.ev-toc-open) .ev-toc { display: none; }' +
      '.ev-toc a { display: block; padding: 3px 6px; border-radius: 4px; color: inherit; opacity: 0.8;' +
      '  text-decoration: none; cursor: pointer; overflow-wrap: anywhere; }' +
      '.ev-toc a:hover { background: rgba(128,128,128,0.15); opacity: 1; }' +
      '.ev-toc a.active { background: rgba(9,105,218,0.15); opacity: 1; font-weight: 600; }' +
      '.ev-toc a[data-depth="1"] { margin-left: 12px; }' +
      '.ev-toc a[data-depth="2"] { margin-left: 24px; font-size: 12px; }' +
      '#ev-toc-button { position: fixed; top: 6px; left: 8px; z-index: 9999; width: 28px; height: 28px;' +
      '  border: none; border-radius: 4px; background: rgba(128,128,128,0.15); color: inherit;' +
      '  font-size: 16px; line-height: 28px; padding: 0; cursor: pointer; user-select: none; }' +
      '@media print { .ev-toc, #ev-toc-button { display: none; } html.ev-toc-open { padding-left: 0; } }';
    document.head.appendChild(s);
  }

  function setOpen(open) {
    document.documentElement.classList.toggle('ev-toc-open', open);
    var b = document.getElementById('ev-toc-button');
    if (b) b.title = open ? 'Hide contents' : 'Show contents';
    state.opened = open;
    if (open) mark();
  }

  // Marks the last heading that has scrolled to the top of the window.
  function mark() {
    state.frame = 0;
    var current = 0;
    for (var i = 0; i < state.entries.length; i++)
      if (state.entries[i].el.getBoundingClientRect().top <= 80) current = i;
    state.entries.forEach(function (e, i) {
      if (e.link.classList.toggle('active', i === current) && state.opened)
        e.link.scrollIntoView({ block: 'nearest' });
    });
  }

  // A link from another document to an anchor of this one opens it with
  // window.__evInitialHash set (WithInitialHash in the plugin): go there
  // once the document is rendered, which is when the loaders build the
  // table of contents. Going back to it sets window.__evInitialScroll
  // instead (WithInitialScroll), where it was read. Once only: later
  // builds (in-viewer navigation) bring their own hash.
  function jump(root) {
    var y = global.__evInitialScroll;
    if (typeof y === 'number' && y >= 0) {
      global.__evInitialScroll = -1;
      global.__evInitialHash = '';
      global.scrollTo(0, y);
      return;
    }
    var hash = global.__evInitialHash;
    if (!hash) return;
    global.__evInitialHash = '';
    var id = hash;
    try { id = decodeURIComponent(hash); } catch (e) {}
    var el = document.getElementById(id) || document.getElementsByName(id)[0];
    if (el && root.contains(el)) el.scrollIntoView();
  }

  function build(root) {
    layout(root);
    jump(root);
  }

  function layout(root) {
    var old = document.querySelector('.ev-toc');
    if (old) old.remove();
    state.entries = entries(root);
    var button = document.getElementById('ev-toc-button');
    if (state.entries.length < MIN_HEADINGS) {
      if (button) button.remove();
      document.documentElement.classList.remove('ev-toc-open');
      return;
    }
    style();
    var nav = document.createElement('nav');
    nav.className = 'ev-toc';
    nav.setAttribute('aria-label', 'Contents');
    state.entries.forEach(function (e) {
      var a = document.createElement('a');
      a.textContent = e.text;
      a.dataset.depth = String(e.depth);
      a.tabIndex = 0;
      a.addEventListener('click', function () {
        if (global.evHistory) global.evHistory.jump(e.el);
        else e.el.scrollIntoView();
      });
      e.link = a;
      nav.appendChild(a);
    });
    document.body.appendChild(nav);
    if (!button) {
      button = document.createElement('button');
      button.id = 'ev-toc-button';
      button.type = 'button';
      button.textContent = '☰';
      button.addEventListener('click', function () { setOpen(!state.opened); });
      document.body.appendChild(button);
    }
    if (state.opened === null)
      state.opened = global.__EV_TOC__ !== false && global.innerWidth >= WIDE;
    setOpen(state.opened);
  }

  global.addEventListener('scroll', function () {
    if (!state.frame && state.opened && state.entries.length)
      state.frame = global.requestAnimationFrame(mark);
  }, { passive: true });

  global.evToc = { build: build, entries: entries };
})(window);
