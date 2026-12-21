// Back and forward within a rendered document (Markdown, AsciiDoc,
// reStructuredText loaders): a jump to an anchor (#id links, the contents
// sidebar) and, where the loader renders another file of the folder in
// place (Markdown, RST), that file. Each entry remembers how far the page
// was scrolled when it was left.
//
// evHistory.step(-1 | 1) goes back or forward and returns true, or false
// when there is nothing that way: on Windows the plugin asks it first on
// Alt+Left / Alt+Right and the mouse's back and forward buttons
// (window.__evStep, WebViewFactory.cpp) and otherwise goes back to the
// file a link was opened from. Elsewhere this file handles those keys and
// buttons itself, within the page.
//
// A loader that renders files in place calls start(href) with the file it
// shows, sets load(href) to render another one (a promise), and moves with
// push(href, go). evHistory.href() is the file on display, which the plugin
// asks for (window.__evPlace) so Back returns to that one.
(function (global) {
  'use strict';

  var MAX = 100;
  var h = {
    entries: [{ href: null, y: 0 }],
    pos: 0,
    load: null,      // function (href) -> promise, set by the loader
    onchange: null   // called after every move (the loaders' buttons)
  };

  function scrollY() { return Math.max(0, Math.round(global.scrollY || 0)); }
  function changed() { if (h.onchange) h.onchange(); }

  h.start = function (href) {
    h.entries = [{ href: href, y: 0 }];
    h.pos = 0;
    changed();
  };

  h.href = function () { return h.entries[h.pos].href; };
  h.canGo = function (dir) { var t = h.pos + dir; return t >= 0 && t < h.entries.length; };

  // Leaves the current entry for a new one (href: the file it shows,
  // undefined for the same file), then calls go() to get there.
  h.push = function (href, go) {
    h.entries[h.pos].y = scrollY();
    h.entries.length = h.pos + 1;
    h.entries.push({ href: href === undefined ? h.href() : href, y: null });
    h.pos++;
    if (h.entries.length > MAX) { h.entries.shift(); h.pos--; }
    changed();
    if (go) go();
  };

  h.step = function (dir) {
    if (!h.canGo(dir)) return false;
    h.entries[h.pos].y = scrollY();
    var from = h.href();
    h.pos += dir;
    var to = h.entries[h.pos];
    var restore = function () { global.scrollTo(0, to.y || 0); };
    if (to.href !== from && h.load)
      Promise.resolve(h.load(to.href)).then(restore, function () {});
    else
      restore();
    changed();
    return true;
  };

  // The element an in-page link points at: an id, or an <a name>.
  h.target = function (fragment) {
    var id = fragment;
    try { id = decodeURIComponent(fragment); } catch (e) {}
    if (!id) return null;
    return document.getElementById(id) || document.getElementsByName(id)[0] || null;
  };

  // Scrolls to `el`, as a step that Back undoes.
  h.jump = function (el) {
    h.push(undefined, function () { el.scrollIntoView(); });
  };

  // In-page links: the loaders' pages are strings with a <base> of the
  // file's folder, so the engine would resolve "#x" against the folder,
  // not this page.
  document.addEventListener('click', function (event) {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.shiftKey || event.altKey || event.metaKey)
      return;
    var link = event.target.closest && event.target.closest('a[href^="#"]');
    if (!link) return;
    event.preventDefault();
    var el = h.target(link.getAttribute('href').slice(1));
    if (el) h.jump(el);
  });

  if (!global.__evHostHistory) {
    global.addEventListener('keydown', function (event) {
      if (!event.altKey || event.ctrlKey || event.shiftKey || event.metaKey) return;
      var dir = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
      if (dir && h.step(dir)) event.preventDefault();
    });
    global.addEventListener('mouseup', function (event) {
      var dir = event.button === 3 ? -1 : event.button === 4 ? 1 : 0;
      if (dir && h.step(dir)) event.preventDefault();
    });
  }

  global.evHistory = h;
})(window);
