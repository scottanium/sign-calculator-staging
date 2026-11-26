# Sign Calculator test checklist

## Automated (run after every change)

```
# from the sign-calculator workspace
node validate.js
# five published birth records; expect: ALL FIVE CASES PASSED
# (Sun/Moon within 0.1°, Rising sign within 0.5°)

python3 build.py
# rebuilds Sign-Calculator.html and index.html

# serve staging-upload under /sign-calculator-staging/, then:
SIGN_CALC_URL=http://127.0.0.1:8790/sign-calculator-staging/ node tests/staging-load.test.js
# STAGING banner, sign-calculator-staging-v1 cache, no console errors

# serve both live-candidate and staging-upload under one origin, then:
node tests/cache-isolation.test.js
# each copy deletes only its own cache prefix; other apps' caches stay
```

## Feel-testing (Scott)

On staging (once uploaded): https://scottanium.github.io/sign-calculator-staging/

- [ ] The yellow STAGING bar is at the top.
- [ ] Enter Barack Obama: 4 Aug 1961, 19:24, Honolulu. Sun is 12°33′ Leo, Moon 3°21′ Gemini, Rising 18°03′ Aquarius (or within a minute of those).
- [ ] Check “I don’t know the birth time” — Sun and Moon still calculate, Rising explains that it needs a time.
- [ ] Open the single-file `Sign-Calculator.html` on a computer and confirm the form still works offline (after a city or coordinates are filled in). The STAGING bar should not show on that live file.

If any of those fail, do not go live.
