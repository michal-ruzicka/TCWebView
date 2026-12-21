// Diff and patch classification (pretty.js diffKinds, diffHtml): lines
// are read by the hunk headers' counts, not by their first character.
(function () {
  'use strict';
  function kinds(text) { return evPretty.diffKinds(text.split('\n')); }
  // The rendered view of a whole file, through the sanitizer as the
  // loader does it.
  function render(text, highlight) {
    var lines = text.split('\n'), k = evPretty.diffKinds(lines), layout = evPretty.diffLayout(lines, k);
    var chunk = { hunks: layout.hunk, sides: layout.side, marks: layout.mark };
    var div = document.createElement('div');
    div.innerHTML = evSanitize(evPretty.diffHtml(text + '\n', k, chunk, highlight, highlight && 'x.js'));
    return div;
  }
  function view(text) { return evPretty.format(bytes(text), 'x.diff', evCharset.textEncoding); }

  var PATCH = [
    'From 48d19c7b25b8256eccd1670ffcfa62a1f84906cf Mon Sep 17 00:00:00 2001',
    'From: Jane Example <jane@example.com>',
    'Subject: [PATCH] feat: greet',
    ' in Czech too',
    '',
    '- a bullet, not a removed line',
    '-- nor this',
    '---',
    ' greet.py | 3 ++-',
    ' 1 file changed, 2 insertions(+), 1 deletion(-)',
    ' rename a.py => b.py (90%)',
    '',
    'diff --git a/greet.py b/greet.py',
    'index db02d19..e48fa06 100644',
    '--- a/greet.py',
    '+++ b/greet.py',
    '@@ -1,2 +1,3 @@ def greet():',
    '-old',
    '+new',
    '+-- added line that looks like a signature',
    ' same',
    '\\ No newline at end of file',
    '-- ',
    '2.47.1'
  ].join('\n');

  test('format-patch: headers, message, diffstat, hunks and signature', function () {
    eq(kinds(PATCH), ['hdr', 'hdr', 'subject', 'subject', '', '', '', 'sep', 'stat', '', 'statmode', '',
                      'file', 'file', 'file', 'file', 'hunk', 'del', 'add', 'add', 'ctx', 'note', 'sig', 'sig']);
  });

  test('A hunk without counts holds one line per side', function () {
    eq(kinds('@@ -3 +3 @@\n-a\n+b\n-not in the hunk'), ['hunk', 'del', 'add', '']);
  });

  test('Context diff (diff -c), with an empty side and a missing side', function () {
    var text = ['*** a/x\t2026-01-01', '--- b/x\t2026-01-02', '***************', '*** 1,3 ****', '! old', '  same',
                '- gone', '--- 1,2 ----', '! new', '  same', '***************', '*** 0 ****', '--- 1 ----', '+ added',
                '***************', '*** 5 ****', '- removed', '--- 4 ----'].join('\n');
    eq(kinds(text), ['file', 'file', 'sep', 'hunk', 'del', 'ctx', 'del', 'hunk', 'add', 'ctx', 'sep', 'hunk', 'hunk',
                     'add', 'sep', 'hunk', 'del', 'hunk']);
  });

  test('Normal diff: change, add, delete; a quoted line elsewhere stays plain', function () {
    var text = ['1,2c1', '< a', '< b', '\\ No newline at end of file', '---', '> c', '4a4', '> d', '7d6', '< e',
                '> not counted'].join('\n');
    eq(kinds(text), ['hunk', 'del', 'del', 'note', 'sep', 'add', 'hunk', 'add', 'hunk', 'del', '']);
  });

  test('diff -r: "Only in" and "Files differ" are file headers', function () {
    eq(kinds('Only in a: x\nFiles a/y and b/y differ\nCommon subdirectories: a/s and b/s'), ['file', 'file', 'file']);
  });

  test('Several patches in one mailbox each start afresh', function () {
    var two = PATCH + '\n' + PATCH.replace('48d19c', '9a9a9a');
    var k = kinds(two), n = PATCH.split('\n').length;
    eq(k.slice(n), k.slice(0, n));
  });

  test('The view shows the file\'s text exactly, through the sanitizer', function () {
    var div = render(PATCH + '\n<script>alert(1)</script> & "q"');
    eq(div.textContent, PATCH + '\n<script>alert(1)</script> & "q"\n');
    eq(div.querySelectorAll('script').length, 0);
  });

  test('Paths, subject and diffstat counts are marked', function () {
    var div = render(PATCH);
    var paths = Array.prototype.map.call(div.querySelectorAll('.d-path'), function (s) { return s.textContent; });
    eq(paths, ['greet.py', 'a.py => b.py', 'a/greet.py b/greet.py', 'a/greet.py', 'b/greet.py']);
    eq(div.querySelector('.d-subject').textContent, ' [PATCH] feat: greet');
    eq(div.querySelector('.d-plus').textContent, '++');
    eq(div.querySelector('.d-minus').textContent, '-');
    eq(div.querySelector('.d-meta').textContent, 'index db02d19..e48fa06 100644');
    eq(div.querySelectorAll('.d-add').length, 2);
    eq(div.querySelectorAll('.d-del').length, 1);
  });

  test('Files: paths, counts, and chunks that never mix files', function () {
    var two = PATCH + '\ndiff --git a/new file.txt b/new file.txt\nnew file mode 100644\n--- /dev/null\n+++ b/new file.txt\n@@ -0,0 +1 @@\n+x';
    var v = view(two);
    eq(v.files.map(function (f) { return [f.path, f.adds, f.dels]; }), [['greet.py', 2, 1], ['new file.txt', 1, 0]]);
    eq(v.chunks.map(function (c) { return [c.file, c.head, c.lines]; }),
       [[-1, false, 12], [0, true, 4], [0, false, 8], [1, true, 4], [1, false, 2]]);
    eq(v.chunks.map(function (c) { return c.text; }).join(''), two + '\n');
  });

  test('A diffstat path leads to its file, in its own patch', function () {
    var div = render(PATCH);
    eq(Array.prototype.map.call(div.querySelectorAll('.d-jump'), function (s) { return s.textContent; }), ['greet.py']);
    var files = [{ path: 'src/app/main.c', line: 10 }, { path: 'docs/new.md', line: 20 },
                 { path: 'src/app/main.c', line: 50 }, { path: 'lib/very/long/path/util.py', line: 60 }];
    eq(evPretty.statFile('src/app/main.c', files, 2), 0);
    eq(evPretty.statFile('src/app/main.c', files, 40), 2);
    eq(evPretty.statFile('src/app/main.c', files, 90), 0);
    eq(evPretty.statFile('docs/{old.md => new.md}', files, 2), 1);
    eq(evPretty.statFile('{docs => lib/very/long/path}/util.py', files, 2), 3);
    eq(evPretty.statFile('old.md => docs/new.md', files, 2), 1);
    eq(evPretty.statFile('.../long/path/util.py', files, 2), 3);
    eq(evPretty.statFile('.../path/main.c', files, 2), -1);
    eq(evPretty.statFile('missing.txt', files, 2), -1);
  });

  test('diff -r and a deleted file name their files', function () {
    var f = view('Only in a/: x\ndiff -ru a/y b/y\n--- a/y\t1\n+++ b/y\t2\n@@ -1 +1 @@\n-1\n+2\n' +
                 'diff --git a/gone b/gone\ndeleted file mode 100644\n--- a/gone\n+++ /dev/null\n@@ -1 +0,0 @@\n-z').files;
    // git's a/ and b/ are dropped; diff -r's folders are real ones.
    eq(f.map(function (x) { return x.path; }), ['a/x', 'b/y', 'gone']);
  });

  test('Changed words: the differing tokens of a pair, none for unrelated lines', function () {
    eq(evPretty.changedRanges('return a + b;', 'return a - b;'), [[[9, 10]], [[9, 10]]]);
    eq(evPretty.changedRanges('foo(bar)', 'foo(bar, baz)'), [[], [[7, 12]]]);
    eq(evPretty.changedRanges('completely different', 'nothing alike here at all'), null);
    eq(evPretty.changedRanges('same', 'same'), null);
  });

  test('Word marks nest with the markup around them', function () {
    eq(evPretty.markRanges('a<span class="k">bc</span>d&amp;e', [[1, 4]]),
       'a<span class="k"><span class="d-word">bc</span></span><span class="d-word">d</span>&amp;e');
    eq(evPretty.splitLines('<span class="c">/* a\nb */</span>\nx'),
       ['<span class="c">/* a</span>', '<span class="c">b */</span>', 'x']);
  });

  test('Removed and added lines pair for word marks in every format', function () {
    function marked(text) {
      return Array.prototype.map.call(render(text).querySelectorAll('.d-word'), function (s) { return s.textContent; });
    }
    eq(marked('@@ -1,2 +1,2 @@\n-let total = a + b;\n-keep\n+let total = a - b;\n+keep2'), ['+', '-']);
    eq(marked('1c1\n< let total = a + b;\n---\n> let total = a - b;'), ['+', '-']);
    eq(marked('*** 1 ****\n! let total = a + b;\n--- 1 ----\n! let total = a - b;'), ['+', '-']);
  });

  test('Code is highlighted per hunk side; the view keeps the file\'s text', function () {
    var calls = [];
    function fake(code) {
      calls.push(code);
      return code.split('\n').map(function (l) { return '<span class="hljs-keyword">' + l.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</span>'; }).join('\n');
    }
    var text = '@@ -1,2 +1,2 @@\n ctx <a>\n-old & 1\n+new & 1';
    var div = render(text, fake);
    eq(calls, ['ctx <a>\nold & 1', 'ctx <a>\nnew & 1']);
    eq(div.textContent, text + '\n');
    eq(div.querySelectorAll('.d-add .hljs-keyword').length, 1);
    eq(div.querySelector('.d-add').textContent, '+new & 1');
  });
})();
