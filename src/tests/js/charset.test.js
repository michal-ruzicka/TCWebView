// Charset detection (src/assets/charset/guess.js, jschardet 4).
(function () {
  'use strict';

  function hex(h) {
    var b = new Uint8Array(h.length / 2);
    for (var i = 0; i < b.length; i++) b[i] = parseInt(h.substr(i * 2, 2), 16);
    return b;
  }

  // A sentence or three about the station, in each language's own legacy
  // encodings (src/tools would not be the place for such a corpus: these
  // are the test's input, made once with Python's codecs).
  var SAMPLES = [
    ['Japanese, Shift_JIS', 'shift_jis',
     '4d6561646f772048696c6c208b438fdb8acf91aa8f8a82c982e682e982c681418da18f5482cc95bd8bcf8b4389b782cd985a937882c582b582bd814288ea94d4926782a982a982c182bd82cc82cd9085976a93fa82c581418f54969682cd966b959782aa8bad82ad81418b4389b782aa89ba82aa82e882dc82b582bd81428acf91aa8f8a82cc8b408aed82cd82b782d782c490b38fed82c993ae82a282c482a282dc82b78142'],
    ['Japanese, EUC-JP', 'euc-jp',
     '4d6561646f772048696c6c20b5a4beddb4d1c2acbdeaa4cba4e8a4eba4c8a1a2baa3bdb5a4cecabfb6d1b5a4b2b9a4cfcfbbc5d9a4c7a4b7a4bfa1a3b0ecc8d6c3c8a4aba4aba4c3a4bfa4cea4cfbfe5cdcbc6fca4c7a1a2bdb5cbf6a4cfcbccc9f7a4acb6afa4afa1a2b5a4b2b9a4acb2bca4aca4eaa4dea4b7a4bfa1a3b4d1c2acbdeaa4ceb5a1b4efa4cfa4b9a4d9a4c6c0b5beefa4cbc6b0a4a4a4c6a4a4a4dea4b9a1a3'],
    ['Japanese, ISO-2022-JP (7-bit)', 'iso-2022-jp',
     '4d6561646f772048696c6c201b244235243e5d3451422c3d6a244b2468246b244821223a233d35244e4a3f365135243239244f4f3b455924472437243f2123306c48564348242b242b2443243f244e244f3f654d4b467c244721223d354b76244f4b4c4977242c362f242f212235243239242c323c242c246a245e2437243f21233451422c3d6a244e3521346f244f24392459244640353e6f244b4630242424462424245e243921231b2842'],
    ['Russian, Windows-1251', 'windows-1251',
     'cce5f2e5eef1f2e0edf6e8ff204d6561646f772048696c6c20f1eeeee1f9e0e5f22c20f7f2ee20f1f0e5e4edffff20f2e5ecefe5f0e0f2f3f0e020e7e020ede5e4e5ebfe20f1eef1f2e0e2e8ebe020f8e5f1f2fc20e3f0e0e4f3f1eee22e20d2e5efebe5e520e2f1e5e3ee20e1fbebee20e220f1f0e5e4f32c20e020e220e2fbf5eee4edfbe520e4f3eb20f1e8ebfcedfbe920f1e5e2e5f0edfbe920e2e5f2e5f02c20e820f2e5ecefe5f0e0f2f3f0e020efeeede8e7e8ebe0f1fc2e20c2f1e520eff0e8e1eef0fb20f0e0e1eef2e0fef220e8f1eff0e0e2edee2e'],
    ['Russian, KOI8-R', 'koi8-r',
     'edc5d4c5cfd3d4c1cec3c9d1204d6561646f772048696c6c20d3cfcfc2ddc1c5d42c20ded4cf20d3d2c5c4ced1d120d4c5cdd0c5d2c1d4d5d2c120dac120cec5c4c5ccc020d3cfd3d4c1d7c9ccc120dbc5d3d4d820c7d2c1c4d5d3cfd72e20f4c5d0ccc5c520d7d3c5c7cf20c2d9cccf20d720d3d2c5c4d52c20c120d720d7d9c8cfc4ced9c520c4d5cc20d3c9ccd8ced9ca20d3c5d7c5d2ced9ca20d7c5d4c5d22c20c920d4c5cdd0c5d2c1d4d5d2c120d0cfcec9dac9ccc1d3d82e20f7d3c520d0d2c9c2cfd2d920d2c1c2cfd4c1c0d420c9d3d0d2c1d7cecf2e'],
    ['Czech, Windows-1250', 'windows-1250',
     '4d6574656f726f6c6f6769636be1207374616e696365204d6561646f772048696c6c20686ce173ed2c209e65207072f96dec726ee1207465706c6f7461207a612074fd64656e2062796c61209a6573742073747570f2f92e204e656a7465706c656a692062796c6f207665207374f86564752c206f2076ed6b656e647520666f756b616c2073696c6efd2073657665726eed2076ed74722061207465706c6f7461206b6c65736c612e20569a6563686e792070f8ed7374726f6a652070726163756aed20737072e1766eec2c2070f8ed9a74ed206b6f6e74726f6c612070726f62ec686e65207620706f6e64ec6ced20646f706f6c65646e652e'],
    ['Czech, ISO-8859-2', 'iso-8859-2',
     '4d6574656f726f6c6f6769636be1207374616e696365204d6561646f772048696c6c20686ce173ed2c20be65207072f96dec726ee1207465706c6f7461207a612074fd64656e2062796c6120b96573742073747570f2f92e204e656a7465706c656a692062796c6f207665207374f86564752c206f2076ed6b656e647520666f756b616c2073696c6efd2073657665726eed2076ed74722061207465706c6f7461206b6c65736c612e2056b96563686e792070f8ed7374726f6a652070726163756aed20737072e1766eec2c2070f8edb974ed206b6f6e74726f6c612070726f62ec686e65207620706f6e64ec6ced20646f706f6c65646e652e'],
    ['Greek, Windows-1253', 'windows-1253',
     'cf20ece5f4e5f9f1efebefe3e9eafcf220f3f4e1e8ecfcf2204d6561646f772048696c6c20e1ede1f6ddf1e5e920fcf4e920e720ecddf3e720e8e5f1ecefeaf1e1f3dfe120f4e7f220e5e2e4efecdce4e1f220def4e1ed20ddeee920e2e1e8ecefdf2e20c720f0e9ef20e6e5f3f4de20ecddf1e120def4e1ed20e720d4e5f4dcf1f4e72c20e5edfe20f4ef20f3e1e2e2e1f4efeafdf1e9e1eaef20f6fdf3e7eee520e4f5ede1f4fcf220e2fcf1e5e9eff220dcede5eceff22e20bcebe120f4e120fcf1e3e1ede120ebe5e9f4eff5f1e3effded20eae1edefede9eadc2e'],
    ['Chinese, GBK', 'gb18030',
     'b2ddb5d8c9bdc6f8cff3d5beb1a8b8e6a3acb1bed6dcc6bdbef9c6f8cec2ceaac1f9b6c8a1a3d0c7c6dac8fdd7eec5afbacda3acd6dcc4a9b9cec6f0c1cbc7bfbea2b5c4b1b1b7e7a3acc6f8cec2c3f7cfd4cfc2bdb5a1a3cbf9d3d0d2c7c6f7d4cbd0d0d5fdb3a3a3accfc2d6dcd2bbc9cfcee7bdabbdf8d0d0c0fdd0d0bcecb2e9a1a3'],
    ['Chinese, Big5', 'big5',
     'aff3a661a473aef0b648afb8b3f8a769a141a5bbb667a5ada7a1aef0b7c5acb0a4bbabd7a143ac50b4c1a454b3ccb778a94da141b667a5bdbe68b05fa446b16aab6caabaa55fadb7a141aef0b7c5a9fac5e3a455adb0a143a9d2a6b3bbf6beb9b942a6e6a5bfb160a141a455b667a440a457a4c8b14eb669a6e6a8d2a6e6c0cbac64a143'],
    ['Korean, EUC-KR', 'euc-kr',
     'b8deb5b5bfec20c8fa20b1e2bbf320b0fcc3f8bcd2bfa120b5fbb8a3b8e920c0ccb9f820c1d620c6f2b1d520b1e2bfc2c0ba2036b5b5bfb4bdc0b4cfb4d92e20bcf6bfe4c0cfc0cc20b0a1c0e520b5fbb6e6c7dfb0ed2c20c1d6b8bbbfa1b4c220b0adc7d120bacfc7b3c0cc20bad2beee20b1e2bfc2c0cc20b6b3beeec1b3bdc0b4cfb4d92e20b8f0b5e720c0e5baf1b4c220c1a4bbf3c0fbc0b8b7ce20c0dbb5bfc7cfb0ed20c0d6bdc0b4cfb4d92e'],
    ['Czech, UTF-8', 'utf-8',
     '4d6574656f726f6c6f6769636bc3a1207374616e696365204d6561646f772048696c6c20686cc3a173c3ad2c20c5be65207072c5af6dc49b726ec3a1207465706c6f7461207a612074c3bd64656e2062796c6120c5a16573742073747570c588c5af2e204e656a7465706c656a692062796c6f207665207374c5996564752c206f2076c3ad6b656e647520666f756b616c2073696c6ec3bd2073657665726ec3ad2076c3ad74722061207465706c6f7461206b6c65736c612e2056c5a16563686e792070c599c3ad7374726f6a652070726163756ac3ad20737072c3a1766ec49b2c2070c599c3adc5a174c3ad206b6f6e74726f6c612070726f62c49b686e65207620706f6e64c49b6cc3ad20646f706f6c65646e652e']
  ];

  test('The encoding of text in a legacy code page is detected', function () {
    SAMPLES.forEach(function (s) {
      var r = evCharset.guess(hex(s[2]));
      eq(s[0] + ': ' + (r && r.encoding), s[0] + ': ' + s[1]);
    });
  });

  test('Plain ASCII has nothing to detect', function () {
    eq(evCharset.guess(hex('4d6561646f772048696c6c')), null);
  });

  test('The preferred encoding is kept where it gives the same text', function () {
    // "Die Groesse fuer Mueller" with umlauts and sharp s, Windows-1252:
    // the same letters in Windows-1250.
    var r = evCharset.guess(hex('446965204772f6df652066fc72204dfc6c6c6572'), 'windows-1250');
    eq(r.encoding, 'windows-1250');
    eq(evCharset.guess(hex(SAMPLES[3][2]), 'windows-1250').encoding, 'windows-1251');
  });

  test('A text file\'s encoding: BOM, then valid UTF-8, then the guess', function () {
    eq(evCharset.textEncoding(hex('efbbbf4d')), 'utf-8');
    eq(evCharset.textEncoding(hex('fffe4d00')), 'utf-16le');
    eq(evCharset.textEncoding(hex('feff004d')), 'utf-16be');
    eq(evCharset.textEncoding(hex('4d6561646f77')), 'utf-8');
    eq(evCharset.textEncoding(hex(SAMPLES[11][2])), 'utf-8');
    eq(evCharset.textEncoding(hex(SAMPLES[5][2])), 'windows-1250');
    eq(evCharset.textEncoding(hex(SAMPLES[0][2])), 'shift_jis');
    // A UTF-32 BOM is no BOM the browser can decode: it must not throw.
    eq(typeof evCharset.textEncoding(hex('0000feff0000004d')), 'string');
    eq(evCharset.textEncoding(new Uint8Array(0)), 'utf-8');
  });

  test('A text file in the system\'s code page reads as such when it is a close candidate', function () {
    // "Příliš žluťoučký kůň úpěl ďábelské ódy." in Windows-1250: alone it
    // guesses as Greek by a hair.
    var pangram = hex('50f8ed6c699a209e6c759d6f75e86bfd206bf9f220fa70ec6c20efe162656c736be920f364792e');
    eq(evCharset.textEncoding(pangram, 'windows-1250'), 'windows-1250');
    // A clear guess is not overruled: Russian stays Russian on a Czech system.
    eq(evCharset.textEncoding(hex(SAMPLES[3][2]), 'windows-1250'), 'windows-1251');
    eq(evCharset.textEncoding(hex(SAMPLES[0][2]), 'windows-1250'), 'shift_jis');
  });

  test('Labels become the Encoding menu\'s tags, or none', function () {
    eq(['Shift_JIS', 'x-sjis', 'CP932', 'ks_c_5601-1987', 'cp1251', 'ISO-8859-1', 'iso8859-15',
        'gb2312', 'GB18030', 'utf8', 'x-mac-cyrillic', 'koi8-u', 'nonsense', ''].map(evCharset.menuTag),
       ['shift_jis', 'shift_jis', 'shift_jis', 'euc-kr', 'windows-1251', 'windows-1252', 'iso-8859-15',
        'gbk', 'gbk', 'utf-8', null, null, null, null]);
  });
})();
