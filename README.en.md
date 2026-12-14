# Ddalbaeman · B2B QR express logistics

**0.1.0-beta — created by 박지웅 TENXTEN · Apache-2.0**

[Start here](docs/start.md) · [한국어](README.md) · [简体中文](README.zh.md) · [Box handover guide](docs/handover.md) · [Installation](docs/local-setup.md) · [Beta scope and limitations (Korean)](docs/public-beta.md) · [License](LICENSE) · [Attribution](NOTICE)

Official source: [woong160617-wq/ddalbaeman](https://github.com/woong160617-wq/ddalbaeman) · [First beta release notes](docs/releases/v0.1.0-beta.md)

A modular logistics workspace for administrators, merchants and drivers. It covers QR sticker waybills, pickup and warehouse scans, delivery signatures, flight/master tracking, packing lists and consolidation, pricing and settlement statements. The merchant workspace runs on desktop and as an installable mobile web app; the driver interface is designed for phones.

Separate language packs cover Korean, English, Simplified Chinese, Vietnamese, Japanese, Russian and Spanish. Monetary records support KRW, CNY, USD and VND. Selecting a language does not change currencies or accounting rules.

## Local evaluation

Use Node.js 24, npm and Git.

```sh
npm ci
npm run setup:local
npm run db:local
npm run dev
```

Open the Local URL printed by the server. `setup:local` preserves an existing `.env`. The example owner is a local synthetic account; only a matching configured owner can create the initial administrator. Local storage is separate from production.

**Authentication currently depends on the OpenAI Sites gateway. Independent production hosting requires a verified authentication adapter and separately provisioned storage. Do not trust identity headers supplied by public clients.** Read [local setup and deployment boundaries](docs/local-setup.md) before deployment.

```sh
npm run typecheck
npm run build
npm test
```

Integration tests run the built Worker with isolated temporary D1/R2 storage. Load measurements are specific to the test environment, not a guaranteed production user limit.

## What is still limited

- This is beta software. Physical printers, scales, mobile devices and field operations need validation.
- Carrier APIs, external SMS/email delivery, payment processing and actual transfers are not connected. Financial actions record and calculate transactions; they do not move money.
- Operational alerts are checked while the administration workspace is open. A permanent server scheduler is not included.
- Restore drills, attachment malware scanning and sustained production load validation remain outstanding.
- Some translations are drafts and need native logistics terminology review.
- Mobile apps are PWAs, not native App Store/Google Play packages.
- The existing hosted site is owner-only; publishing source does not open that site or its customer tracking pages to guests.

## Structure

`app/` contains routes, `features/` contains separate business screens, `domain/` holds business rules and language packs, `server/services/` implements backend workflows, and `db/` plus `drizzle/` own schema and migrations. Main components compose the modules instead of concentrating every workflow in one file.

## Attribution and contributions

Copyright 2026 **박지웅 TENXTEN**. Original project code is licensed under [Apache-2.0](LICENSE). Retain applicable copyright and attribution notices and comply with the license when redistributing. This license does not add a permanent UI-banner requirement. Attribution does not imply endorsement or affiliation.

Dependencies keep their own licenses; see [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt). See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md) before sending changes or reporting security issues.

After committing reviewed source, `npm run release:export` creates a source-only copy without Git history, local data, secrets or the original Site ID. Configure your own deployment. This command does not upload anything to GitHub.
