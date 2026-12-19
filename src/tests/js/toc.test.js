// Contents sidebar of rendered documents (src/assets/toc.js).
(function () {
  'use strict';

  function doc(html) {
    var root = document.createElement('div');
    root.innerHTML = html;
    return root;
  }

  test('Contents: headings in order, three levels from the top one, text only', function () {
    var list = evToc.entries(doc('<h2>A <code>x</code></h2><h3>B</h3><h4>C</h4><h5>D</h5><h3>  E\n f </h3>'));
    eq(list.map(function (e) { return e.text; }), ['A x', 'B', 'C', 'E f']);
    eq(list.map(function (e) { return e.depth; }), [0, 1, 2, 1]);
  });

  test('Contents: a document opened from a link goes to its anchor, once', function () {
    var root = doc('<h1>Top</h1><h2 id="p\u0159\u00edklad">Example</h2><a name="old"></a>');
    document.body.appendChild(root);
    var went = [];
    root.querySelectorAll('h2, a').forEach(function (el) {
      el.scrollIntoView = function () { went.push(el.id || el.name); };
    });
    try {
      window.__evInitialHash = 'p%C5%99%C3%ADklad';
      evToc.build(root);
      eq(went, ['p\u0159\u00edklad']);
      eq(window.__evInitialHash, '');
      evToc.build(root);
      eq(went.length, 1);
      window.__evInitialHash = 'old';
      evToc.build(root);
      eq(went, ['p\u0159\u00edklad', 'old']);
      window.__evInitialHash = 'missing';
      evToc.build(root);
      eq(went.length, 2);
    } finally {
      root.remove();
      delete window.__evInitialHash;
      document.documentElement.classList.remove('ev-toc-open');
    }
  });

  test('Contents: hidden, empty and table-of-contents headings are left out', function () {
    var list = evToc.entries(doc('<h1>T</h1><h2 class="sr-only">Footnotes</h2><h2> </h2>' +
                                 '<div id="toc"><h2>Table of Contents</h2></div><h2>S</h2>'));
    eq(list.map(function (e) { return e.text; }), ['T', 'S']);
  });

  test('Contents: the sidebar lists the headings as text and is rebuilt, not added twice', function () {
    var root = doc('<h1>One &lt;b&gt;</h1><h2>Two</h2>');
    document.body.appendChild(root);
    try {
      evToc.build(root);
      evToc.build(root);
      var navs = document.querySelectorAll('.ev-toc');
      eq(navs.length, 1);
      eq(Array.prototype.map.call(navs[0].querySelectorAll('a'), function (a) { return a.textContent; }),
         ['One <b>', 'Two']);
      eq(navs[0].querySelectorAll('b, [href]').length, 0);
      ok(document.getElementById('ev-toc-button'));
      root.innerHTML = '<h1>Only one</h1>';
      evToc.build(root);
      eq(document.querySelectorAll('.ev-toc, #ev-toc-button').length, 0);
    } finally {
      root.remove();
      document.documentElement.classList.remove('ev-toc-open');
    }
  });
})();
