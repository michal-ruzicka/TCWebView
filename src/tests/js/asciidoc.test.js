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
})();
