# Third-party code

Files here are copied in at a pinned version so the site never depends on an outside CDN.
Do not edit them. To upgrade, replace the file with the new version and update this table.
`python3 run_tests.py` checks every `*.js` file here against the SHA-256 in this table and fails if one is different, missing or not listed.
(Work out a checksum with `sha256sum file` on Linux, `shasum -a 256 file` on a Mac, or `certutil -hashfile file SHA256` on Windows.)

| File | Library | Version | Source | License | SHA-256 |
|---|---|---|---|---|---|
| `chart.umd.min.js` | Chart.js | 4.4.9 | npm `chart.js@4.4.9`, `dist/chart.umd.js` | MIT (`chart.LICENSE.md`) | `de315773454b6076b63990bfa05ce5155a37f71992c87d7bb5f9a2ea698697ef` |
