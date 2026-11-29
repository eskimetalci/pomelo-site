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
