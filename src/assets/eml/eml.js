(function () {
  'use strict';

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // Bidi embeddings, overrides and isolates (U+202A-U+202E, U+2066-U+2069)
  // in a name or header can make "invoice\u202Efdp.exe" read as
  // "invoiceexe.pdf"; they are dropped from everything the header block
  // and the attachment list show. The body is the mail's own text.
  function stripBidi(s) {
    return String(s == null ? '' : s).replace(/[\u202A-\u202E\u2066-\u2069]/g, '');
  }

  function addressText(a) {
    if (!a) return '';
    if (a.group && a.group.length) return a.group.map(addressText).join(', ');
    if (a.address) return a.name ? a.name + ' <' + a.address + '>' : a.address;
    return a.name || '';
  }

  function formatDate(date) {
    if (!date) return '';
    try { return new Date(date).toLocaleString(); } catch (e) { return String(date); }
  }

  function bytesToBase64(bytes) {
    var u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    var bin = '';
    var chunk = 0x8000;
    for (var i = 0; i < u8.length; i += chunk) {
      bin += String.fromCharCode.apply(null, u8.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  // URL-safe base64 for the save messages: the host's decoder takes this
  // alphabet.
  function bytesToUrlSafeBase64(bytes) {
    return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_');
  }

  function normalizeCid(id) {
    return String(id || '').replace(/^<|>$/g, '').trim();
  }

  function inlineCidImages(html, attachments) {
    if (!html) return html;
    var cidMap = {};
    (attachments || []).forEach(function (att) {
      if (att.related && att.contentId && att.content) {
        var mime = att.mimeType || 'application/octet-stream';
        var dataUri = 'data:' + mime + ';base64,' + bytesToBase64(att.content);
        cidMap[normalizeCid(att.contentId)] = dataUri;
      }
    });
    return html.replace(/\bcid:([^"'\s)>]+)/gi, function (m, cid) {
      var id = normalizeCid(cid);
      return cidMap[id] || m;
    });
  }

  function attachmentSize(att) {
    if (!att.content) return 0;
    if (typeof att.content === 'string') return att.content.length;
    return att.content.byteLength || 0;
  }

  function formatSize(bytes) {
    if (!bytes) return '';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / 1048576).toFixed(1) + ' MB';
  }

  // Strip characters that would corrupt the "CMD_SAVE|name|payload"
  // message or are unsafe as a filesystem name.
  function sanitizeFilename(name) {
    return stripBidi(name)
      .replace(/[|"\r\n\t]/g, '_')
      .replace(/[\\/]/g, '_')
      .replace(/^[. ]+/, '')
      .replace(/[. ]+$/, '')
      || 'attachment';
  }

  // A part without a file name is listed and saved as "attachment" with
  // the extension of its type, so the saved file opens with its program.
  var EXT_BY_TYPE = {
    'text/calendar': 'ics', 'application/ics': 'ics', 'text/plain': 'txt',
    'text/html': 'html', 'text/csv': 'csv', 'message/rfc822': 'eml',
    'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg',
    'image/gif': 'gif'
  };
  function attachmentName(att) {
    if (att.filename) return sanitizeFilename(att.filename);
    var ext = EXT_BY_TYPE[String(att.mimeType || '').toLowerCase()];
    return 'attachment' + (ext ? '.' + ext : '');
  }

  function isCalendar(att) {
    var t = String(att.mimeType || '').toLowerCase();
    return t === 'text/calendar' || t === 'application/ics';
  }
  function sameContent(a, b) {
    var x = a.content, y = b.content;
    if (!x || !y || typeof x === 'string' || typeof y === 'string') return x === y;
    x = new Uint8Array(x.buffer || x, x.byteOffset || 0, x.byteLength);
    y = new Uint8Array(y.buffer || y, y.byteOffset || 0, y.byteLength);
    if (x.length !== y.length) return false;
    for (var i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
    return true;
  }

  // The attachments worth listing. An invitation from Outlook or Gmail
  // carries the event twice: as an unnamed text/calendar alternative of
  // the body (what mail programs show with Accept / Decline) and as a
  // named .ics attachment. The unnamed copy is left out when a named
  // calendar attachment has the same content.
  function listedAttachments(email) {
    var atts = (email.attachments || []).filter(function (a) { return !a.related; });
    return atts.filter(function (a) {
      if (a.filename || !isCalendar(a)) return true;
      return !atts.some(function (b) { return b !== a && b.filename && isCalendar(b) && sameContent(a, b); });
    });
  }

  function headerRow(label, value) {
    if (!value) return '';
    return '<div class="row"><span class="label">' + escapeHtml(label) +
           '</span><span class="value">' + escapeHtml(stripBidi(value)) + '</span></div>';
  }

  function headerBlock(email) {
    var rows = '';
    rows += headerRow('Subject', email.subject);
    rows += headerRow('From', addressText(email.from));
    if (email.to && email.to.length) rows += headerRow('To', email.to.map(addressText).join(', '));
    if (email.cc && email.cc.length) rows += headerRow('Cc', email.cc.map(addressText).join(', '));
    rows += headerRow('Date', formatDate(email.date));
    if (!rows) return '';
    return '<div class="header">' + rows + '</div>';
  }

  function setSaveStatus(status, message) {
    var el = document.getElementById('save-status');
    if (!el) return;
    var cls = status === 'ok' ? 'save-ok' : (status === 'error' ? 'save-error' : 'save-info');
    el.className = cls;
    el.textContent = message || '';
  }

  function saveAttachment(att) {
    if (!att || !att.content) return;
    var b64 = bytesToUrlSafeBase64(att.content);
    var name = attachmentName(att);
    var msg = 'CMD_SAVE|' + name + '|' + b64;
    try {
      if (window.chrome && window.chrome.webview) {
        window.chrome.webview.postMessage(msg);
      } else {
        setSaveStatus('error', 'Cannot save: host bridge unavailable.');
      }
    } catch (e) {
      setSaveStatus('error', 'Cannot save from this view.');
    }
  }

  // Every attachment into one folder, picked once (host: CMD_SAVEALL).
  function saveAll(atts) {
    var withContent = atts.filter(function (a) { return a.content && attachmentSize(a); });
    if (!withContent.length) return;
    var msg = 'CMD_SAVEALL';
    withContent.forEach(function (a) { msg += '|' + attachmentName(a) + '|' + bytesToUrlSafeBase64(a.content); });
    try {
      if (window.chrome && window.chrome.webview) {
        setSaveStatus('info', 'Choose a folder for ' + withContent.length + ' attachments...');
        window.chrome.webview.postMessage(msg);
      } else {
        setSaveStatus('error', 'Cannot save: host bridge unavailable.');
      }
    } catch (e) {
      setSaveStatus('error', 'Cannot save from this view.');
    }
  }

  function attListItem(att, index) {
    var name = attachmentName(att);
    var size = formatSize(attachmentSize(att));
    var meta = att.mimeType || '';
    if (size) meta = meta ? meta + ', ' + size : size;
    var metaHtml = meta ? ' <span class="meta">(' + escapeHtml(meta) + ')</span>' : '';
    return '<li><button type="button" class="save-link" data-index="' + index + '">' +
           escapeHtml(name) + '</button>' + metaHtml + '</li>';
  }

  function attachmentList(atts) {
    if (!atts.length) return '';
    var items = atts.map(attListItem).join('');
    var all = atts.length > 1
      ? ' <button type="button" class="save-all" id="save-all">Save all ' + atts.length + '\u2026</button>' : '';
    return '<div class="attachments"><h3>Attachments' + all + '</h3><ul>' + items +
           '</ul><div class="save-status" id="save-status"></div></div>';
  }

  // Host -> loader-side result callback (invoked via ExecuteScript). The
  // `&&` guard makes this a no-op when the callback is absent, keeping
  // rollback backward-compatible.
  window.__emlSaveResult = function (status, message) {
    setSaveStatus(status, message);
  };

  // Body-only rebuild shared by renderEmail and the page-side encoding
  // executor (loader.html's window.__evEncodingApply): a re-decode must
  // swap only the body region, leaving the header block and attachment
  // list untouched. HTML bodies get their cid: images inlined; text
  // bodies are escaped into .text-body — mirroring renderEmail's selection.
  function applyBody(html, isHtml, attachments) {
    var bodyInner;
    if (html) {
      // HTML bodies are sanitised: an e-mail must not run script here.
      bodyInner = isHtml
        ? evSanitize(inlineCidImages(String(html), attachments))
        : '<div class="text-body">' + escapeHtml(html) + '</div>';
    } else {
      bodyInner = '';
    }
    var bodyEl = document.querySelector('#content .message > .body');
    if (bodyEl) {
      bodyEl.innerHTML = bodyInner;
      return;
    }
    document.getElementById('content').innerHTML =
      '<div class="message"><div class="body">' + bodyInner + '</div></div>';
  }

  function renderEmail(email) {
    var header = headerBlock(email);
    var atts = listedAttachments(email);
    var attsHtml = attachmentList(atts);
    document.getElementById('content').innerHTML =
      '<div class="message">' + header + '<div class="body"></div>' + attsHtml + '</div>';
    applyBody(email.html || email.text, !!email.html, email.attachments);
    wireAttachmentButtons(atts);
  }

  function wireAttachmentButtons(atts) {
    var all = document.getElementById('save-all');
    if (all) all.addEventListener('click', function () { saveAll(atts); });
    var saveEls = document.querySelectorAll('.save-link');
    for (var i = 0; i < saveEls.length; i++) {
      var idx = parseInt(saveEls[i].getAttribute('data-index'), 10);
      var att = atts[idx];
      if (!att) continue;
      saveEls[i].addEventListener('click', (function (a) {
        return function () { saveAttachment(a); };
      })(att));
    }
  }

  function renderRawText(text) {
    document.getElementById('content').innerHTML =
      '<div class="message"><div class="body"><pre>' + escapeHtml(text) + '</pre></div></div>';
  }

  window.emlRenderer = { renderEmail: renderEmail, renderRawText: renderRawText, applyBody: applyBody };
})();