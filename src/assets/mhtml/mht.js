// MHT / MHTML archives (RFC 2557: a MIME multipart/related message whose
// parts are a page and the files it uses) turned into one HTML document
// whose images, stylesheets and fonts are data: URLs, for the MHT
// loader. Only parsing and rewriting happen here: the caller sanitises
// the result (evSanitize) before showing it, and no part is ever run.
//
//   evMht.parse(bytes)       -> archive { parts, root }
//   evMht.html(archive, tag) -> the root page's markup (its <head> and
//                               <body> contents), in encoding `tag`, or
//                               the one it declares, or UTF-8
//   evMht.textPart(archive)  -> { bytes, declared } of the part whose
//                               encoding auto-detection should judge
(function (global) {
  'use strict';

  // ---- MIME ------------------------------------------------------------
  // The archive is handled as a "binary string", one character per byte,
  // so header and boundary searches are plain string searches.
  function binary(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i += 8192)
      s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    return s;
  }

  function bytesOf(bin) {
    var b = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i) & 0xFF;
    return b;
  }

  // Header block -> { lower-case name: value } (first occurrence wins),
  // folded lines unfolded.
  function headers(block) {
    var out = {};
    block.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/).forEach(function (line) {
      var i = line.indexOf(':');
      if (i > 0) {
        var name = line.slice(0, i).trim().toLowerCase();
        if (!(name in out)) out[name] = line.slice(i + 1).trim();
      }
    });
    return out;
  }

  // A parameter of a structured header value (boundary, charset, start).
  function param(value, name) {
    var m = new RegExp('(?:^|;)\\s*' + name + '\\s*=\\s*(?:"([^"]*)"|([^;\\s]*))', 'i').exec(value || '');
    return m ? (m[1] !== undefined ? m[1] : m[2]) : '';
  }

  function mediaType(value) {
    return (value || '').split(';')[0].trim().toLowerCase();
  }

  function transferDecode(body, encoding) {
    encoding = (encoding || '').trim().toLowerCase();
    if (encoding === 'base64') {
      try { return bytesOf(atob(body.replace(/[^A-Za-z0-9+/=]/g, ''))); } catch (e) { return new Uint8Array(0); }
    }
    if (encoding === 'quoted-printable')
      body = body.replace(/[ \t]+(\r?\n)/g, '$1').replace(/=\r?\n/g, '')
                 .replace(/=([0-9A-Fa-f]{2})/g, function (m, h) { return String.fromCharCode(parseInt(h, 16)); });
    return bytesOf(body);
  }

  // One MIME entity (headers and body, binary string); its leaf parts
  // are added to `parts`. Nested multiparts are walked, at most 8 deep.
  function entity(bin, parts, depth) {
    var sep = /\r?\n\r?\n/.exec(bin);
    var head = headers(sep ? bin.slice(0, sep.index) : bin);
    var body = sep ? bin.slice(sep.index + sep[0].length) : '';
    var type = mediaType(head['content-type']) || 'text/plain';
    if (/^multipart\//.test(type) || (type === 'message/rfc822' && depth === 0)) {
      if (type === 'message/rfc822') return entity(body, parts, depth + 1);
      var boundary = param(head['content-type'], 'boundary');
      if (!boundary || depth >= 8) return null;
      var delimiter = '--' + boundary, pieces = ('\n' + body).split('\n' + delimiter);
      for (var i = 1; i < pieces.length; i++) {
        var piece = pieces[i];
        if (piece.slice(0, 2) === '--') break;                   // the closing delimiter
        piece = piece.replace(/^[ \t]*\r?\n/, '').replace(/\r$/, '');
        entity(piece, parts, depth + 1);
      }
      return param(head['content-type'], 'start');
    }
    var id = (head['content-id'] || '').replace(/^\s*<|>\s*$/g, '');
    parts.push({
      type: type,
      charset: param(head['content-type'], 'charset'),
      location: (head['content-location'] || '').trim(),
      id: id,
      bytes: transferDecode(body, head['content-transfer-encoding'])
    });
    return null;
  }

  function parse(bytes) {
    var parts = [], start = entity(binary(bytes), parts, 0), root = null;
    if (start) {
      var id = start.replace(/^\s*<|>\s*$/g, '');
      root = parts.filter(function (p) { return p.id === id; })[0] || null;
    }
    root = root || parts.filter(function (p) { return p.type === 'text/html'; })[0] ||
           parts.filter(function (p) { return /^text\//.test(p.type); })[0] || null;
    return { parts: parts, root: root };
  }

  // ---- Text ------------------------------------------------------------
  function decode(bytes, label) {
    try { return new TextDecoder(label || 'utf-8').decode(bytes); }
    catch (e) { return new TextDecoder('utf-8').decode(bytes); }
  }

  // The encoding a page declares: its part's charset parameter, else a
  // <meta> in its first kilobytes.
  function declaredCharset(part) {
    if (part.charset) return part.charset;
    var head = binary(part.bytes.subarray(0, 4096));
    var m = /<meta[^>]+charset\s*=\s*["']?([\w.:-]+)/i.exec(head);
    return m ? m[1] : '';
  }

  function cssCharset(part) {
    if (part.charset) return part.charset;
    var m = /^@charset\s+"([^"]+)"/i.exec(binary(part.bytes.subarray(0, 100)));
    return m ? m[1] : 'utf-8';
  }

  // ---- References ------------------------------------------------------
  // A reference as written (trimmed, unquoted), resolved against the
  // referring part's location, matched to a part by Content-Location or,
  // for cid:, Content-ID.
  function finder(archive) {
    var byLocation = {}, byId = {};
    archive.parts.forEach(function (p) {
      if (p.location && !(p.location in byLocation)) byLocation[p.location] = p;
      if (p.id && !(p.id in byId)) byId[p.id] = p;
    });
    return function (ref, base) {
      ref = (ref || '').trim().replace(/^(['"])(.*)\1$/, '$2');
      if (!ref || /^(data|javascript|about):/i.test(ref)) return null;
      if (/^cid:/i.test(ref)) return byId[decodeURIComponent(ref.slice(4))] || byId[ref.slice(4)] || null;
      if (ref in byLocation) return byLocation[ref];
      try {
        var url = new URL(ref, base || undefined).href;
        return byLocation[url] || byLocation[url.split('#')[0]] || null;
      } catch (e) { return null; }
    };
  }

  function base64(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i += 8192)
      s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    return btoa(s);
  }

  // The type comes from the archive's headers: only a plain
  // type/subtype goes into the URL, which also sits inside CSS url("").
  function dataUrl(type, bytes) {
    if (!/^[a-z0-9][\w.+-]*\/[\w.+-]+$/.test(type)) type = 'application/octet-stream';
    return 'data:' + type + ';base64,' + base64(bytes);
  }

  // A stylesheet's text with its url()s and @imports inlined (imports to
  // a depth of 4, so a loop of imports ends).
  function css(text, base, find, depth) {
    text = text.replace(/@import\s+(?:url\(\s*)?(["']?)([^"')\s;]+)\1\s*\)?([^;]*);/gi, function (all, q, ref, media) {
      var part = depth < 4 && find(ref, base);
      if (!part) return all;
      var inner = css(decode(part.bytes, cssCharset(part)), part.location || base, find, depth + 1);
      return media.trim() ? '@media ' + media.trim() + '{' + inner + '}' : inner;
    });
    return text.replace(/url\(\s*(["']?)([^"')]*)\1\s*\)/gi, function (all, q, ref) {
      var part = find(ref, base);
      if (!part) return all;
      if (part.type === 'text/css') return all;                  // only @import inlines sheets
      return 'url("' + dataUrl(part.type, part.bytes) + '")';
    });
  }

  function html(archive, tag) {
    var root = archive.root;
    if (!root) return '';
    var find = finder(archive);
    var text = decode(root.bytes, tag || declaredCharset(root));
    var doc = new DOMParser().parseFromString(text, 'text/html');
    var baseEl = doc.querySelector('base[href]');
    var base = root.location;
    if (baseEl) { try { base = new URL(baseEl.getAttribute('href'), base || undefined).href; } catch (e) { /* keep */ } }

    function inline(el, attr) {
      var part = find(el.getAttribute(attr), base);
      if (part && part.type !== 'text/html') el.setAttribute(attr, dataUrl(part.type, part.bytes));
    }
    doc.querySelectorAll('[src]').forEach(function (el) { inline(el, 'src'); });
    doc.querySelectorAll('[background]').forEach(function (el) { inline(el, 'background'); });
    doc.querySelectorAll('[poster]').forEach(function (el) { inline(el, 'poster'); });
    doc.querySelectorAll('[srcset]').forEach(function (el) {
      el.setAttribute('srcset', el.getAttribute('srcset').split(',').map(function (c) {
        var m = /^\s*(\S+)(.*)$/.exec(c);
        var part = m && find(m[1], base);
        return part ? dataUrl(part.type, part.bytes) + m[2] : c;
      }).join(','));
    });
    doc.querySelectorAll('link[rel~="stylesheet" i][href]').forEach(function (link) {
      var part = find(link.getAttribute('href'), base);
      if (!part) return;
      var style = doc.createElement('style');
      if (link.getAttribute('media')) style.setAttribute('media', link.getAttribute('media'));
      style.textContent = css(decode(part.bytes, cssCharset(part)), part.location || base, find, 0);
      link.replaceWith(style);
    });
    doc.querySelectorAll('style').forEach(function (s) { s.textContent = css(s.textContent, base, find, 0); });
    doc.querySelectorAll('[style]').forEach(function (el) { el.setAttribute('style', css(el.getAttribute('style'), base, find, 0)); });
    return doc.documentElement.innerHTML;
  }

  function textPart(archive) {
    var part = archive.root && /^text\//.test(archive.root.type) ? archive.root : null;
    if (!part) {
      archive.parts.forEach(function (p) {
        if (/^text\//.test(p.type) && (!part || p.bytes.length > part.bytes.length)) part = p;
      });
    }
    return part ? { bytes: part.bytes, declared: part.type === 'text/html' ? declaredCharset(part) : part.charset } : null;
  }

  global.evMht = { parse: parse, html: html, textPart: textPart };
})(typeof window !== 'undefined' ? window : this);
