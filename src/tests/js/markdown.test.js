// Markdown maths (src/assets/markdown/markdownExtension.js).
(function () {
  'use strict';

  function md(src) {
    return new marked.Marked({ extensions: [markdownMathExtension] }).parse(src);
  }

  test('Markdown maths: $...$ and $$...$$ reach MathJax untouched by Markdown', function () {
    eq(md('with $c = 243.12\\ \\text{\u00b0C}$.'), '<p>with \\(c = 243.12\\ \\text{&deg;C}\\).</p>\n');
    eq(md('$T_d$ and $a_1 * b_2$'), '<p>\\(T_d\\) and \\(a_1 * b_2\\)</p>\n');
    eq(md('$$\\gamma = \\frac{b\\,T}{c + T}$$'), '<p>\\[\\gamma = \\frac{b\\,T}{c + T}\\]</p>\n');
    eq(md('$$\na \\\\\nb\n$$'), '<p>\\[a \\\\\nb\\]</p>\n');
    eq(md('$x<y$'), '<p>\\(x&lt;y\\)</p>\n');
  });

  test('Markdown maths: prices, code and escaped dollars stay text', function () {
    eq(md('from $5 to $10'), '<p>from $5 to $10</p>\n');
    eq(md('costs $ 5 and $ 6'), '<p>costs $ 5 and $ 6</p>\n');
    eq(md('$5$10'), '<p>$5$10</p>\n');
    eq(md('`$x$` and \\$y\\$'), '<p><code>$x$</code> and $y$</p>\n');
    eq(md('```\n$x$\n```'), '<pre><code>$x$\n</code></pre>\n');
    eq(md('$$\na\n\nb\n$$'), '<p>$$\na</p>\n<p>b\n$$</p>\n');
  });
})();
