// Asciidoctor.js (src/assets/asciidoctor/asciidoctor.js): its ES module,
// turned into a classic script by src/tools/fetch_assets.py, must load in
// the browser and give the loader the API it calls. Conversion itself is
// asynchronous, which this runner does not wait for.
(function () {
  'use strict';

  test('Asciidoctor.js loads as a classic script', function () {
    eq(typeof Asciidoctor.convert, 'function');
    eq(typeof Asciidoctor.load, 'function');
    ok(/^4\./.test(Asciidoctor.getVersion()), 'version ' + Asciidoctor.getVersion());
    ok(Asciidoctor.convert('== A *title*') instanceof Promise, 'convert returns a promise');
  });
  // src/assets/asciidoctor/listings.js: highlight.js must not flatten a
  // callout badge to "(1)". The markup is Asciidoctor's for :icons: font.
  test('AsciiDoc: highlighted listings keep their callout badges', function () {
    var root = document.createElement('div');
    root.innerHTML = '<pre class="highlight"><code class="language-python" data-lang="python">' +
      'logger.run(every=&quot;1h&quot;)  # <i class="conum" data-value="1"></i><b>(1)</b>\n' +
      'x = 2 <b class="conum">(2)</b></code></pre>';
    evHighlightListings(root);
    var code = root.querySelector('code');
    ok(code.classList.contains('hljs'), 'highlighted');
    ok(code.querySelector('.hljs-string'), 'string coloured');
    eq(code.querySelectorAll('i.conum[data-value="1"]').length, 1);
    eq(code.querySelectorAll('b.conum').length, 1);
    eq(code.textContent, 'logger.run(every="1h")  # (1)\nx = 2 (2)');
    ok(!/[\uE000-\uF8FF]/.test(code.innerHTML), 'no marker left');
  });

  test('AsciiDoc: a listing already using the markers stays as written', function () {
    var root = document.createElement('div');
    root.innerHTML = '<pre><code class="language-python">s = "\uE000" <b class="conum">(1)</b></code></pre>';
    evHighlightListings(root);
    eq(root.querySelector('code').innerHTML, 's = "\uE000" <b class="conum">(1)</b>');
  });
})();
