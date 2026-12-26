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

  function plain(b, size) { return evPretty.formatPlain(b, size === undefined ? b.length : size, evCharset.textEncoding); }
  function raw() { return new Uint8Array(Array.prototype.slice.call(arguments)); }

  test('A file of an unknown type is plain text: as written, no colours, no folding', function () {
    var v = plain(bytes('[s3]\r\ntype = s3\r\n  {"a": <b>}\r\n'));
    eq(shown(v), '[s3]\ntype = s3\n  {"a": <b>}\n');
    eq(v.language, 'none');
    eq(hljs.getLanguage('none'), undefined);
    eq(v.lineBreak, '\r\n');
    eq(v.error, undefined);
    eq(v.finalEmptyLine, true);
    ok(v.folds.every(function (e) { return e === -1; }));
  });

  test('Plain text in UTF-16, with and without a BOM', function () {
    eq(shown(plain(raw(0xFF, 0xFE, 0x61, 0, 0x0D, 1, 0x0A, 0))), 'a\u010d\n');
    eq(shown(plain(raw(0x61, 0, 0x62, 0, 0x63, 0, 0x0A, 0, 0x64, 0))), 'abc\nd\n');
    eq(shown(plain(raw(0, 0x61, 0, 0x62, 0, 0x63))), 'abc\n');
  });

  test('A file that is not text is shown as hex', function () {
    var v = plain(raw(0x4D, 0x5A, 0, 0xFF, 0x20, 0x7E, 0x7F, 0x3C, 1, 2, 3, 4, 5, 6, 7, 8, 0x41));
    eq(shown(v), '00000000  4D 5A 00 FF 20 7E 7F 3C  01 02 03 04 05 06 07 08  MZ.. ~.<........\n' +
                 '00000010  41                                                A\n');
    eq(v.numbered, false);
    eq(v.error, undefined);
    ok(/^00000000 {2}01 02 /.test(shown(plain(raw(1, 2, 3, 4, 5, 6)))), 'control characters without a zero');
    ok(/^\x1b\[31mred/.test(shown(plain(bytes('\x1b[31mred\x1b[0m\n')))), 'terminal colours are text');
  });

  test('Of a large file only the start is shown, whole lines and characters, and it says so', function () {
    var v = plain(bytes('one\ntwo \u017elu\u0165').subarray(0, 9), 5000000);
    eq(shown(v), 'one\n');
    eq(v.error, 'Only the first 4 bytes of 4.8 MB are shown.');
    v = plain(bytes('\u017elu\u0165').subarray(0, 5), 100);
    eq(shown(v), '\u017elu\n');
    v = plain(new Uint8Array(1048576 + 16), 3 * 1048576);
    eq(v.error, 'Only the first 1.0 MB of 3.0 MB are shown.');
    eq(v.chunks.reduce(function (n, c) { return n + c.lines; }, 0), 65537);
  });

  test('A view of only the start of a file says so to Copy, as text and as hex', function () {
    var b = bytes('one\ntwo\n');
    ['text', 'hex'].forEach(function (mode) {
      eq(evPretty.formatPlain(b, 5000000, evCharset.textEncoding, { mode: mode }).cut, true);
      eq(evPretty.formatPlain(b, b.length, evCharset.textEncoding, { mode: mode }).cut, false);
    });
  });

  test('An empty file of an unknown type says it is empty', function () {
    eq(plain(raw()).error, 'The file is empty.');
    eq(plain(raw()).chunks.length, 0);
  });

  function chosen(b, choice) { return evPretty.formatPlain(b, b.length, evCharset.textEncoding, choice); }

  test('Hex columns are told apart, spaces marked among the characters only', function () {
    var text = plain(bytes('\0a <b>  &' + 'x'.repeat(8))).chunks[0].text, html = evPretty.hexHtml(text);
    var pre = document.createElement('pre');
    pre.innerHTML = html;
    eq(pre.textContent, text);
    var lines = html.split('\n');
    eq(lines[0], '<span class="h-off">00000000</span>  00 61 20 3C 62 3E 20 20  26 78 78 78 78 78 78 78  ' +
       '<span class="h-chr">.a<span class="w sp"> </span>&lt;b&gt;<span class="w sp">  </span>&amp;xxxxxxx</span>');
    eq(lines[1], '<span class="h-off">00000010</span>  78 ' + ' '.repeat(47) + '<span class="h-chr">x</span>');
  });

  test('Text or hex by choice, whatever was detected', function () {
    var v = chosen(bytes('ab\n'), { mode: 'hex' });
    ok(/^00000000 {2}61 62 0A /.test(shown(v)));
    eq(v.mode, 'hex');
    v = chosen(raw(0x61, 0x62, 0, 1, 2, 0x63), { mode: 'text' });
    eq(shown(v), 'ab\0\x01\x02c\n');
    eq(v.mode, 'text');
    eq(plain(raw(0, 1, 2)).mode, 'hex');
  });

  test('The encoding by choice', function () {
    var v = chosen(raw(0xE8, 0x0A), { encoding: 'windows-1250' });
    eq(shown(v), '\u010d\n');
    ok(/^windows-1250 \(chosen\)/.test(v.info), v.info);
    eq(shown(chosen(raw(0xE8, 0x0A), { encoding: 'windows-1251' })), '\u0438\n');
    ok(/^utf-8 \(detected\) \u00B7 CRLF \u00B7 4 bytes$/.test(plain(bytes('ab\r\n')).info));
  });

  test('Line breaks by choice: the others stay in the line as symbols, Copy gives the file', function () {
    var b = bytes('a\r\nb\nc\rd');
    var v = plain(b);
    eq(shown(v), 'a\nb\nc\nd\n');
    ok(v.info.indexOf('CRLF 1, LF 1, CR 1') > 0, v.info);
    eq(shown(chosen(b, { breaks: 'crlf' })), 'a\nb\u240Ac\u240Dd\n');
    eq(shown(chosen(b, { breaks: 'lf' })), 'a\u240D\nb\nc\u240Dd\n');
    eq(shown(chosen(b, { breaks: 'cr' })), 'a\n\u240Ab\u240Ac\nd\n');
    eq(chosen(b, { breaks: 'cr' }).raw, 'a\r\nb\nc\rd');
  });

  test('The bar: the path opens the menu, the choices show the file again', function () {
    var bar = document.createElement('div'), menus = 0, choices = [];
    document.body.appendChild(bar);
    evPretty.fileBar(bar, 'C:\\Data\\<b>&amp;\u202Efdp.conf', function () { menus++; }, function (c) {
      choices.push([c.mode, c.encoding, c.breaks].join('/'));
      return chosen(bytes('a\n'), c);
    });
    var link = bar.querySelector('a');
    eq(link.textContent, 'C:\\Data\\<b>&amp;fdp.conf');
    eq(bar.querySelector('b'), null);
    eq(link.dispatchEvent(new MouseEvent('contextmenu', { cancelable: true })), false, 'no engine menu');
    link.click();
    eq(menus, 2);
    var selects = bar.querySelectorAll('select'), modes = bar.querySelectorAll('.modes button');
    selects[0].value = 'windows-1250';
    selects[0].dispatchEvent(new Event('change'));
    selects[1].value = 'lf';
    selects[1].dispatchEvent(new Event('change'));
    modes[1].click();
    eq(choices.join(' '), '// /windows-1250/ /windows-1250/lf hex/windows-1250/lf');
    eq(modes[1].getAttribute('aria-pressed'), 'true');
    ok(selects[0].disabled && selects[1].disabled);
    modes[0].click();
    ok(!selects[0].disabled);
    bar.remove();
    document.documentElement.style.removeProperty('--bar');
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
