# BM Automation Agent v0.4 — Multi-profile batch workflow

Remote browser workspace for authorized operators managing multiple existing Facebook profiles. This version adds batch preparation and independent tracking of one portfolio draft per selected browser profile.

## Run
1. Install Docker Engine and Docker Compose.
2. Copy `.env.example` to `.env` and set a long, unique `ADMIN_API_KEY`.
3. Run `docker compose up --build -d`.
4. Dashboard: http://localhost:5173
5. Remote browser desktop: http://localhost:6080/vnc.html

Create a browser profile for each Facebook profile you are authorized to operate. Start each profile and sign in manually in the remote browser. Browser data is persisted separately in `./data/profiles`.

## v0.4 multi-profile workflow
1. Open **Portfólios empresariais**.
2. Select one or more existing browser profiles (up to 20 per batch).
3. Enter the portfolio name and business contact details.
4. Create the batch. The backend saves one independently tracked draft per selected profile.
5. Click **Preparar sessões**. The service starts each selected browser profile if needed and navigates it to Meta Business Suite.
6. Sign in manually to each profile, complete the official Meta flow, and confirm each creation yourself.
7. Record each result individually in the dashboard. The recorded result is explicitly an operator report, not an API-verified result.

Batch drafts are persisted in `./data/app/portfolio-drafts.json`. The API also provides a batch listing endpoint at `/api/portfolio-batches`.

## What is and is not automated
Automated: batch creation of local drafts, profile/session startup, opening the official Business Suite page, status tracking, and audit entries.

Not automated: submitting Meta's portfolio creation form, completing identity or email verification, solving CAPTCHA, bypassing two-factor authentication, circumventing account eligibility or creation limits, or claiming a portfolio exists without operator confirmation. Meta's interface and eligibility requirements can vary by account and may change. The final creation step remains in Meta's official UI.

## Security and production notes
This is a development scaffold, not production-ready. It uses a single administrative API key and a shared remote desktop endpoint. Do not expose the dashboard, API, or noVNC publicly without authentication and TLS. For production, implement individual login, tenant RBAC, per-user browser isolation, authenticated remote desktop access, encrypted profile storage, backups, CSRF/rate limiting, and audit retention.

Use only profiles and business assets you own or are explicitly authorized to manage, and follow Meta's terms and eligibility rules. This tool does not create Facebook personal accounts or import/extract session cookies or tokens.

## Sincronização automática
`scripts/auto-sync.sh` envia as mudanças ao GitHub a cada 5 min (launchd, macOS). Ele aborta se achar chaves nas mudanças. Log: `~/Library/Logs/bm-auto-sync.log`.
