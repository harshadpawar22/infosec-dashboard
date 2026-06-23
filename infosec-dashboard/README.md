<h1 align="center">InfoSec Dashboard</h1>

<p align="center">
  <b>One console for every vulnerability and alert a security team tracks —</b><br>
  VA/PT, code review, DAM, DLP, GRC and TPRM, with SOP-driven SLA tracking, scanner-report ingestion, and CyberArk SSO.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Node.js-18%2B-339933?logo=node.js&logoColor=white" alt="Node.js">
  <img src="https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black" alt="React">
  <img src="https://img.shields.io/badge/Express-4-000000?logo=express&logoColor=white" alt="Express">
  <img src="https://img.shields.io/badge/SQL%20Server-2022-CC2927?logo=microsoftsqlserver&logoColor=white" alt="SQL Server">
  <img src="https://img.shields.io/badge/Docker-ready-2496ED?logo=docker&logoColor=white" alt="Docker">
  <img src="https://img.shields.io/badge/SSO-CyberArk%20SAML%20%2F%20OIDC-FF2D20" alt="CyberArk SSO">
  <img src="https://img.shields.io/badge/License-MIT-blue" alt="License: MIT">
</p>

---

Security teams juggle findings across a dozen tools — Nessus, Qualys, Fortify, Imperva, Forcepoint, vendor assessments, manual pen-tests — usually stitched together in spreadsheets. **InfoSec Dashboard** brings them into one place: every finding mapped to an application and network zone, its remediation deadline computed automatically from your closure-timeline SOP, and a clean view of what's breached, what's pending, and what's due — for analysts and for stakeholders.

It runs in **demo mode with zero infrastructure** (no identity provider, no database) so you can try it in one command, then goes to production by setting a few environment variables.

> **Note:** This project ships with realistic but entirely synthetic sample data. It contains no real organizational data.

## Table of contents

- [Highlights](#highlights)
- [Screenshots](#screenshots)
- [Features](#features)
- [Tech stack](#tech-stack)
- [Architecture](#architecture)
- [Quick start (demo mode)](#quick-start-demo-mode)
- [Production deployment](#production-deployment)
- [The TAT / SLA engine](#the-tat--sla-engine)
- [Configuration reference](#configuration-reference)
- [Project structure](#project-structure)
- [Security](#security)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [License](#license)

## Highlights

- **Unified tracker** across six security workstreams — VA/PT, Code Review, DAM, DLP, GRC, TPRM.
- **Policy-driven SLAs** — remediation deadlines are computed from a configurable TAT matrix (by category, severity, and compensatory controls), and findings are flagged **Breached / At-risk / On-track** live.
- **Tool-agnostic ingestion** — upload a scanner CSV from any tool; it's parsed, normalized and imported.
- **CyberArk SSO + RBAC** — access is gated by your identity provider; analysts and leads can edit, stakeholders are read-only.
- **Stakeholder-ready reporting** — closed vs pending, breach counts, risk profile and a per-application breakdown, printable to PDF.
- **Dark / light mode**, responsive layout, no telemetry.

## Screenshots

![Dashboard overview](docs/screenshots/overview.png)
![Finding detail](docs/screenshots/finding-detail.png)
![Stakeholder report](docs/screenshots/report.png)


## Features

| Area | What it does |
|---|---|
| **Overview** | KPI tiles, severity distribution, per-module coverage, exposure by network zone, remediation throughput, and an **SLA breach-pressure** panel that surfaces what's closest to breaching. |
| **Module trackers** | A normalized, filterable table per workstream (search + filter by severity, zone, status). Each finding maps to an application, environment (DMZ / MZ / Internal / Cloud) and asset. |
| **Finding detail** | Full record with CVSS, owner, the exact TAT policy applied, and a live SLA countdown. Edit status and reassign owner inline; the SLA recomputes on save. |
| **Ingest** | Upload a scanner CSV export, tag it with a source and (for VA/PT & Code Review) an assessment category and compensatory-controls flag, and import the parsed findings. |
| **TAT policy** | Renders your closure-timeline SOP as reference tables — useful for stakeholders and auditors. |
| **Stakeholder reports** | Executive summary, risk profile, closed/pending/breach stats and a per-application breakdown, exportable to PDF. |
| **Access control** | CyberArk SSO with three roles — InfoSec Lead, InfoSec Analyst (full), and Business Stakeholder (read-only). |

## Tech stack

- **Frontend:** React 18 + Vite, Recharts, Lucide icons (no heavy UI framework — inline-styled, themeable).
- **Backend:** Node.js + Express, session-based auth.
- **Database:** Microsoft SQL Server (with an in-memory store for demo mode).
- **Auth:** CyberArk Identity via SAML 2.0 or OpenID Connect (Passport / openid-client).
- **Packaging:** Docker + Docker Compose.

## Architecture

```
                     ┌─────────────────────────────────────────────┐
   Browser  ──HTTPS──►            Express server                    │
   (React SPA)        │  /auth/*   CyberArk Identity (SAML / OIDC)  │──► SSO
        ▲             │  /api/*    findings · ingest · policy       │
        │             │            (session cookie + RBAC)          │──► SQL Server
        └─────────────┤  static    serves the built React app      │
                      └─────────────────────────────────────────────┘
```

The React app and the API are served from the same origin in production. A shared TAT engine (`server/src/tat.js`) is the single source of truth for SLA calculations, mirrored in the UI for the policy page.

## Quick start (demo mode)

No CyberArk and no database required — runs entirely on built-in sample data.

### Option A — Docker (one command)

```bash
git clone https://github.com/harshadpawar22/infosec-dashboard.git
cd infosec-dashboard
docker compose up --build
```

Open **http://localhost:8080**. (Older Docker installs: `docker-compose up --build`.)

### Option B — npm (Node.js 18+)

Two terminals from the project root:

```bash
# Terminal 1 — API
cd server
npm install
npm start            # http://localhost:8080

# Terminal 2 — frontend (hot reload)
cd web
npm install
npm run dev          # http://localhost:5173  (proxies the API)
```

Open **http://localhost:5173**, pick a role (Analyst = full access), and sign in — in demo mode this logs you straight in. Health check: `http://localhost:8080/api/me` returns `{"authenticated":false,"demo":true,"user":null}`.

> Pure-offline preview (no backend at all): run the frontend with `VITE_DEMO=1 npm run dev`.

## Production deployment

### 1. Database

Create the schema once against your SQL Server instance:

```bash
sqlcmd -S <your-sql-host> -U <admin> -P <password> -i server/sql/schema.sql
```

Set the `DB_*` variables (see [Configuration](#configuration-reference)). When `DB_SERVER` is set and `AUTH_MODE` is not `demo`, the app uses SQL Server automatically.

### 2. CyberArk SSO

The app supports **both SAML and OIDC**, so you don't have to decide up front — your CyberArk Identity admin registers the app and gives you the values. OIDC is the simpler path for a new web app.

<details>
<summary><b>OpenID Connect (recommended)</b></summary>

1. In CyberArk Identity, add a **Web App → OIDC** (Authorization Code flow).
2. Redirect/Callback URL: `https://<your-host>/auth/callback`
3. Add a **groups** claim to the ID token (used for RBAC).
4. Set:

```env
AUTH_MODE=oidc
OIDC_ISSUER=https://<tenant>.id.cyberark.cloud/<app-path>
OIDC_CLIENT_ID=...
OIDC_CLIENT_SECRET=...
OIDC_CALLBACK_URL=https://<your-host>/auth/callback
OIDC_GROUP_CLAIM=groups
```
</details>

<details>
<summary><b>SAML 2.0</b></summary>

1. Add a **Web App → SAML**. SP Entity ID: `infosec-dashboard` (or your choice).
2. ACS / Callback URL: `https://<your-host>/auth/callback`
3. Add a **groups** attribute to the assertion.
4. Set:

```env
AUTH_MODE=saml
SAML_ENTRY_POINT=<IdP SSO URL>
SAML_ISSUER=infosec-dashboard
SAML_CALLBACK_URL=https://<your-host>/auth/callback
SAML_IDP_CERT=-----BEGIN CERTIFICATE-----\n...\n-----END CERTIFICATE-----
```
</details>

### 3. RBAC

Map your CyberArk groups to roles; anyone not in a listed group gets **read-only** access.

```env
ROLE_LEAD_GROUP=INFOSEC-LEADS
ROLE_ANALYST_GROUP=INFOSEC-ANALYSTS
ROLE_STAKEHOLDER_GROUP=INFOSEC-STAKEHOLDERS
```

| Role | Access |
|---|---|
| InfoSec Lead / Analyst | Full — view, ingest, update |
| Business Stakeholder | Read-only — overview + reports |

### 4. Build and run

```bash
docker compose --profile prod up --build -d
```

Place it behind your reverse proxy with TLS, on the intranet. A single small VM (2 vCPU / 4 GB) comfortably runs the app plus SQL Server Express (free).

## The TAT / SLA engine

Every finding's due date is its discovery date plus a remediation **TAT (turnaround time)** chosen by **assessment category → severity → whether compensatory controls exist**. Findings are flagged live as **On-track**, **At-risk** (≤ 7 days), **Breached**, or **Resolved**. The policy lives in one file (`server/src/tat.js`) — edit a number there and the whole app follows.

Default matrix (days):

| Category | Severity | With comp. controls | No comp. control |
|---|---|---|---|
| PT / Code Review — Public App/API | Critical / High | 60 | 30 |
| | Medium / Low | 120 / 180 | 60 / 90 |
| PT / Code Review — Private / IP-whitelisted | Critical / High | 90 | 45 |
| | Medium / Low | 180 / 240 | 90 / 120 |
| VA — MZ / DMZ / Cloud Servers | Crit-High · Medium · Low | 30 · 60 · 90 | base timeline applied |
| Network VAPT | Critical / High | 90 | 45 |
| | Medium / Low | 180 / 240 | 90 / 120 |

DAM / DLP / GRC / TPRM run on a separate, editable internal alert SLA (Critical 15 / High 30 / Medium 45 / Low 90).

## Configuration reference

All settings are environment variables — copy `.env.example` to `server/.env`, or set them in your platform / Docker. Leave them as-is for demo mode.

| Variable | Description |
|---|---|
| `AUTH_MODE` | `demo` \| `saml` \| `oidc` |
| `PORT` | HTTP port (default `8080`) |
| `APP_BASE_URL` | Public base URL (controls secure-cookie flag) |
| `SESSION_SECRET` | Secret used to sign session cookies — **change this** |
| `DB_SERVER` / `DB_PORT` / `DB_NAME` / `DB_USER` / `DB_PASSWORD` | SQL Server connection |
| `OIDC_*` / `SAML_*` | CyberArk Identity settings (see above) |
| `ROLE_*_GROUP` | CyberArk group → role mapping |

See [`.env.example`](.env.example) for the full annotated list.

## Project structure

```
infosec-dashboard/
├── server/                  Node + Express API
│   ├── src/
│   │   ├── index.js         entry — serves API + the built frontend
│   │   ├── config.js        env-driven configuration
│   │   ├── auth.js          CyberArk SSO (SAML + OIDC) + RBAC
│   │   ├── db.js            SQL Server connection pool
│   │   ├── store.js         data layer (SQL Server + in-memory demo)
│   │   ├── tat.js           TAT / SLA policy engine (single source of truth)
│   │   ├── parsers.js       scanner CSV → normalized findings
│   │   ├── routes.js        findings · ingest · policy endpoints
│   │   └── seed.js          demo dataset
│   └── sql/schema.sql       SQL Server schema
├── web/                     React dashboard (Vite)
│   └── src/App.jsx          the full UI, wired to the API
├── docker-compose.yml
├── Dockerfile
└── .env.example
```

## Security

This handles sensitive vulnerability data — treat it accordingly before production:

- Serve over **HTTPS** and restrict to the **intranet** (network ACLs / reverse proxy).
- Set a strong `SESSION_SECRET`; use a dedicated least-privilege SQL login.
- Enable **encryption at rest** on the database.
- Never commit `.env` or secrets — they're git-ignored by default.
- For multiple instances, replace the in-memory session store with a shared one (e.g. Redis).

## Roadmap

- [ ] Native parsers for `.nessus`, Qualys XML and Fortify `.fpr`
- [ ] Pre-breach alerts (email / Microsoft Teams)
- [ ] Per-finding comments and evidence attachments
- [ ] In-app editing of the TAT matrix
- [ ] Bulk actions and CSV export of filtered views

## Contributing

Contributions are welcome. Open an issue to discuss a change, or fork the repo and submit a pull request. Please keep the demo mode working (it's how reviewers try the project) and run the frontend build before submitting.

## License

Released under the [MIT License](LICENSE). You're free to use, modify and deploy it.

---

<p align="center"><sub>Built for security teams who are tired of tracking vulnerabilities in spreadsheets.</sub></p>
