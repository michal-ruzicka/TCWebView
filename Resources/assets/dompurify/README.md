# DOMPurify

`purify.min.js` is `dist/purify.min.js` from the npm package
`dompurify@3.5.1`, unmodified (Apache-2.0 or MPL-2.0, see `LICENSE`).

- npm integrity of `dompurify-3.5.1.tgz`:
  `sha512-9fRTM0QJhaSDzR2y4Ym59AW3J3wvNIsQrFQmDilCsExEA/Daks2t5UXh75tE38PB7v8S2/3+JP1UT89Zo9YvEg==`
- SHA-256 of `purify.min.js`:
  `a13be6d8a4a810f42894a3112b219d642e403146100afee22d923a0ae9476d64`

To check or update:

```sh
npm pack dompurify@3.5.1          # verifies the integrity above
tar -xzf dompurify-3.5.1.tgz package/dist/purify.min.js
sha256sum package/dist/purify.min.js
```

The loaders use it through `../sanitize.js`, never directly.
