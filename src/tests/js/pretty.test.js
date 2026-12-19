// Data viewer formatting (src/assets/data/pretty.js): the view
// never changes what a file says.
(function () {
  'use strict';
  function view(text, name) { return evPretty.format(bytes(text), name, evCharset.textEncoding); }
  function shown(v) { return v.chunks.map(function (c) { return c.text; }).join(''); }

  test('JSON is re-indented token by token: numbers, order and duplicate keys stay', function () {
    var v = view('{"b":12345678901234567890,"a":1,"a":[true,null,{}]}', 'x.json');
    eq(shown(v), '{\n  "b": 12345678901234567890,\n  "a": 1,\n  "a": [\n    true,\n    null,\n    {}\n  ]\n}\n');
    eq(v.language, 'json');
    eq(v.error, undefined);
  });

  test('JSON values separated by commas are re-indented under a hint', function () {
    var v = view('{"a":1},{"b":2}', 'x.json');
    eq(shown(v), '{\n  "a": 1\n},\n{\n  "b": 2\n}\n');
    ok(/^Not valid JSON, re-indented anyway: .*in \[ \]/.test(v.error), v.error);
  });

  test('YAML is shown as written and numbered like an editor', function () {
    var v = view('k: v # c\r\nl:\r\n  - 1\r\n', 'x.yaml');
    eq(shown(v), 'k: v # c\nl:\n  - 1\n');
    eq(v.chunks[0].lines, 4, 'lines, with the empty last one');
    eq(v.finalEmptyLine, true);
  });

  test('XML is re-indented; mixed content and comments stay as written', function () {
    var v = view('<r><a x="1"><b>t</b></a><p>mixed <i>text</i> here</p><!-- c --></r>', 'x.xml');
    eq(shown(v), '<r>\n  <a x="1">\n    <b>t</b>\n  </a>\n  <p>mixed <i>text</i> here</p>\n  <!-- c -->\n</r>\n');
  });

  test('XML that does not parse is shown as is, with the message', function () {
    var v = view('<r><a></r>', 'x.xml');
    eq(shown(v), '<r><a></r>\n');
    ok(/^Not valid XML, shown as is: /.test(v.error), v.error);
  });

  test('XSLT is shown as written', function () {
    var src = '<xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform">\n' +
              '  <xsl:template match="/"/>\n</xsl:stylesheet>\n';
    var v = view(src, 'x.xslt');
    eq(shown(v), src);
    eq(v.language, 'xml');
  });

  test('An XML declaration names the encoding of a file without a BOM', function () {
    var b = new Uint8Array([].concat(Array.from(bytes('<?xml version="1.0" encoding="windows-1250"?><r>')),
                                     [0x9E, 0x6C, 0x75, 0x9D], Array.from(bytes('</r>'))));
    eq(shown(evPretty.format(b, 'x.xml', evCharset.textEncoding)), '<?xml version="1.0" encoding="windows-1250"?>\n<r>\u017elu\u0165</r>\n');
  });

  test('The extension decides the kind; without one the text does', function () {
    eq(evPretty.kindOf('a.YML', '{'), 'yaml');
    eq(evPretty.kindOf('a.patch', 'x'), 'diff');
    eq(evPretty.kindOf('noext', '  [1]'), 'json');
    eq(evPretty.kindOf('noext', '<a/>'), 'xml');
    eq(evPretty.kindOf('noext', 'diff --git a/x b/x'), 'diff');
    eq(evPretty.kindOf('noext', '2c2\r\n< a'), 'diff');
    eq(evPretty.kindOf('noext', 'key: value'), 'yaml');
  });

  test('Indent guides and whitespace marks add spans, never text', function () {
    var pre = document.createElement('pre');
    var text = 'a:\n  b:\n\n    c: 1 \t\n';
    pre.textContent = text;
    evPretty.decorate(pre);
    eq(pre.textContent, text);
    ok(pre.querySelectorAll('.ind').length >= 2, 'indent spans');
    ok(pre.querySelector('.ind.pad'), 'a guide through the blank line');
    ok(pre.querySelector('.w.tr'), 'trailing whitespace');
    eq(evPretty.indentUnit(text), 2);
  });

  test('Lines wrap after a separator in the second half of a row, else at its last column', function () {
    eq(evPretty.wrapBreaks('aaaa bbbb cccc dddd\n  x\n', 12), { breaks: [{ at: 10, hang: 0 }], rows: [2, 1] });
    // A continued row keeps the line's indent; the last column is the mark's.
    eq(evPretty.wrapBreaks('  ' + 'x'.repeat(20) + '\n', 12), { breaks: [{ at: 11, hang: 2 }, { at: 20, hang: 2 }], rows: [3] });
    // Tabs to the next stop, wide characters two columns, never split.
    eq(evPretty.wrapBreaks('\u4e00\u4e00\u4e00\u4e00\u4e00\u4e00\n', 10), { breaks: [{ at: 4, hang: 0 }], rows: [2] });
    eq(evPretty.wrapBreaks('a\tb\tc\td\n', 10), { breaks: [{ at: 4, hang: 0 }], rows: [2] });
    eq(evPretty.wrapBreaks('short\n', 40).breaks, []);
  });

  test('Wrapping adds empty spans only: the text and its selection stay the file\'s', function () {
    var pre = document.createElement('pre');
    pre.className = 'hljs';
    document.body.appendChild(pre);
    var text = '  "k": "aaaa bbbb cccc dddd eeee"\n';
    pre.innerHTML = '  <span class="hljs-attr">"k"</span>: <span class="hljs-string">"aaaa bbbb cccc dddd eeee"</span>\n';
    evPretty.decorate(pre);
    function selected() {
      var range = document.createRange();
      range.selectNodeContents(pre);
      getSelection().removeAllRanges();
      getSelection().addRange(range);
      var s = getSelection().toString();
      getSelection().removeAllRanges();
      return s;
    }
    var before = selected();
    var rows = evPretty.wrap(pre, 16);
    eq(rows, [3]);
    eq(pre.textContent, text);
    eq(pre.querySelectorAll('.wrap-br').length, 2);
    eq(pre.querySelectorAll('.wrap-hang').length, 2);
    eq(selected(), before, 'the marks are not selected text');
    eq(evPretty.wrap(pre, 16), [3], 'wrapping again replaces the breaks');
    eq(pre.querySelectorAll('.wrap-br').length, 2);
    evPretty.unwrap(pre);
    eq(pre.querySelectorAll('.wrap-br, .wrap-hang').length, 0);
    eq(pre.textContent, text);
    pre.remove();
  });

  test('Fold ranges follow indentation; closing lines and trailing blanks stay out', function () {
    eq(evPretty.foldRanges(['{', '  "a": [', '    1', '  ],', '  "b": 2', '}']), [4, 2, -1, -1, -1, -1]);
    eq(evPretty.foldRanges(['server:', '  host: x', '', '  port: 1', '', 'list:', '  - a', '  - b']),
       [3, -1, -1, -1, -1, 7, -1, -1]);
    eq(evPretty.foldRanges(['a', 'b', '']), [-1, -1, -1]);
  });

  test('JSON Lines: shown as written, each line checked', function () {
    var v = view('{"a":1}\n\n[2]\n{bad}\n"x"\n', 'log.jsonl');
    eq(shown(v), '{"a":1}\n\n[2]\n{bad}\n"x"\n');
    eq(v.language, 'json');
    ok(/^One line is not valid JSON; the first is line 4: /.test(v.error), v.error);
    eq(view('1\n2\n', 'x.ndjson').error, undefined);
  });

  test('INI and TOML fold by section; properties and .env as written', function () {
    var v = view('; top\n[a]\nk = 1\n\n[[b]]\nx = [\n  1,\n]\n\n', 'x.toml');
    eq(v.language, 'ini');
    eq(v.folds, [-1, 2, -1, -1, 7, 6, -1, -1, -1]);
    eq(view('#c\nk=v\n', 'app.properties').language, 'properties');
    eq(evPretty.kindOf('.env', 'A=1'), 'properties');
    eq(evPretty.kindOf('x.INI', ''), 'ini');
    eq(view('[a]\nk=v\n', 'x.ini').language, 'ev-ini');
    eq(view('[a]\nk=v\n', 'x.ini').folds, [1, -1]);
  });

  test('INI: a key is all before the first =, a value is coloured only as a whole', function () {
    function spans(line) {
      var d = document.createElement('div');
      d.innerHTML = hljs.highlight(line, { language: 'ev-ini' }).value;
      return Array.prototype.map.call(d.querySelectorAll('span'), function (s) {
        return s.className.replace('hljs-', '') + ':' + s.textContent;
      });
    }
    eq(spans('user@host.example.org=412F6D'), ['attr:user@host.example.org']);
    eq(spans('host.example:22:ssh=ssh-ed25519%20255%20x'), ['attr:host.example:22:ssh']);
    eq(spans('ssh-ed25519@22:host=0x3c3e,0x41'), ['attr:ssh-ed25519@22:host']);
    eq(spans('List=a,agent-runner-on-x,"4b: root",yes'), ['attr:List', 'string:"4b: root"']);
    eq(spans('  Count = 41 '), ['attr:Count', 'number:41']);
    eq(spans('Mask=0x10001'), ['attr:Mask', 'number:0x10001']);
    eq(spans('Confirm=On'), ['attr:Confirm', 'literal:On']);
    eq(spans('Empty='), ['attr:Empty']);
    eq(spans('; comment = not a key'), ['comment:; comment = not a key']);
    eq(spans('[Configuration\\Interface]'), ['section:[Configuration\\Interface]']);
    eq(spans('Path=C:\\x;y #z'), ['attr:Path']);
  });
})();
