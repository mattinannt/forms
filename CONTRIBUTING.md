# Contributing to Forms

Thanks for helping people collect data on their own terms. For larger changes, open an issue to describe the workflow and proposed behavior first. Follow the [code of conduct](CODE_OF_CONDUCT.md).

## Local development

Use the version in `.node-version`. Run `npm ci --ignore-scripts`. In one terminal run `APP_ORIGIN=http://localhost:5173 npm start`. In another run `npm run dev` and open [localhost:5173](http://localhost:5173). Restart the API process after server changes. The UI development server proxies API requests to port 3000.

## Before opening a pull request

```sh
npm run format
npm run lint
npm run typecheck
npm run check:api
npm run audit:dependencies
npm test
npm run build
npx playwright install chromium
npm run e2e
```

Use `CHROMIUM_PATH` to select an installed Chromium binary. CI also runs Firefox and WebKit. Each E2E run starts an isolated server on port 3124 with an in-memory database.

Include the user-visible change, tests, migration impact and screenshots for UI changes. Use synthetic data. Check keyboard navigation, small screens and error states. For an API operation, update the schemas, permissions, service, MCP behavior, tenant tests and docs. See [architecture](docs/architecture.md).

Regenerate the original landscapes with `npm run art`. Commit updated assets with their source. All contributions are under AGPL-3.0-only. Never submit production data or secrets.
