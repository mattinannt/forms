# Forms

[![Main](https://github.com/mattinannt/forms/actions/workflows/main.yml/badge.svg)](https://github.com/mattinannt/forms/actions/workflows/main.yml)
[![License](https://img.shields.io/badge/license-AGPL--3.0--only-17634b)](LICENSE)

Build a survey, share one link, and take your responses with you. Forms is a free, open source alternative to Google Forms and Microsoft Forms. The same code runs for one person or multiple teams, with every feature available on every installation.

![Forms with an interactive product feedback survey](docs/landing.png)

## Run it locally

Install Docker with Compose, then run these commands.

```sh
git clone https://github.com/mattinannt/forms.git
cd forms
docker compose up -d --build
```

Open [localhost:3000](http://localhost:3000), create an account, choose **New form** and publish. Data persists in a Docker volume. The default installation listens on loopback. Read the [hosting guide](docs/hosting.md) before connecting a domain.

## What's included

- Build with nine question types, templates, cover illustrations, required fields and a live preview.
- Publish a stable link. Edit privately, then publish again when you're ready.
- Review submissions, export CSV, close collection and archive or restore forms.
- Give colleagues viewer or editor access in separate workspaces.
- Use the same versioned HTTP API from the browser, scripts and MCP clients.

## Guides

- [Forms, teams and responses](docs/usage.md)
- [API quickstart and MCP setup](docs/api.md)
- [Deployment, backup and recovery](docs/hosting.md)
- [Production deployment reference](docs/production.md)
- [Architecture and scaling](docs/architecture.md)
- [Contributing](CONTRIBUTING.md) and [security reporting](SECURITY.md)

## Project status

Early release. One Node.js process serves the UI and API with SQLite on persistent local storage. Use a test workspace to evaluate your workflows before collecting sensitive data. This version has no email recovery, SSO or automatic retention policy.

## License

[GNU AGPL version 3 only](LICENSE). If you run a modified version over a network, offer its users the corresponding source. Fonts are locally served under the SIL Open Font License. See [third-party notices](docs/notices.md).
