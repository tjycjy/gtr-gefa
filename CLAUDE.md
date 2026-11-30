# G.T.R. (Gratitude · Trust · Respect)

A private client workspace for Great Eastern financial advisers, built to run on an iPad as a home-screen app.
The person you are helping is an adviser, usually not technical, often working only on an iPad. Explain in plain
words, one step at a time, and check each step worked before moving on.

## What it is
- A web app (plain HTML, CSS and JavaScript modules; no framework, no build tools needed).
- Every client record is encrypted on the device with the adviser's passphrase (`app/vault.mjs`). Nothing about
  clients is sent to any server. The passphrase cannot be recovered: never build anything that stores or sends it.
- Online at https://gtr-gefa.pages.dev (Cloudflare Pages). Your own copy will get its own address.

## Folders
- `app/`: the app. `index.html` loads `app.mjs`; each feature is its own `*.mjs` module.
  Each module has a `*.test.mjs` beside it.
- `app/_worker.js`: the small server part (only paths under `/api/`): GE forms, product library, commission
  rates, GreatLink fund prices, market data and news, read from a Cloudflare KV store named `FEEDS`.
- `app/sw.js`: the offline cache. Bump `CACHE` (`gtr-shell-N`) on every release, or iPads keep the old version.
  Every new module must be added to its `ASSETS` list (a test checks this).
- `tests/`: browser tests (Playwright) that walk through the app with made-up clients.
- `build.mjs`: makes `dist/` (the app without the test files), which is what goes online.
- `feeds/` + `.github/workflows/feeds.yml`: a GitHub job that runs every day at about 7:30 am and 5:30 pm
  Singapore time. It collects news headlines (free RSS), GreatLink prices and history (Great Eastern), market
  prices (Yahoo Finance) and the economic calendar, and pushes them to `/api/feeds/push` with the secret
  `GTR_FEED_TOKEN` (GitHub secret) = `FEED_TOKEN` (Cloudflare Pages secret). No AI and no client data.
  `feeds/state/` holds archives the job commits back between runs. Run it now: Actions tab → Refresh news and funds.
- `wrangler.toml`: Cloudflare settings.

## Checking changes
- Unit tests: `node --test app/*.test.mjs` (all must pass).
- Browser tests: `cd tests && npm ci && npx playwright install chromium && npx playwright test`.
- Use only made-up client data in tests (names start with "TEST / SYNTHETIC").

## Putting your own copy online (Cloudflare Pages, free)
1. Make a free Cloudflare account, then connect this GitHub repo in Cloudflare (Workers & Pages → Create →
   Pages → Connect to Git).
2. Build command: `node build.mjs`. Build output folder: `dist`.
3. The forms, product library, commission rates, fund prices and news come from a KV store that belongs to the
   original G.T.R. You cannot use it from your own Cloudflare account, so remove the `[[kv_namespaces]]` block in
   `wrangler.toml` (those screens will then say nothing is uploaded yet). Everything else works without it.
4. Open the new address on the iPad in Safari → Share → Add to Home Screen.

## House rules
- Keep it simple and friendly: bright, clear, big tap targets. It is used in front of clients.
- Dates are shown DD/MM/YYYY (Singapore).
- Never invent product facts, premiums or commission figures; say when something is unknown.
- Do not add tracking, analytics or anything that sends client details off the iPad.
