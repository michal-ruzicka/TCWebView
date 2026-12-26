// The one place that turns bytes of an unknown encoding into an encoding
// name the viewers can use: the HTML auto-detection (autodetect.js), the
// e-mail, MHT, Markdown, AsciiDoc and reStructuredText loaders, the data
// viewer and the CSV viewer all ask evCharset.
//
// jschardet 4 (charset/jschardet.js, loaded by the caller) makes the
// guess. Its confidence is no gate: correct answers often score below
// 0.05 (a short text whose candidates differ only in letters it does not
// contain), and over a corpus of 16 languages in 30 legacy encodings its
// best guess was right every time. What is checked instead is what
// matters: the guess must be an encoding the browser can decode, the
// bytes must decode in it without error, and when the caller's preferred
// encoding (the one already in use, the ANSI code page) gives the same
// text, that one is kept, so nothing is decoded again for no difference.
(function (global) {
  'use strict';

  // chardet's spellings the Encoding Standard does not know as labels.
  // Every other name goes to TextDecoder as it is (case and aliases such
  // as ks_c_5601-1987 or iso-8859-1 are its business).
  var CHARDET_NAMES = {
    'cp932': 'shift_jis', 'shift_jis_2004': 'shift_jis', 'euc-jis-2004': 'euc-jp',
    'iso2022-jp-2': 'iso-2022-jp', 'iso2022-jp-2004': 'iso-2022-jp', 'iso2022-jp-ext': 'iso-2022-jp',
    'cp949': 'euc-kr', 'big5hkscs': 'big5', 'cp874': 'windows-874',
    'maccyrillic': 'x-mac-cyrillic', 'mac-cyrillic': 'x-mac-cyrillic',
    'macroman': 'macintosh', 'mac-roman': 'macintosh', 'utf-8-sig': 'utf-8'
  };

  // The Encoding menu's code pages (EncodingList.h, CharsetOverride.cpp),
  // by the Encoding Standard's name for them.
  var MENU = {
    'utf-8': 'utf-8', 'windows-1252': 'windows-1252', 'iso-8859-15': 'iso-8859-15',
    'windows-1250': 'windows-1250', 'iso-8859-2': 'iso-8859-2', 'windows-1251': 'windows-1251',
    'koi8-r': 'koi8-r', 'iso-8859-5': 'iso-8859-5', 'windows-1253': 'windows-1253',
    'iso-8859-7': 'iso-8859-7', 'windows-1254': 'windows-1254', 'windows-1255': 'windows-1255',
    'windows-1256': 'windows-1256', 'windows-1257': 'windows-1257', 'windows-1258': 'windows-1258',
    'windows-874': 'windows-874', 'shift_jis': 'shift_jis', 'euc-jp': 'euc-jp',
    'gbk': 'gbk', 'gb18030': 'gbk', 'big5': 'big5', 'euc-kr': 'euc-kr'
  };

  // What the CSV and plain text viewers' Encoding boxes offer.
  var CHOICES = ['utf-8', 'utf-16le', 'utf-16be', 'windows-1250', 'iso-8859-2', 'windows-1252',
    'iso-8859-15', 'windows-1251', 'koi8-r', 'ibm866', 'windows-1253', 'windows-1257', 'shift_jis', 'gbk', 'big5'];

  // The Encoding Standard's name for a label (lower case), or null.
  function canonical(label) {
    if (!label) return null;
    var n = String(label).trim().toLowerCase().replace(/^iso8859[-_]?/, 'iso-8859-');
    n = CHARDET_NAMES[n] || n;
    try { return new TextDecoder(n).encoding; } catch (e) { return null; }
  }

  // The Encoding menu's tag for a label (a declared charset, a guess,
  // document.characterSet), or null when the menu cannot apply it.
  function menuTag(label) {
    var c = canonical(label);
    return (c && MENU[c]) || null;
  }

  // A sample cut off from a longer file may end inside a character:
  // `stream` leaves such a tail undecoded instead of failing on it.
  function decode(label, bytes, fatal, stream) {
    try { return new TextDecoder(label, { fatal: !!fatal }).decode(bytes, { stream: !!stream }); }
    catch (e) { return null; }
  }

  // jschardet reads a string one byte per character; a quarter of a
  // megabyte is plenty and bounds the time a huge file takes.
  var SAMPLE = 262144;

  // { encoding, confidence, guessed } for bytes with something to detect,
  // or null (plain ASCII, no detector, an encoding the browser cannot
  // decode, bytes that do not decode in it). `encoding` is the Encoding
  // Standard's name; `prefer`, when it gives the same text, wins over the
  // guess, which `guessed` then still names.
  function guess(bytes, prefer) {
    if (!global.jschardet || !bytes || !bytes.length) return null;
    var cut = bytes.length > SAMPLE, sample = cut ? bytes.subarray(0, SAMPLE) : bytes;
    var bin = '', ascii = true;
    for (var i = 0; i < sample.length; i += 8192) {
      var chunk = sample.subarray(i, i + 8192);
      // ESC: ISO-2022-JP and its kin are 7-bit, switching sets by escapes.
      for (var j = 0; ascii && j < chunk.length; j++) if (chunk[j] >= 0x80 || chunk[j] === 0x1B) ascii = false;
      bin += String.fromCharCode.apply(null, chunk);
    }
    if (ascii) return null;
    var all, res;
    try { all = global.jschardet.detectAll(bin); res = all[0]; } catch (e) { return null; }
    var guessed = res && canonical(res.encoding);
    if (!guessed) return null;
    var text = decode(guessed, sample, true, cut);
    if (text === null) return null;
    var preferred = canonical(prefer);
    var encoding = preferred && preferred !== guessed && decode(preferred, sample, false, cut) === text
      ? preferred : guessed;
    return { encoding: encoding, confidence: res.confidence, guessed: guessed, candidates: all };
  }

  // The encoding a byte order mark names, or null. (UTF-32 has none the
  // browser could decode.)
  function bomEncoding(b) {
    if (b[0] === 0xEF && b[1] === 0xBB && b[2] === 0xBF) return 'utf-8';
    if (b[0] === 0xFF && b[1] === 0xFE) return 'utf-16le';
    if (b[0] === 0xFE && b[1] === 0xFF) return 'utf-16be';
    return null;
  }

  // The encoding of a text file: its BOM; UTF-8 when the bytes are valid
  // UTF-8 (legacy code pages almost never are by accident, and plain ASCII
  // is); else the guess; else `prefer`; else Windows-1252. `prefer`
  // (default: the system's ANSI code page, which a loader sets as
  // evCharset.systemCodePage) also wins where it gives the same text, or
  // is one of the guess's three best candidates at half its confidence or
  // more: a short text with rare letters (a Czech pangram in Windows-1250
  // scores 0.075 as Greek, 0.061 as Windows-1250) reads as the user's own
  // code page, the one an editor on that system wrote it in.
  function textEncoding(bytes, prefer) {
    if (prefer === undefined) prefer = global.evCharset.systemCodePage;
    var bom = bomEncoding(bytes);
    if (bom) return bom;
    if (decode('utf-8', bytes, true, false) !== null) return 'utf-8';
    var p = canonical(prefer), g = guess(bytes, p);
    if (!g) return p || 'windows-1252';
    var close = p && g.candidates.some(function (c, i) {
      return i < 3 && canonical(c.encoding) === p && c.confidence >= g.confidence / 2;
    });
    return close ? p : g.encoding;
  }

  global.evCharset = { guess: guess, canonical: canonical, menuTag: menuTag,
                       bomEncoding: bomEncoding, textEncoding: textEncoding, CHOICES: CHOICES,
                       systemCodePage: null };
})(typeof window !== 'undefined' ? window : this);
