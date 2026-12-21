// rst-compiler's browser build (rst/rst-compiler.js, its npm release's
// dist/index.umd.cjs) takes its two dependencies from globals: KaTeX and
// Shiki. Neither is shipped; these stand in for them.
//
// KaTeX: rst-compiler typesets `.. math::` and :math:`...` itself with
// katex.renderToString. Here that call returns the TeX as escaped text,
// in a <div class="formula"> or <span class="formula">, and the loader
// hands it to MathJax (evRstMath), as the Markdown viewer does: one maths
// engine for every format.
//
// Shiki: code blocks are highlighted with highlight.js by the loader, and
// rst-compiler only calls Shiki when a document is compiled with its
// Shiki option, which the loader never sets. What it reads regardless is
// the list of Shiki's languages, to tell a code tab's language from its
// label (`.. tab::`); with an empty list a tab keeps its whole label.
(function (global) {
  'use strict';

  function escapeHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
                    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  global.katex = Object.freeze({ renderToString: function (tex) { return escapeHtml(tex); } });
  global.shiki = Object.freeze({ bundledLanguagesInfo: Object.freeze([]) });

  // After rendering: each formula becomes TeX between MathJax's default
  // delimiters, \[ \] for a block and \( \) inline, and MathJax typesets
  // the page.
  global.evRstMath = function (root) {
    root.querySelectorAll('div.formula').forEach(function (el) {
      el.textContent = '\\[' + el.textContent.trim() + '\\]';
    });
    root.querySelectorAll('span.formula').forEach(function (el) {
      el.replaceWith(document.createTextNode('\\(' + el.textContent.trim() + '\\)'));
    });
    try {
      global.MathJax.startup.promise
        .then(function () { return global.MathJax.typesetPromise([root]); })
        .catch(function (e) { console.log('MathJax error:', e); });
    } catch (e) { console.log('MathJax error:', e); }
  };
})(window);
