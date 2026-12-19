// Jupyter notebook rendering (src/assets/notebook/notebook.js).
(function () {
  'use strict';

  function view(nb) {
    var root = document.createElement('div');
    evNotebook.render(evNotebook.parse(JSON.stringify(nb)), root, {
      markdown: function (md) { return '<p>' + md + '</p>'; },
      highlight: function () { return null; },
      sanitize: evSanitize
    });
    return root;
  }

  test('nbformat 4: sources as lists of lines, counts, the kernel language', function () {
    var nb = evNotebook.parse(JSON.stringify({ nbformat: 4, metadata: { kernelspec: { language: 'R' } },
      cells: [{ cell_type: 'code', execution_count: 3, source: ['a <- 1\n', 'a'], outputs: [] }] }));
    eq(nb.language, 'r');
    eq(nb.cells[0].source, 'a <- 1\na');
    eq(nb.cells[0].count, 3);
  });

  test('nbformat 3: worksheets, input, heading cells and pyout bundles', function () {
    var nb = evNotebook.parse(JSON.stringify({ nbformat: 3, metadata: {}, worksheets: [{ cells: [
      { cell_type: 'heading', level: 2, source: 'Title' },
      { cell_type: 'code', input: 'x', prompt_number: 1,
        outputs: [{ output_type: 'pyout', prompt_number: 1, text: ['42'] }] }] }] }));
    eq(nb.cells[0].type, 'markdown');
    eq(nb.cells[0].source, '## Title');
    eq(nb.cells[1].outputs[0].type, 'execute_result');
    eq(nb.cells[1].outputs[0].data['text/plain'], ['42']);
  });

  test('Not a notebook: the error names it, nothing breaks', function () {
    ok(/Not a valid notebook/.test(evNotebook.parse('{"cells": ').error));
    ok(/no cells/.test(evNotebook.parse('{}').error));
  });

  test('Outputs: streams, results, the best of a bundle, tracebacks without colour codes', function () {
    var root = view({ cells: [{ cell_type: 'code', execution_count: 1, source: 'x', outputs: [
      { output_type: 'stream', name: 'stderr', text: 'warn\n' },
      { output_type: 'execute_result', execution_count: 1, data: { 'text/plain': '1', 'text/html': '<b>1</b>' } },
      { output_type: 'error', ename: 'E', evalue: 'v', traceback: ['\u001b[0;31mE\u001b[0m: v'] }] }] });
    eq(root.querySelector('pre.stderr').textContent, 'warn\n');
    eq(root.querySelector('.html').innerHTML, '<b>1</b>');
    eq(root.querySelectorAll('.prompt')[2].textContent, 'Out[1]:');
    eq(root.querySelector('pre.error').textContent, 'E: v');
  });

  test('Nothing runs: scripts and handlers in outputs and Markdown are removed', function () {
    var root = view({ cells: [
      { cell_type: 'markdown', source: '<img src=x onerror="alert(1)"><script>alert(2)</script>' },
      { cell_type: 'code', source: '', outputs: [{ output_type: 'display_data',
        data: { 'text/html': '<a href="javascript:alert(3)">a</a><iframe></iframe>' } }] }] });
    eq(root.querySelectorAll('script, iframe, [onerror]').length, 0);
    ok(!/javascript:/.test(root.innerHTML));
  });

  test('Images: base64 becomes a data: URL, anything else is refused', function () {
    var root = view({ cells: [{ cell_type: 'code', source: '', outputs: [
      { output_type: 'display_data', data: { 'image/png': 'iVBORw0K\nGgo=\n' } },
      { output_type: 'display_data', data: { 'image/png': '"><script>' } }] }] });
    eq(root.querySelector('img').getAttribute('src'), 'data:image/png;base64,iVBORw0KGgo=');
    eq(root.querySelectorAll('img').length, 1);
  });

  test('Markdown: maths is kept from Markdown, attachments become data: URLs', function () {
    var m = evNotebook.protectMath('a $x_1 * y_2$ b `$c$` $$\\frac{a}{b}$$');
    ok(m.text.indexOf('x_1') < 0 && m.text.indexOf('`$c$`') > 0);
    eq(m.restore(m.text), 'a $x_1 * y_2$ b `$c$` $$\\frac{a}{b}$$');
    var lt = evNotebook.protectMath('$a<b$');
    eq(lt.restore(lt.text), '$a&lt;b$');
    eq(evNotebook.withAttachments('![p](attachment:p.png)', { 'p.png': { 'image/png': 'AAAA' } }),
       '![p](data:image/png;base64,AAAA)');
  });
})();
