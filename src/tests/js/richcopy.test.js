// "Copy formatted" (src/assets/richcopy.js).
(function () {
  'use strict';

  function page(html) {
    var root = document.createElement('div');
    root.innerHTML = html;
    document.body.appendChild(root);
    return root;
  }

  test('Copy: colours become style attributes, the viewer\'s own controls stay behind', function () {
    var root = page('<p>A <b style="color: rgb(255, 0, 0)">red</b> word</p><button>Collapse</button>' +
                    '<nav class="ev-toc">Contents</nav><p style="display: none">hidden</p><script>1</script>');
    try {
      var out = evRichCopy.styledClone(root, null, document);
      eq(out.querySelector('b').getAttribute('style').indexOf('color:rgb(255, 0, 0)') >= 0, true);
      eq(out.textContent, 'A red word');
      eq(out.querySelectorAll('button, nav, script').length, 0);
    } finally { root.remove(); }
  });

  test('Copy: a selection is cut at its ends, also inside one text node', function () {
    var root = page('<pre>line one\nline two\nline three</pre><p>after</p>');
    try {
      var text = root.firstChild.firstChild, range = document.createRange();
      range.setStart(text, 5);
      range.setEnd(text, 13);
      var out = evRichCopy.styledClone(root.firstChild, range, document);
      eq(out.tagName, 'PRE');
      eq(out.textContent, 'one\nline');
      range.setStart(text, 9);
      range.setEnd(root.lastChild.firstChild, 2);
      eq(evRichCopy.styledClone(root, range, document).textContent, 'line two\nline threeaf');
    } finally { root.remove(); }
  });

  test('Copy: unknown elements become spans or divs, links keep only web addresses', function () {
    var root = page('<x-thing>custom</x-thing><a href="https://example.com/">web</a><a href="#top">here</a>' +
                    '<a href="javascript:alert(1)">js</a><input type="checkbox" checked>');
    try {
      var out = evRichCopy.styledClone(root, null, document);
      eq(out.querySelectorAll('x-thing').length, 0);
      eq(Array.prototype.map.call(out.querySelectorAll('a[href]'), function (a) { return a.getAttribute('href'); }),
         ['https://example.com/']);
      ok(/☑/.test(out.textContent));
    } finally { root.remove(); }
  });

  test('Copy: a document with a source copies the source as plain text', function () {
    var root = page('<h1>Title</h1><p>Some <b>bold</b> text</p>');
    try {
      evRichCopy.init({ root: root, source: '# Title\n\nSome **bold** text\n' });
      var r = evRichCopy.collect();
      eq(r.text, '# Title\n\nSome **bold** text\n');
      ok(/<b[ >]/.test(r.html) && /Title/.test(r.html));
      evRichCopy.setSource('Next\n===\n');
      eq(evRichCopy.collect().text, 'Next\n===\n');
      var sel = getSelection(), r = document.createRange();
      r.selectNodeContents(root.querySelector('h1'));
      sel.removeAllRanges(); sel.addRange(r);
      evRichCopy.init({ root: root, sourceOf: function () { return '# Title\n'; } });
      eq(evRichCopy.collect().text, '# Title\n');
      evRichCopy.init({ root: root, sourceOf: function () { return null; } });
      eq(evRichCopy.collect().text, 'Title');
      sel.removeAllRanges();
      evRichCopy.init({ root: root });
      evRichCopy.setSource(null);
      eq(evRichCopy.collect().text.replace(/\s+/g, ' ').trim(), 'Title Some bold text');
    } finally { root.remove(); }
  });

  test('Copy: a view may refuse a copy of the whole, not of a selection', function () {
    var root = page('<pre>part of a file</pre>');
    try {
      evRichCopy.init({ root: root, whole: function () { return { refuse: 'Too large' }; } });
      var r = evRichCopy.collect();
      eq(r.refuse, 'Too large');
      eq(r.text, undefined);
      getSelection().selectAllChildren(root);
      r = evRichCopy.collect();
      eq(r.refuse, undefined);
      eq(r.text.trim(), 'part of a file');
    } finally { getSelection().removeAllRanges(); evRichCopy.init({ root: null }); root.remove(); }
  });

  test('Copy: links to files beside the document become relative paths', function () {
    var base = 'http://local.example/C/docs/guide/';
    var rel = function (abs) { return evRichCopy.portableHref(abs, base); };
    eq(rel('http://local.example/C/docs/guide/install.md'), 'install.md');
    eq(rel('http://local.example/C/docs/guide/sub/a%20b.md#part-2'), 'sub/a%20b.md#part-2');
    eq(rel('http://local.example/C/docs/README.md'), '../README.md');
    eq(rel('http://local.example/C/other/x.png'), '../../other/x.png');
    eq(rel('http://local.example/C/docs/guide/'), './');
    eq(evRichCopy.portableHref('evh://local.example/srv/share/b.md', 'evh://local.example/srv/share/a.md'), 'b.md');
    eq(rel('http://assets.example/markdown/loader.html'), null);
    eq(rel('https://example.com/a?b=1'), 'https://example.com/a?b=1');
    eq(rel('mailto:station@example.com'), 'mailto:station@example.com');
    eq(rel('file:///C:/x.md'), null);
  });

  test('Copy: the back/forward bar takes the button in, at its end, made before or after it', function () {
    var root = page('<p>x</p>');
    var bar = document.createElement('div');
    bar.id = 'md-nav-bar';
    bar.innerHTML = '<button>\u2190</button><button>\u2192</button><span>2/3</span>';
    try {
      evRichCopy.init({ root: root });
      var b = document.getElementById('ev-copy');
      ok(b.classList.contains('corner'), 'alone: in the corner');
      document.body.appendChild(bar);
      evRichCopy.adoptInto(bar);
      ok(bar.lastChild === b && !b.classList.contains('corner'), 'adopted at the end of the bar');
      // A later init (in-viewer navigation) leaves it there.
      evRichCopy.init({ root: root });
      ok(bar.lastChild === b);
      eq(document.querySelectorAll('#ev-copy').length, 1);
    } finally {
      var b = document.getElementById('ev-copy');
      if (b) { b.className = 'corner'; document.body.appendChild(b); }
      bar.remove();
      root.remove();
    }
  });
})();
