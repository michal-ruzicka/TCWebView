// CSV viewer logic (src/assets/csv/table.js).
(function () {
  'use strict';

  test('Encoding: BOM, then valid UTF-8, then the setting, then detection, then the ANSI code page', function () {
    eq(evCsv.detectEncoding(new Uint8Array([0xEF, 0xBB, 0xBF, 0x61]), '', 'windows-1250').how, 'BOM');
    eq(evCsv.detectEncoding(bytes('žluť'), '', 'windows-1250').encoding, 'utf-8');
    eq(evCsv.detectEncoding(new Uint8Array([0x9E, 0x6C]), 'windows-1251', 'windows-1250').encoding, 'windows-1251');
    // Russian in Windows-1251 on a Central European system: detected.
    var ru = 'c4e0f2e03bd2e5ecefe5f0e0f2f3f0e03bc2e5f2e5f00a323032362d31322d31343b362c353bf1e5e2e5f0edfbe92c20f1e8ebfcedfbe90a323032362d31322d31353b342c303bf1e5e2e5f0ee2de7e0efe0e4edfbe90a323032362d31322d31363b372c353bfee6edfbe92c20f1ebe0e1fbe90a', b = new Uint8Array(ru.length / 2);
    for (var i = 0; i < b.length; i++) b[i] = parseInt(ru.substr(i * 2, 2), 16);
    eq(evCsv.detectEncoding(b, '', 'windows-1250'), { encoding: 'windows-1251', how: 'detected' });
    // Too little to tell apart from the ANSI code page, which gives the
    // same text: the ANSI code page.
    eq(evCsv.detectEncoding(new Uint8Array([0x9E, 0x6C]), '', 'windows-1250').encoding, 'windows-1250');
  });

  test('The delimiter is guessed; quoted delimiters stay in their cell', function () {
    var p = evCsv.parse('a;b;c\n1;"x;y";3\n4;5;6\n');
    eq(p.delimiter, ';');
    eq(p.rows, [['a', 'b', 'c'], ['1', 'x;y', '3'], ['4', '5', '6']]);
  });

  test('Each row can be had as written, for Copy', function () {
    var p = evCsv.parse('a;b\r\n1;"x;\r\ny"\r\n\r\n  \r\n 2;3\r\n"q""q";4');
    eq(p.rows, [['a', 'b'], ['1', 'x;\r\ny'], [' 2', '3'], ['q"q', '4']]);
    eq([0, 1, 2, 3].map(p.raw), ['a;b', '1;"x;\r\ny"', ' 2;3', '"q""q";4']);
    eq(p.lineBreak, '\r\n');
    eq(evCsv.parse('a,b\n1,2\n').lineBreak, '\n');
    eq(evCsv.parse('a,b\n"1,2', ',').errors.map(function (e) { return e.code + '@' + e.row; }), ['MissingQuotes@1']);
  });

  test('Column types: both decimal notations, Czech and ISO dates, text', function () {
    var rows = [['h1', 'h2', 'h3', 'h4', 'h5'],
                ['1,234.5', '1 234,5 Kč', '1. 2. 2026', '2026-02-01', 'item 2'],
                ['12', '0,5', '31.12.2025', '2025-12-31', 'item 10']];
    eq([0, 1, 2, 3, 4].map(function (c) { return evCsv.columnType(rows, c, 1); }),
       ['number', 'number-comma', 'date-dmy', 'date-iso', 'text']);
  });

  test('Sorting: numbers by value, dates by time, text naturally, empty cells last', function () {
    var rows = [['n', 'd', 't'], ['10', '2.1.2026', 'item 10'], ['', '1.1.2026', ''], ['9', '', 'item 2']];
    eq(evCsv.sortOrder(rows, 1, 0, 'number', true), [3, 1, 2]);
    eq(evCsv.sortOrder(rows, 1, 1, 'date-dmy', true), [2, 1, 3]);
    eq(evCsv.sortOrder(rows, 1, 2, 'text', true), [3, 1, 2]);
    eq(evCsv.sortOrder(rows, 1, 0, 'number', false), [1, 3, 2]);
  });

  test('Column filters: contains, equals, not, and comparisons by the column type', function () {
    var keep = function (expr, type, values) {
      var f = evCsv.cellFilter(expr, type);
      return values.filter(function (v) { return f(v); });
    };
    var bools = ['true', 'FALSE', 'false ', '', 'falsely'];
    eq(evCsv.cellFilter('  ', 'text'), null);
    eq(keep('false', 'text', bools), ['FALSE', 'false ', 'falsely']);
    eq(keep('=false', 'text', bools), ['FALSE', 'false ']);
    eq(keep('!=false', 'text', bools), ['true', '', 'falsely']);
    eq(keep('!false', 'text', bools), ['true', '']);
    eq(keep('=', 'text', bools), ['']);
    eq(keep('!', 'text', bools), ['true', 'FALSE', 'false ', 'falsely']);
    eq(keep('>9', 'number', ['10', '9', '1,000.5', '', '8.5']), ['10', '1,000.5']);
    eq(keep('<=1 234,5', 'number-comma', ['1 234,5', '1 234,6', '12,5']), ['1 234,5', '12,5']);
    eq(keep('>=8. 12. 2026', 'date-dmy', ['7.12.2026', '8.12.2026', '13. 12. 2026', '']), ['8.12.2026', '13. 12. 2026']);
    eq(keep('<2026-12-10', 'date-iso', ['2026-12-09 23:00', '2026-12-10 00:00', '2026-11-30']), ['2026-12-09 23:00', '2026-11-30']);
    eq(keep('>abc', 'number', ['1', '2']), []);
  });

  test('Column filters: several values with |, the value list and back', function () {
    var keep = function (expr, type, values) {
      var f = evCsv.cellFilter(expr, type);
      return values.filter(function (v) { return f(v); });
    };
    var v = ['red', 'green', 'blue', 'a|b', '', 'Red'];
    eq(keep('=red|=blue', 'text', v), ['red', 'blue', 'Red']);
    eq(keep('!=red|!=blue', 'text', v), ['green', 'a|b', '']);
    eq(keep('=a\\|b|=', 'text', v), ['a|b', '']);
    eq(keep('e|!=green', 'text', v), ['red', 'blue', 'Red']);
    eq(keep('<2|>9', 'number', ['1', '5', '10']), ['1', '10']);
    eq(evCsv.cellFilter(' | ', 'text'), null);
    eq(evCsv.filterValues('=Red|=a\\|b|='), { keep: true, values: ['red', 'a|b', ''] });
    eq(evCsv.filterValues('!=green'), { keep: false, values: ['green'] });
    eq(evCsv.filterValues('=red|!=blue'), null);
    eq(evCsv.filterValues('gr'), null);
    var all = ['a', 'b', 'c', 'd|e', ''];
    eq(evCsv.valuesFilter(all, all), '');
    eq(evCsv.valuesFilter(all, ['a', 'd|e']), '=a|=d\\|e');
    eq(evCsv.valuesFilter(all, ['a', 'b', 'c', 'd|e']), '!=');
    eq(evCsv.valuesFilter(all, []), '!=a|!=b|!=c|!=d\\|e|!=');
    eq(keep(evCsv.valuesFilter(all, ['b', '']), 'text', all), ['b', '']);
  });

  test('A first row of distinct labels over numbers is a header; numbers are not', function () {
    eq(evCsv.looksLikeHeader([['name', 'count'], ['a', '1'], ['b', '2']]), true);
    eq(evCsv.looksLikeHeader([['1', '2'], ['3', '4']]), false);
    eq(evCsv.looksLikeHeader([['a', 'b']]), false);
  });
})();
