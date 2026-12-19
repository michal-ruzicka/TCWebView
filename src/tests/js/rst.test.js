// reStructuredText maths (src/assets/rst/compiler-globals.js): rst-compiler's
// KaTeX calls give escaped TeX, which evRstMath puts between MathJax's
// delimiters.
(function () {
  'use strict';

  test('RST: maths reaches MathJax as TeX, escaped, block and inline', function () {
    var src = 'Text :math:`a<b` here.\n\n.. math::\n\n   x^2 & <y>\n';
    var html = new RstCompiler.RstToHtmlCompiler().compile(src).body;
    var root = document.createElement('div');
    root.innerHTML = evSanitize(html);
    eq(root.querySelectorAll('script, y').length, 0);
    var saved = window.MathJax;
    window.MathJax = undefined;                       // typesetting is MathJax's, not tested here
    try { evRstMath(root); } finally { window.MathJax = saved; }
    eq(root.querySelector('div.formula').textContent, '\\[x^2 & <y>\\]');
    eq(root.querySelector('span.formula'), null);
    eq(root.querySelector('p').textContent.trim(), 'Text \\(a<b\\) here.');
  });
})();
