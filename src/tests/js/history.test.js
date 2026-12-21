// Back and forward within a rendered document (src/assets/history.js).
(function () {
  'use strict';

  function page() {
    var root = document.createElement('div');
    root.innerHTML = '<p><a id="go" href="#far">far</a> <a id="go2" href="#n%C3%A1zev">named</a> <a id="nowhere" href="#missing">x</a></p>' +
      '<div style="height:3000px"></div><h2 id="far">Far</h2><div style="height:3000px"></div>' +
      '<a name="název"></a><div style="height:3000px"></div>';
    document.body.appendChild(root);
    window.scrollTo(0, 0);
    return root;
  }

  test('History: an in-page link is a step that Back undoes, to where the page was', function () {
    var root = page();
    var saved = evHistory.load;
    try {
      evHistory.load = null;
      evHistory.start('a.md');
      ok(!evHistory.canGo(-1), 'nothing back at the start');
      eq(evHistory.step(-1), false);
      window.scrollTo(0, 100);
      document.getElementById('go').click();
      var far = Math.round(window.scrollY);
      ok(far > 1000, 'went to #far');
      document.getElementById('go2').click();
      ok(window.scrollY > far, 'went to the decoded <a name>');
      document.getElementById('nowhere').click();
      eq(evHistory.entries.length, 3, 'a missing anchor is no step');
      eq(evHistory.step(-1), true);
      eq(Math.round(window.scrollY), far);
      eq(evHistory.step(-1), true);
      eq(Math.round(window.scrollY), 100);
      eq(evHistory.step(1), true);
      eq(Math.round(window.scrollY), far);
      eq(evHistory.href(), 'a.md');
    } finally {
      evHistory.load = saved;
      root.remove();
      window.scrollTo(0, 0);
    }
  });

  test('History: files rendered in place are loaded again, what was ahead dropped on a new move', function () {
    var loaded = [], went = [];
    var saved = evHistory.load, savedChange = evHistory.onchange, changes = 0;
    try {
      evHistory.load = function (href) { loaded.push(href); };
      evHistory.onchange = function () { changes++; };
      evHistory.start('a.md');
      evHistory.push('b.md', function () { went.push('b.md'); });
      evHistory.push('c.md', function () { went.push('c.md'); });
      eq(went, ['b.md', 'c.md']);
      eq(evHistory.href(), 'c.md');
      evHistory.step(-1);
      evHistory.step(-1);
      eq(loaded, ['b.md', 'a.md']);
      eq(evHistory.href(), 'a.md');
      eq(evHistory.step(-1), false);
      evHistory.push('d.md');
      ok(!evHistory.canGo(1), 'b.md and c.md are no longer ahead');
      eq(evHistory.entries.map(function (e) { return e.href; }), ['a.md', 'd.md']);
      // An anchor in the same file: nothing to load going back.
      evHistory.push(undefined);
      evHistory.step(-1);
      eq(loaded.length, 2);
      ok(changes >= 7, 'onchange after every move');
      for (var i = 0; i < 150; i++) evHistory.push('x' + i + '.md');
      eq(evHistory.entries.length, 100, 'at most 100 entries');
      eq(evHistory.pos, 99);
    } finally {
      evHistory.load = saved;
      evHistory.onchange = savedChange;
      evHistory.start(null);
    }
  });

  test('History: going back to a document restores where it was read, before its anchor', function () {
    var root = page();
    try {
      window.__evInitialScroll = 1234;
      window.__evInitialHash = 'far';
      evToc.build(root);
      eq(Math.round(window.scrollY), 1234);
      eq(window.__evInitialScroll, -1);
      eq(window.__evInitialHash, '', 'the anchor is not applied after it');
    } finally {
      root.remove();
      delete window.__evInitialScroll;
      delete window.__evInitialHash;
      document.documentElement.classList.remove('ev-toc-open');
      window.scrollTo(0, 0);
    }
  });
})();
