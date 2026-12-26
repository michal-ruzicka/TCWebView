// A minimal test runner for the loaders' JavaScript, run in a headless
// browser (src/tools/run-js-tests.ps1 with Edge on Windows,
// src/tools/run_js_tests.py with Chrome or Chromium elsewhere). Tests run
// synchronously while the page loads; the result goes into
// <pre id="result">, whose first line is "PASS <n>" or "FAIL <n>".
(function (global) {
  'use strict';
  var tests = [];

  global.test = function (name, fn) { tests.push({ name: name, fn: fn }); };

  function show(v) {
    try { return JSON.stringify(v); } catch (e) { return String(v); }
  }
  global.eq = function (actual, expected, what) {
    if (show(actual) !== show(expected))
      throw new Error((what ? what + ': ' : '') + 'expected ' + show(expected) + ', got ' + show(actual));
  };
  global.ok = function (cond, what) {
    if (!cond) throw new Error(what || 'expected true');
  };
  // UTF-8 bytes of a string, as the loaders receive a file.
  global.bytes = function (s) { return new TextEncoder().encode(s); };

  // A test may be async. Its promise is awaited, or a failure in it would
  // go unnoticed; one that never settles leaves no result, which the
  // runners take for a failure.
  global.runTests = async function () {
    var failed = [], passed = 0;
    for (var i = 0; i < tests.length; i++) {
      try { await tests[i].fn(); passed++; }
      catch (e) { failed.push(tests[i].name + ': ' + (e && e.message || e)); }
    }
    var out = document.getElementById('result');
    out.textContent = (failed.length ? 'FAIL ' + failed.length : 'PASS ' + passed) +
      ' of ' + tests.length + '\n' + failed.join('\n');
    // The same result on the console, URI-encoded to stay one line: the
    // runners read it from the browser's log file when --dump-dom gives
    // nothing on stdout, as headless Edge on Windows has been seen to do.
    if (global.console) console.log('EV-JS-TESTS ' + encodeURIComponent(out.textContent));
  };
})(window);
