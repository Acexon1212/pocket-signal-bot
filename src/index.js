const express = require('express');
const { webhookCallback } = require('grammy');
const config = require('./config');
const { PocketOptionClient } = require('./pocketOptionClient');
const { createBot } = require('./bot');

async function main() {
  const poClient = new PocketOptionClient(
    config.POCKET_OPTION_SSID,
    config.POCKET_OPTION_WS_URL
  );
  poClient.connect();

  const bot = createBot(poClient);

  const app = express();
  app.use(express.json());

  app.get('/', (_req, res) => {
    res.json({
      ok: true,
      bot: config.BOT_NAME,
      pocketOptionConnected: poClient.connected,
      pocketOptionAuthenticated: poClient.authenticated,
    });
  });

  app.get('/health', (_req, res) => {
    res.status(200).send('OK');
  });

  if (config.RENDER_EXTERNAL_URL) {
    const webhookPath = '/telegram-webhook';
    const webhookUrl = `${config.RENDER_EXTERNAL_URL.replace(/\/$/, '')}${webhookPath}`;
    app.use(webhookPath, webhookCallback(bot, 'express'));
    app.listen(config.PORT, async () => {
      console.log(`[Server] Listening on port ${config.PORT} (webhook mode)`);
      await bot.api.setWebhook(webhookUrl);
      console.log(`[Bot] Webhook set to ${webhookUrl}`);
    });
  } else {
    app.listen(config.PORT, () => {
      console.log(`[Server] Listening on port ${config.PORT} (polling mode)`);
    });
    await bot.api.deleteWebhook({ drop_pending_updates: true });
    bot.start();
    console.log('[Bot] Started long polling.');
  }
}

main().catch((err) => {
  console.error('[Fatal]', err);
  process.exit(1);
});
