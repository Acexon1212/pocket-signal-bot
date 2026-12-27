# Pocket Signal Bot

Telegram binary-options signal bot with a dark-mode Workspace UI, Pocket Option SSID WebSocket integration, technical analysis engine (RSI, MACD, Bollinger Bands, EMAs, Support/Resistance), and dynamic SVG-to-PNG signal cards.

## Features

- **Welcome & Main Menu**: `How the bot works ?`, `Leaderboard`, `Cashback`, `YouTube`, `Community`, `SUPPORT`, and `WORKSPACE`
- **Workspace Flow**:
  - **Market**: `STOCK` or `OTC`
  - **Pair**: 24 currency pairs across 3 pages + `✦ Recommended by GPT (BETA)` scanner
  - **Time**: `1m`, `2m`, `3m`, `4m`, `5m`, `10m`, `15m`
  - **Summary Card**: Copyable pair name, UTC-4 timestamp, `GET A SIGNAL` & `CHANGE SETTINGS`
- **Signal Card**: Dynamically rendered dark-mode PNG (`HIGHER` / `LOWER`, `Level`, `Forecast Probability`, `Precision`, live sparkline) + full technical breakdown + `↻ Retry` button
- **Pocket Option SSID Support**: Connects via WebSocket using a secondary account's `POCKET_OPTION_SSID` (with automatic fallback if not set)
- **Render-Ready**: Includes Express `/health` endpoint, automatic webhook mode when `RENDER_EXTERNAL_URL` is set, and `render.yaml` Blueprint.

## Local Setup

1. Copy `.env.example` to `.env` and fill in:
   - `TELEGRAM_BOT_TOKEN` (from `@BotFather`)
   - `POCKET_OPTION_SSID` (from your secondary Pocket Option account)
2. Install & run:
   ```bash
   npm install
   npm test
   npm start
   ```

## Deploy to GitHub & Render

1. Push this folder to a GitHub repository.
2. In Render, click **New +** -> **Blueprint** (or **Web Service**) and connect your GitHub repo.
3. Set `TELEGRAM_BOT_TOKEN` and `POCKET_OPTION_SSID` in Render's Environment Variables.
4. Render automatically provides `RENDER_EXTERNAL_URL`, so the bot switches to webhook mode and stays live.
