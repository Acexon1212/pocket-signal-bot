const { Bot, InlineKeyboard, InputFile } = require('grammy');
const config = require('./config');
const { analyzeCandles } = require('./indicators');
const {
  renderWelcomeCard,
  renderWorkspaceCard,
  renderSignalCard,
} = require('./cardGenerator');

// Per-user workspace state (in-memory; resets on restart)
const userSessions = new Map();

function getSession(userId) {
  if (!userSessions.has(userId)) {
    userSessions.set(userId, {
      market: 'OTC',
      pair: 'EUR/USD',
      pairPage: 0,
      timeframeSeconds: 60,
      timeframeLabel: '1 minute',
    });
  }
  return userSessions.get(userId);
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function formatUtcMinus4() {
  const now = new Date(Date.now() - 4 * 60 * 60 * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  const hh = pad(now.getUTCHours());
  const mm = pad(now.getUTCMinutes());
  const ss = pad(now.getUTCSeconds());
  const month = pad(now.getUTCMonth() + 1);
  const day = pad(now.getUTCDate());
  const year = now.getUTCFullYear();
  return `${hh}:${mm}:${ss} | ${month}/${day}/${year} UTC-4`;
}

function buildMainMenuKeyboard() {
  return new InlineKeyboard()
    .text('How the bot works ?', 'how_it_works')
    .row()
    .url('Leaderboard 📈', config.LINKS.LEADERBOARD_URL)
    .url('Cashback 💰', config.LINKS.CASHBACK_URL)
    .row()
    .url('YouTube', config.LINKS.YOUTUBE_URL)
    .url('Community', config.LINKS.COMMUNITY_URL)
    .row()
    .url('SUPPORT 💬', config.LINKS.SUPPORT_URL)
    .row()
    .text('WORKSPACE 💻', 'ws_market');
}

function buildMarketKeyboard() {
  return new InlineKeyboard()
    .text('SELECT ▸ MARKET TYPE', 'noop')
    .row()
    .text('STOCK', 'set_market:STOCK')
    .text('OTC', 'set_market:OTC')
    .row()
    .text('Back to menu', 'main_menu');
}

function buildPairKeyboard(page = 0) {
  const totalPages = Math.ceil(config.CURRENCY_PAIRS.length / config.PAIRS_PER_PAGE);
  const safePage = ((page % totalPages) + totalPages) % totalPages;
  const start = safePage * config.PAIRS_PER_PAGE;
  const slice = config.CURRENCY_PAIRS.slice(start, start + config.PAIRS_PER_PAGE);

  const kb = new InlineKeyboard().text('SELECT ▸ CURRENCY PAIR', 'noop').row();
  for (let i = 0; i < slice.length; i += 2) {
    kb.text(slice[i], `set_pair:${slice[i]}`);
    if (slice[i + 1]) {
      kb.text(slice[i + 1], `set_pair:${slice[i + 1]}`);
    }
    kb.row();
  }

  kb.text('✦ Recommended by GPT (BETA)', 'recommend_pair')
    .row()
    .text('←', `pair_page:${safePage - 1}`)
    .text(`${safePage + 1}/${totalPages}`, 'noop')
    .text('→', `pair_page:${safePage + 1}`)
    .row()
    .text('Back', 'ws_market');

  return kb;
}

function buildTimeKeyboard() {
  return new InlineKeyboard()
    .text('SELECT ▸ TRADING TIME', 'noop')
    .row()
    .text('1 minute', 'set_time:60:1 minute')
    .row()
    .text('2 minutes', 'set_time:120:2 minutes')
    .text('4 minutes', 'set_time:240:4 minutes')
    .text('3 minutes', 'set_time:180:3 minutes')
    .row()
    .text('5 minutes', 'set_time:300:5 minutes')
    .text('10 minutes', 'set_time:600:10 minutes')
    .text('15 minutes', 'set_time:900:15 minutes')
    .row()
    .text('Back', 'ws_pair');
}

function buildWorkspaceSummaryText(session) {
  const marketLabel = session.market === 'OTC' ? 'OTC MARKET' : 'STOCK MARKET';
  const displayPair =
    session.market === 'OTC' ? `${session.pair} OTC` : session.pair;

  return (
    `<b>WORKSPACE</b>\n\n` +
    `<b>CATEGORY</b>   CURRENCIES\n` +
    `                 ${marketLabel}\n\n` +
    `<b>PAIR</b>          <code>${escapeHtml(displayPair)}</code>\n` +
    `                 ${formatUtcMinus4()}\n\n` +
    `<b>T. TIME</b>      ${escapeHtml(session.timeframeLabel.toUpperCase())}\n\n` +
    `                 <i>${escapeHtml(config.BOT_NAME)} BETA</i>\n\n` +
    `                 INFORMATION\n` +
    `                 IS RELEVANT WITHIN\n` +
    `                 A MINUTE AFTER RECEIVING\n` +
    `                 <a href="${escapeHtml(config.LINKS.SUPPORT_URL)}">CONTACT SUPPORT ↗</a>`
  );
}

function buildSignalCaption(signal) {
  const arrow = signal.direction === 'HIGHER' ? '↑' : '↓';
  const displayPair =
    signal.market === 'OTC' ? `${signal.pair} OTC` : signal.pair;

  let text =
    `📊 <code>${escapeHtml(displayPair)}</code> Forecast (+${signal.forecastPct}%)\n` +
    `• <b>${signal.direction} ${arrow}</b> | [${escapeHtml(signal.riskLabel)}]\n\n` +
    `🌐 <b>Market Overview:</b>\n` +
    `• Volatility: <i>${escapeHtml(signal.volatility)}</i>\n` +
    `• Sentiment: <i>${escapeHtml(signal.sentiment)}</i>\n` +
    `• Volume: <i>${escapeHtml(signal.volumeDesc)}</i>\n\n` +
    `📈 <b>Market Snapshot:</b>\n`;

  if (signal.market === 'OTC') {
    text += `• Not available on OTC Markets\n\n`;
  } else {
    text +=
      `• Current value: <code>${signal.currentValue}</code>\n` +
      `• Support (S1): <code>${signal.supportS1}</code>\n` +
      `• Resistance (R1): <code>${signal.resistanceR1}</code>\n\n` +
      `📊 <b>TradingView Rating:</b>\n` +
      `• Summary: <b>${signal.summaryRating}</b>\n` +
      `• Moving Averages: <b>${signal.maRating}</b>\n` +
      `• Oscillators: <b>${signal.oscRating}</b>\n\n`;
  }

  text +=
    `💡 <b>Additional Metrics:</b>\n` +
    `• Bid-Ask Spread: <i>${escapeHtml(signal.spreadDesc)}</i>\n` +
    `• Volume Profile: <i>${escapeHtml(signal.volumeProfileDesc)}</i>\n` +
    `• Order Flow: <i>${escapeHtml(signal.orderFlowDesc)}</i>\n\n` +
    `📉 <b>Technical Analysis:</b>\n` +
    `• RSI (14): <i>${escapeHtml(signal.rsiDesc)}</i>\n` +
    `• MACD: <i>${escapeHtml(signal.macdDesc)}</i>\n` +
    `• Bollinger Bands: <i>${escapeHtml(signal.bbDesc)}</i>\n` +
    `• Pattern: <i>${escapeHtml(signal.pattern)}</i>`;

  return text;
}

async function editOrSendPhoto(ctx, pngBuffer, replyMarkup, caption = '') {
  const media = {
    type: 'photo',
    media: new InputFile(pngBuffer, 'card.png'),
    ...(caption ? { caption, parse_mode: 'HTML' } : {}),
  };

  try {
    await ctx.editMessageMedia(media, { reply_markup: replyMarkup });
  } catch {
    await ctx.replyWithPhoto(new InputFile(pngBuffer, 'card.png'), {
      ...(caption ? { caption, parse_mode: 'HTML' } : {}),
      reply_markup: replyMarkup,
    });
  }
}

function createBot(poClient) {
  if (!config.TELEGRAM_BOT_TOKEN) {
    throw new Error('TELEGRAM_BOT_TOKEN is missing in environment variables.');
  }

  const bot = new Bot(config.TELEGRAM_BOT_TOKEN);

  bot.command('start', async (ctx) => {
    const png = renderWelcomeCard();
    await ctx.replyWithPhoto(new InputFile(png, 'welcome.png'), {
      reply_markup: buildMainMenuKeyboard(),
    });
  });

  bot.callbackQuery('noop', async (ctx) => {
    await ctx.answerCallbackQuery();
  });

  bot.callbackQuery('main_menu', async (ctx) => {
    await ctx.answerCallbackQuery();
    const png = renderWelcomeCard();
    await editOrSendPhoto(ctx, png, buildMainMenuKeyboard());
  });

  bot.callbackQuery('how_it_works', async (ctx) => {
    await ctx.answerCallbackQuery();
    const text =
      `<b>How ${escapeHtml(config.BOT_NAME)} Works</b>\n\n` +
      `1. Open <b>WORKSPACE 💻</b> and choose <b>STOCK</b> or <b>OTC</b>.\n` +
      `2. Select your currency pair (or let <b>Recommended by GPT</b> pick one).\n` +
      `3. Choose your trading expiration time (1–15 minutes).\n` +
      `4. Tap <b>GET A SIGNAL</b> to receive live technical analysis (RSI, MACD, Bollinger Bands, S/R).\n\n` +
      `<i>Note: Trading involves financial risk. Signals are informational only.</i>`;

    await ctx.reply(text, {
      parse_mode: 'HTML',
      reply_markup: new InlineKeyboard().text('Back to menu', 'main_menu'),
    });
  });

  bot.callbackQuery('ws_market', async (ctx) => {
    await ctx.answerCallbackQuery();
    const png = renderWorkspaceCard(
      'Market',
      'Choose the type of market where you plan to trade.',
      '(If the stock market is closed, you can switch to the OTC market)'
    );
    await editOrSendPhoto(ctx, png, buildMarketKeyboard());
  });

  bot.callbackQuery(/^set_market:(STOCK|OTC)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const session = getSession(ctx.from.id);
    session.market = ctx.match[1];
    session.pairPage = 0;

    const png = renderWorkspaceCard(
      'Pair',
      'Select the currency pair that you plan to trade.'
    );
    await editOrSendPhoto(ctx, png, buildPairKeyboard(session.pairPage));
  });

  bot.callbackQuery('ws_pair', async (ctx) => {
    await ctx.answerCallbackQuery();
    const session = getSession(ctx.from.id);
    const png = renderWorkspaceCard(
      'Pair',
      'Select the currency pair that you plan to trade.'
    );
    await editOrSendPhoto(ctx, png, buildPairKeyboard(session.pairPage));
  });

  bot.callbackQuery(/^pair_page:(-?\d+)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const session = getSession(ctx.from.id);
    const totalPages = Math.ceil(config.CURRENCY_PAIRS.length / config.PAIRS_PER_PAGE);
    const requested = Number(ctx.match[1]);
    session.pairPage = ((requested % totalPages) + totalPages) % totalPages;

    await ctx.editReplyMarkup({
      reply_markup: buildPairKeyboard(session.pairPage),
    });
  });

  bot.callbackQuery(/^set_pair:(.+)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const session = getSession(ctx.from.id);
    session.pair = ctx.match[1];

    const png = renderWorkspaceCard(
      'Time',
      'Choose the trading time that suits you the most.',
      "(The lower the time value, the less accurate the bot's forecast will be)"
    );
    await editOrSendPhoto(ctx, png, buildTimeKeyboard());
  });

  bot.callbackQuery('recommend_pair', async (ctx) => {
    await ctx.answerCallbackQuery({ text: 'Scanning pairs for best setup...' });
    const session = getSession(ctx.from.id);
    const candidates = config.CURRENCY_PAIRS.slice(0, 6);
    let bestPair = candidates[0];
    let bestProb = 0;

    for (const pair of candidates) {
      const { candles, source } = await poClient.getCandles(
        pair,
        session.market,
        session.timeframeSeconds
      );
      const sig = analyzeCandles({
        pair,
        market: session.market,
        timeframeSeconds: session.timeframeSeconds,
        candles,
        source,
      });
      if (sig.probability > bestProb) {
        bestProb = sig.probability;
        bestPair = pair;
      }
    }

    session.pair = bestPair;
    const png = renderWorkspaceCard(
      'Time',
      `Recommended: ${bestPair}. Choose trading time.`,
      "(The lower the time value, the less accurate the bot's forecast will be)"
    );
    await editOrSendPhoto(ctx, png, buildTimeKeyboard());
  });

  bot.callbackQuery(/^set_time:(\d+):(.+)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const session = getSession(ctx.from.id);
    session.timeframeSeconds = Number(ctx.match[1]);
    session.timeframeLabel = ctx.match[2];

    const summaryKb = new InlineKeyboard()
      .text('GET A SIGNAL', 'get_signal')
      .text('CHANGE SETTINGS', 'ws_market');

    await ctx.reply(buildWorkspaceSummaryText(session), {
      parse_mode: 'HTML',
      disable_web_page_preview: true,
      reply_markup: summaryKb,
    });
  });

  const handleGetSignal = async (ctx) => {
    await ctx.answerCallbackQuery({ text: 'Analyzing market...' });
    const session = getSession(ctx.from.id);
    const { candles, source } = await poClient.getCandles(
      session.pair,
      session.market,
      session.timeframeSeconds
    );
    const signal = analyzeCandles({
      pair: session.pair,
      market: session.market,
      timeframeSeconds: session.timeframeSeconds,
      candles,
      source,
    });

    const png = renderSignalCard(signal);
    const caption = buildSignalCaption(signal);
    const retryKb = new InlineKeyboard().text('↻ Retry', 'retry_signal');

    await ctx.replyWithPhoto(new InputFile(png, 'signal.png'), {
      caption,
      parse_mode: 'HTML',
      reply_markup: retryKb,
    });
  };

  bot.callbackQuery('get_signal', handleGetSignal);
  bot.callbackQuery('retry_signal', handleGetSignal);

  bot.catch((err) => {
    console.error('[Bot] Unhandled error:', err);
  });

  return bot;
}

module.exports = {
  createBot,
};
