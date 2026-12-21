// E-mail view (src/assets/eml/eml.js).
(function () {
  'use strict';

  test('E-mail: bidi controls are dropped from headers and attachment names', function () {
    var content = document.createElement('div');
    content.id = 'content';
    document.body.appendChild(content);
    try {
      emlRenderer.renderEmail({
        subject: 'Meadow Hill ‮report',
        from: { name: 'Station⁦ Desk⁩', address: 'desk@station.example' },
        text: 'Readings attached.',
        attachments: [{ filename: 'invoice‮fdp.exe', mimeType: 'application/octet-stream',
                        content: new Uint8Array([1, 2, 3]) }]
      });
      eq(content.querySelector('.save-link').textContent, 'invoicefdp.exe');
      var header = content.querySelector('.header').textContent;
      ok(header.indexOf('Meadow Hill report') >= 0, 'subject without U+202E');
      ok(header.indexOf('Station Desk <desk@station.example>') >= 0, 'sender without isolates');
      ok(!/[‪-‮⁦-⁩]/.test(content.textContent), 'no bidi control left');
    } finally {
      content.remove();
    }
  });
})();
