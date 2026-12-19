# Ddalbaeman · B2B QR express logistics

**0.1.0-beta — created by 박지웅 TENXTEN · Apache-2.0**

[Start here](docs/start.md) · [한국어](README.md) · [简体中文](README.zh.md) · [Box handover guide](docs/handover.md) · [Installation](docs/local-setup.md) · [Beta scope and limitations (Korean)](docs/public-beta.md) · [License](LICENSE) · [Attribution](NOTICE)

Official source: [woong160617-wq/ddalbaeman](https://github.com/woong160617-wq/ddalbaeman) · [First beta release notes](docs/releases/v0.1.0-beta.md)

Ddalbaeman helps senders, drivers and warehouses track each box from pickup to arrival. Scan only the boxes you receive. The order shows what is still missing.

## Try one order

- **One Windows PC** · Extract the separate Windows x64 trial ZIP and double-click `Start.cmd`. Choose **Start on this PC → Practice one order without saving**. Tap both sample boxes at pickup and again at the warehouse. [First steps and backups](docs/start.md#english)
- **Shared server** · Give the [source ZIP](https://github.com/woong160617-wq/ddalbaeman/archive/refs/heads/main.zip) to your administrator to set up sign-in and storage. GitHub provides source code. The PC trial is distributed separately and keeps its data on that PC.

## Field setup and international shipping

[Scanners, scales, labels and optional GPS](docs/field-kit.md#english) · [Vendor templates, customs and tax reviews](docs/trade-workflow.md#english)

Select domestic delivery or a route between China, Korea and the US. International drafts appear after the customer saves the dedicated workbook and the driver collects every box. Review limited HS suggestions and download invoice, packing and country worksheets together. Settlements support monthly customer invoices and selected filing periods, including standard quarters for California and New York. Official issuance, filing and payments are separate. Back up existing servers and apply pending migrations through 0031.

## What you can do

- Drivers can choose one or two jobs per day at `/driver` and accept jobs manually. After choosing how they travel (on foot, public transport, bicycle and so on), jobs they can carry in one trip are recommended first. The pickup neighbourhood is shown before accepting, and jobs can be ordered by distance from the driver; that position stays on the phone. Check the fee with the dispatcher if no estimate is shown. [Ranking rules and research notes, in Korean](docs/dispatch-matching.md)
- Hosts can offer a spare room or other space at `/share`. Set hours and capacity, get approval, scan incoming boxes and release capacity after physical handover. Host fees require separate arrangements.
- Administrators and dispatchers can open **Robot delivery simulator → Auto-assign a robot**. Confirm two boxes and enter the practice code after arrival in about 15 seconds. [Try a blocked route or human takeover](docs/robot-delivery.md#english). Simulations keep a separate log, leave live orders and charges unchanged and send no device commands.

Merchants can manage packing lists, flights, rates and settlement statements from `/merchant` or the installable web app at `/merchant/app`.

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
