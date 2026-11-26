# Sign Calculator (Sun, Moon & Rising)

A Western tropical zodiac calculator. Enter a birth date, time, and place to get someone’s Sun sign, Moon sign, and Rising sign. After a city is picked — or coordinates are typed — the rest runs on the device and works offline. There are no accounts.

Read this file first before changing anything.

## URLs

- Live (not uploaded yet): https://scottanium.github.io/sign-calculator/
- Staging (test copy, not uploaded yet): https://scottanium.github.io/sign-calculator-staging/

Staging shows a yellow **STAGING** bar at the top and uses its own offline cache. City search still uses the public Open-Meteo geocoding API (no API key). This app does not save charts to localStorage, so there is no separate save key to keep apart.

You can also open `Sign-Calculator.html` as a single file in a browser, with no website needed.

## Folders and files

- `calc-core.js` — the chart math (signs, time zones, ascendant). Change this only when the calculation should change, then rerun the validation tests.
- `app.js` — form, city search, and on-screen results.
- `styles.css` and `body.html` — look, layout, and page wording.
- `config.js` — staging flag, version, and cache name. Pattern copied from `/workspace/pwa-shared-snippets/` (copy, not a runtime import).
- `reference.json` and `validation-results.json` — the five published birth records used to check the math.
- `astronomy.browser.min.js` — astronomy-engine 2.1.19 (third party). See the in-page license note.
- `build.py` — builds `Sign-Calculator.html` (single file) and `index.html` (the website copy).
- `staging-upload/` — staging package (`STAGING: true`). Upload this to the staging repo when a staging push is allowed.
- `live-candidate/` — the same files with `STAGING: false`. Do not upload while live pushes are on hold.
- `tests/` — automated tests. Not part of the GitHub Pages repo.
- `restore-points/` — dated snapshots to roll back a change.

## How to change common things

- **Switch staging vs live:** in `config.js`, set `STAGING` to `true` or `false`. That flag controls the banner and the service-worker cache name (`sign-calculator-staging-v1` vs `sign-calculator-v1`).
- **Look, wording, or the about text:** `styles.css` and `body.html`. Then run `python3 build.py` so both HTML outputs refresh.
- **How signs are calculated:** `calc-core.js`, then rerun `node validate.js`.
- **The five check cases or their notes:** `reference.json` and `VALIDATION.md`.
- **Icons and the Home Screen name:** `icon-192.png`, `icon-512.png`, and `manifest.json`. Keep `start_url` and `scope` as relative paths.

## What not to touch

- Do not put passwords, keys, or tokens in these files. This app has none (city search uses a public API with no key), and it should stay that way.
- The service worker must only delete caches in its own family (`sign-calculator-staging-` on staging, `sign-calculator-` but not `sign-calculator-staging-` on live). Live and staging share the `github.io` origin.
- Do not change a live site until Scott has tried staging and approved going live on Keel’s list. All live pushes are currently on hold.
- Do not rewrite whole files for a small fix. Name the file or section, change only that part, and keep a restore point first.

## Staging vs live workflow

1. Change files here, run `python3 build.py`, then refresh `staging-upload/` with `STAGING: true` in `config.js`.
2. Open the staging URL and feel-test (see `TESTS.md`).
3. After approval to go live, publish the `live-candidate/` files (`STAGING` already `false`).

## Tests

See `TESTS.md`. Run them after every change.
