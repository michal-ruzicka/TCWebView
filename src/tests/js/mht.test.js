// MHT archives (src/assets/mhtml/mht.js).
(function () {
  'use strict';

  function bytes(s) {
    var b = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    return b;
  }

  // A page with a stylesheet (behind folded headers, as Internet Explorer
  // wrote them), an image by cid: and one by location, in a nested
  // multipart/alternative, quoted-printable.
  var ARCHIVE = [
    'MIME-Version: 1.0',
    'Content-Type: multipart/related; type="text/html";',
    '\tboundary="outer"',
    '',
    'preamble',
    '--outer',
    'Content-Type: multipart/alternative; boundary="inner"',
    '',
    '--inner',
    'Content-Type: text/html;',
    '\tcharset="windows-1250"',
    'Content-Transfer-Encoding: quoted-printable',
    'Content-Location: https://station.example/a/index.html',
    '',
    '<html><head><link rel=3D"stylesheet" href=3D" style.css "></head>',
    '<body><p>P=F8=EDli=9A</p><img src=3D"cid:logo@x"><img src=3D"/a/dot.png"></body></html>',
    '--inner--',
    '--outer',
    'Content-Type: text/css;',
    '\tcharset="utf-8"',
    'Content-Location: https://station.example/a/style.css',
    '',
    '@import url("more.css") print;',
    'body { background: url( \'dot.png\' ) }',
    '--outer',
    'Content-Type: text/css',
    'Content-Location: https://station.example/a/more.css',
    '',
    'h1 { color: red }',
    '--outer',
    'Content-Type: image/png',
    'Content-Transfer-Encoding: base64',
    'Content-ID: <logo@x>',
    '',
    'iVBORw0K',
    'GgoA',
    '--outer',
    'Content-Type: image/png',
    'Content-Transfer-Encoding: base64',
    'Content-Location: https://station.example/a/dot.png',
    '',
    'AAEC',
    '--outer--',
    'epilogue'
  ].join('\r\n');

  test('MHT: nested parts are found, headers unfolded, bodies decoded', function () {
    var a = evMht.parse(bytes(ARCHIVE));
    eq(a.parts.map(function (p) { return p.type; }).join(), 'text/html,text/css,text/css,image/png,image/png');
    eq(a.root.charset, 'windows-1250');
    eq(a.parts[3].id, 'logo@x');
    eq(Array.from(a.parts[4].bytes).join(), '0,1,2');
    eq(new TextDecoder().decode(a.parts[2].bytes), 'h1 { color: red }');
  });

  test('MHT: the page gets its files as data: URLs, stylesheets inline', function () {
    var div = document.createElement('div');
    div.innerHTML = evMht.html(evMht.parse(bytes(ARCHIVE)));
    eq(div.querySelector('p').textContent, 'Příliš');
    var imgs = div.querySelectorAll('img');
    eq(imgs[0].getAttribute('src'), 'data:image/png;base64,iVBORw0KGgoA');
    eq(imgs[1].getAttribute('src'), 'data:image/png;base64,AAEC');
    eq(div.querySelectorAll('link').length, 0);
    var css = div.querySelector('style').textContent;
    eq(css.indexOf('@media print{h1 { color: red }}') >= 0, true);
    eq(css.indexOf('url("data:image/png;base64,AAEC")') >= 0, true);
  });

  test('MHT: an encoding picked by hand wins over the declared one', function () {
    var div = document.createElement('div');
    div.innerHTML = evMht.html(evMht.parse(bytes(ARCHIVE)), 'windows-1252');
    eq(div.querySelector('p').textContent, 'Pøíliš');
  });

  test('MHT: the page part feeds auto-detection, with its declared charset', function () {
    var part = evMht.textPart(evMht.parse(bytes(ARCHIVE)));
    eq(part.declared, 'windows-1250');
    eq(Array.from(part.bytes).indexOf(0xF8) > 0, true);
  });

  test('MHT: a single-part page and a <meta> charset', function () {
    var a = evMht.parse(bytes('Content-Type: text/html\r\n\r\n<meta charset="utf-8"><p>\xC3\xA9t\xC3\xA9</p>'));
    var div = document.createElement('div');
    div.innerHTML = evMht.html(a);
    eq(div.querySelector('p').textContent, 'été');
    eq(evMht.textPart(a).declared, 'utf-8');
  });

  test('MHT: references outside the archive and loops of imports stay as written', function () {
    var a = evMht.parse(bytes([
      'Content-Type: multipart/related; boundary=b', '',
      '--b', 'Content-Type: text/html', 'Content-Location: https://x.example/', '',
      '<img src="https://elsewhere.example/a.png"><style>@import "loop.css";</style>',
      '--b', 'Content-Type: text/css', 'Content-Location: https://x.example/loop.css', '',
      '@import "loop.css"; p { margin: 0 }',
      '--b--'].join('\r\n')));
    var div = document.createElement('div');
    div.innerHTML = evMht.html(a);
    eq(div.querySelector('img').getAttribute('src'), 'https://elsewhere.example/a.png');
    var css = div.querySelector('style').textContent;
    eq((css.match(/p \{ margin: 0 \}/g) || []).length, 4);
    eq((css.match(/@import "loop.css"/g) || []).length, 1);
  });

  test('MHT: a part type that is not a plain type/subtype becomes octet-stream', function () {
    var a = evMht.parse(bytes(['Content-Type: multipart/related; boundary=b', '',
      '--b', 'Content-Type: text/html', '', '<p style="background:url(x.png)">x</p>',
      '--b', 'Content-Type: image/png")}p{color:red', 'Content-Location: x.png', '', 'A',
      '--b--'].join('\r\n')));
    var div = document.createElement('div');
    div.innerHTML = evMht.html(a);
    eq(div.querySelector('p').getAttribute('style'), 'background:url("data:application/octet-stream;base64,QQ==")');
  });

  test('MHT: an archive with no boundary or no page gives no page', function () {
    eq(evMht.html(evMht.parse(bytes('Content-Type: multipart/related\r\n\r\nx'))), '');
    eq(evMht.parse(bytes('Content-Type: multipart/related\r\n\r\nx')).root, null);
  });
})();
