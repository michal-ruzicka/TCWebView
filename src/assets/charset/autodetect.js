/*
 * autodetect.js - provisional HTML charset auto-detection glue.
 *
 * Runs as a DocumentCreation script injected for HTML views (only HTML sets
 * window.__evRawFileBytesB64). It never mutates the live DOM; it reads the
 * pristine bytes already in the page and:
 *   - DECLARED charset (BOM / <meta charset> / http-equiv, ForceDetect off):
 *     detection is skipped, but the charset the engine actually
 *     decoded with (document.characterSet) is REPORTED so the Encoding submenu
 *     can show "Auto: <codepage>".
 *   - Otherwise it detects the encoding (evCharset.guess, charset/guess.js) and:
 *     - DISAGREES with what the engine chose (document.characterSet): posts a
 *       single CMD_AUTO_ENCODING|<tag> JS->host message, which the host turns
 *       into a provisional host-side re-decode (ApplyAutoDetectedEncoding).
 *     - AGREES with the engine (gives the same text), or yields no code page
 *       the menu can apply (e.g. plain ASCII): posts a single
 *       CMD_AUTO_ENCODING_REPORT|<tag> so the host can surface "Auto: <tag>" in the Encoding submenu without
 *       re-decoding anything (zero flicker).
 *   Both report paths feed the same display-only host handler; only the
 *   disagreement path ever re-renders.
 *
 * __EV_ASSET_BASE__ is replaced by the backend with the asset host prefix
 * (http://assets.example).
 */
(function () {
	'use strict';

	// The backend injects a tiny bootstrap that sets window.__evAssetBase to
	// the asset host prefix (http://assets.example) and then loads this file
	// via a <script> tag.
	var ASSET_BASE = window.__evAssetBase || '';

	// Loads an asset script, then calls back (not on failure: nothing to do).
	function loadScript(path, then) {
		var s = document.createElement('script');
		s.src = ASSET_BASE + path;
		s.onload = then;
		(document.head || document.documentElement).appendChild(s);
	}

	// The Encoding menu's tag for the charset the engine actually decoded the
	// page with (document.characterSet), or null if the menu has none. Any
	// 'utf'-prefixed value maps to utf-8.
	function engineTag() {
		var cs = String(document.characterSet || '').toLowerCase();
		return window.evCharset.menuTag(cs) || (cs.indexOf('utf') === 0 ? 'utf-8' : null);
	}

	// True if the first bytes declare an encoding the engine is authoritative
	// about (BOM or an explicit <meta charset>/http-equiv). We then never
	// second-guess them.
	function hasEncodingDeclaration(bytes) {
		var i, n = bytes.length, head = [];
		for (i = 0; i < n && i < 1024; i++) head.push(String.fromCharCode(bytes[i]));
		var s = head.join('');
		// UTF-8 / UTF-16 / UTF-32 BOM
		if (n >= 3 && bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF) return true;
		if (n >= 2 && ((bytes[0] === 0xFF && bytes[1] === 0xFE) ||
		               (bytes[0] === 0xFE && bytes[1] === 0xFF))) return true;
		// <meta charset=...> or <meta http-equiv="Content-Type" content="...charset=...">
		var re = /<meta[^>]+charset\s*=\s*['"]?[a-z0-9-]+/i;
		if (re.test(s)) return true;
		var re2 = /<meta[^>]+http-equiv\s*=\s*['"]?content-type/i;
		return re2.test(s);
	}

	// Run immediately (not on DOMContentLoaded): this file is loaded
	// asynchronously from inside a DOMContentLoaded handler in the bootstrap,
	// so that event has already fired by the time this executes. Reading the
	// pristine bytes and document.characterSet, and appending a <script>, are
	// all safe at any point; we never touch rendered content.
	// Only HTML views set the pristine bytes; MHT/loaders do not.
	var b64 = window.__evRawFileBytesB64;
	if (!b64 || window.__evAutoDetectDone) return;
	window.__evAutoDetectDone = true;

	var bytes;
	try {
		var bin = atob(b64);
		bytes = new Uint8Array(bin.length);
		for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
	} catch (e) { return; }
	if (!bytes.length) return;
	// With ForceDetectEncoding=1 (window.__evForceDetect), skip the "declared
	// encoding is authoritative" gate so a WRONG declared charset is corrected;
	// a genuine declared file is still untouched because the engine agrees below.
	var force = !!window.__evForceDetect;

	loadScript('/charset/guess.js', function () {
		if (!window.evCharset) return;
		if (!force && hasEncodingDeclaration(bytes)) {
			// Declared encoding is authoritative: no statistical detection.
			// Still surface the charset the engine actually decoded with so
			// the Encoding submenu shows "Auto: <codepage>" instead of a bare
			// "Auto-detect".
			var declaredTag = engineTag();
			if (declaredTag) post('CMD_AUTO_ENCODING_REPORT|' + declaredTag);
			return;
		}
		// The detector is large: loaded only when there is something to decide.
		loadScript('/charset/jschardet.js', function () {
			var currentTag = engineTag();
			// The engine's charset is preferred where it gives the same text.
			var res = window.evCharset.guess(bytes, document.characterSet);
			var tag = res && window.evCharset.menuTag(res.encoding);
			// Nothing to detect (plain ASCII), a charset the menu cannot apply,
			// or the one the engine already used: nothing to re-decode. Surface
			// the engine's charset so the menu shows "Auto: <codepage>" (zero
			// flicker, no re-render).
			if (!tag || tag === currentTag) {
				if (currentTag) post('CMD_AUTO_ENCODING_REPORT|' + currentTag);
				return;
			}
			// Disagreement: post one provisional correction request to the host.
			post('CMD_AUTO_ENCODING|' + tag);
		});
	});

	// Route a message to whichever JS<->host bridge this platform exposes.
	function post(msg) {
		try {
			if (window.chrome && window.chrome.webview && window.chrome.webview.postMessage)
				window.chrome.webview.postMessage(msg);
		} catch (e) {}
	}
})();