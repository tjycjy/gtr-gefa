# G.T.R. browser tests

Playwright walks through the real app with made-up clients.

```sh
cd tests
npm ci                        # first time only
npx playwright install chromium   # first time only
npx playwright test
```

- `serve.mjs` serves `../app` on `127.0.0.1:51290` (change with `ALFRED_ACCEPT_PORT`). The app runs offline: no real client data is reachable.
- Each run uses a fresh browser and a new encrypted vault with invented `TEST / SYNTHETIC` people (`data.mjs`). Expected figures are recomputed there with plain arithmetic.
- Output goes to `artifacts/` (not saved in git): `evidence.json` plus screenshots and the reports downloaded through the app.
- The full run takes about 6 minutes. While working on one feature, run its unit test instead: `node --test app/<module>.test.mjs`.
- `explore-lib.mjs` and `explore-session.mjs` are helpers for mapping new screens. They are not part of the run.

Not covered: a physical iPad, and Face ID (the passkey test uses Chrome's virtual authenticator).
