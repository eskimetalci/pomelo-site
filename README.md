# pomelo-site

Pomelo's website at https://pomelo.meloflow.dev: home, support, privacy policy, and `app.json` (the app's forced-update check).

Served by Cloudflare Workers static assets (`wrangler.jsonc`). Pushing to `main` deploys.

Files in `public/` are served as they are. `/privacy` and `/privacy.html` both work.

## Keep in sync with the old site

Installed builds up to 0.1.1 read `https://eskimetalci.github.io/pomelo-docs/app.json` and open the privacy policy there. Until those builds are gone, change `app.json` in both places.

The old host also keeps the Trello and Todoist sign-in callbacks and the App Links files (`eskimetalci.github.io` root). Don't move them here without a new build and the providers' settings.
