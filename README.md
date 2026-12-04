# pomelo-site

Pomelo's website at https://pomelo.meloflow.dev: home, support, privacy policy, and `app.json` (the app's forced-update check).

Served by Cloudflare Workers static assets (`wrangler.jsonc`). Pushing to `main` deploys.

Files in `public/` are served as they are. `/privacy` and `/privacy.html` both work.

## Keep in sync with the old site

Installed builds up to 0.1.1 read `https://eskimetalci.github.io/pomelo-docs/app.json` and open the privacy policy there. Until those builds are gone, change `app.json` in both places.

The old host also keeps the Trello and Todoist sign-in callbacks and the App Links files (`eskimetalci.github.io` root). Don't move them here without a new build and the providers' settings.

## Pages

Home, The Pitch, How it works, Pricing, FAQ, Contact and Privacy share `public/site.css` and `public/site.js`. The nav and footer live in `tools/partials/`; after editing them, run `python3 tools/stamp.py` to copy them into every page. `/support` redirects to `/contact` (`public/_redirects`).

## Remote config

`/config?version=0.1.2&platform=ios` answers the config for that build, already worked out (ADR 0026 in the app repo). It is the only path that runs Worker code (`src/worker.js`); everything else is a static file.

Change values in `config/remote-config.json`:

- `defaults` apply to every build.
- `overrides` apply in order, each when its `version` (without the build number) and `platform` (`ios` or `android`) match. Leave either out to match any.
- Objects merge key by key, so an override lists only what it changes.

Run `npm test` after editing it (CI runs it on every pull request), and `npm run smoke` after a deploy to check the live site. Builds up to 0.1.1 read `app.json` instead, so a new `minVersion` goes in both for now.

## Worker routes and versions

Builds already installed can never be updated, so what they send to the Worker and what they get back is a frozen contract. Contract v1 is `GET /config?version=&platform=` and `POST /jira/token`. Each is also served at `/v1/config` and `/v1/jira/token`, identically; the unversioned paths keep working forever. Both are listed in `run_worker_first` in `wrangler.jsonc`.

Pomelo on the web also calls three routes the apps never use, each served at `/v1/` too: `POST /github/device/code` and `POST /github/device/token` pass GitHub's device flow through (github.com sends no CORS headers), and `POST /google/token` swaps and refreshes Google Tasks tokens with the web client's secret. They need the secrets `GITHUB_CLIENT_ID`, `GOOGLE_WEB_CLIENT_ID` and `GOOGLE_WEB_CLIENT_SECRET` (`wrangler secret put`); without them they answer 503. They only forward requests for our own client IDs. `test/github-device.test.js` and `test/google-token.test.js` cover them.

Pomelo on the web (the app repo's ADR 0028) is served from this origin, so it calls both without CORS. Only the local dev server, `http://localhost:8123`, gets CORS headers and preflight answers (`src/cors.js`); every other origin's preflight gets a 403.

The Trello, Todoist, Jira, Microsoft and Google callback pages load `oauth-return.js`, which hands the sign-in address to the Pomelo web tab through `localStorage` (the key `flutter-web-auth-2`) and closes the sign-in tab. The apps catch the address before the page loads, so it only runs in a browser.

`test/contract.test.js` pins the accepted request fields, response fields and status codes of v1 on both paths. A change that breaks it needs a new `/v2` path (added to `run_worker_first`, with its own contract test); v1 stays as it is. Never edit a v1 expectation to make a change pass.

Builds may send an optional `X-Pomelo-Version` header (like `0.1.2+154`). The Worker cleans it but doesn't act on it or log it yet. Never log request bodies, tokens or secrets.
