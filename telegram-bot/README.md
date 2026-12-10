# BLOXIMAX Telegram Bot (Render)

## Render settings
- Create a **Web Service** from this GitHub repository.
- Root Directory: `telegram-bot`
- Runtime: Node
- Build Command: `npm install`
- Start Command: `npm start`
- Plan: Free (sleeps after 15 minutes idle; first request may take about a minute).

## Required environment variables
Set these in Render → Environment. Never commit secrets:
- `BOT_TOKEN`: Telegram bot token (use a newly rotated token).
- `ADMIN_ID`: Telegram numeric admin ID.
- `CF_API_TOKEN`: Cloudflare API token scoped to the BLOXIMAX account with D1:Edit permission.
- `CF_ACCOUNT_ID`: Cloudflare account ID.
- `D1_DATABASE_ID`: BLOXIMAX D1 database ID.
- `WEBHOOK_SECRET`: optional random secret string.

After the first successful deploy, the app automatically registers Telegram's webhook to `/telegram/webhook`.
The existing D1 database remains the source of truth; no data migration is performed.

## Admin
Send `/admin` in Telegram. Admin can add products, change price/stock, enable/disable products, inspect orders and receipts, approve/reject orders, and view sales stats.

## Security
Do not share bot tokens or Cloudflare API tokens in chat or commit them to GitHub. Rotate any token that has been exposed.
