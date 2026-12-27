require('dotenv').config();

const CURRENCY_PAIRS = [
  // Page 1 (matches video frame 00:50)
  'EUR/USD', 'USD/JPY',
  'GBP/USD', 'AUD/USD',
  'USD/CAD', 'USD/CHF',
  'GBP/JPY', 'EUR/JPY',
  // Page 2
  'GBP/AUD', 'CHF/JPY',
  'EUR/GBP', 'EUR/AUD',
  'AUD/JPY', 'CAD/JPY',
  'NZD/USD', 'EUR/CAD',
  // Page 3
  'AUD/CAD', 'GBP/CAD',
  'EUR/CHF', 'GBP/CHF',
  'AUD/CHF', 'NZD/JPY',
  'CAD/CHF', 'EUR/NZD',
];

const TRADING_TIMES = [
  { label: '1 minute', seconds: 60 },
  { label: '2 minutes', seconds: 120 },
  { label: '4 minutes', seconds: 240 },
  { label: '3 minutes', seconds: 180 },
  { label: '5 minutes', seconds: 300 },
  { label: '10 minutes', seconds: 600 },
  { label: '15 minutes', seconds: 900 },
];

module.exports = {
  TELEGRAM_BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN || '',
  POCKET_OPTION_SSID: process.env.POCKET_OPTION_SSID || '',
  POCKET_OPTION_WS_URL:
    process.env.POCKET_OPTION_WS_URL ||
    'wss://api-eu.po.market/socket.io/?EIO=4&transport=websocket',
  BOT_NAME: process.env.BOT_NAME || 'KATCHER AI',
  PORT: Number(process.env.PORT || 3000),
  RENDER_EXTERNAL_URL: process.env.RENDER_EXTERNAL_URL || '',
  LINKS: {
    SUPPORT_URL: process.env.SUPPORT_URL || 'https://t.me/Telegram',
    YOUTUBE_URL: process.env.YOUTUBE_URL || 'https://youtube.com',
    COMMUNITY_URL: process.env.COMMUNITY_URL || 'https://t.me/Telegram',
    LEADERBOARD_URL: process.env.LEADERBOARD_URL || 'https://t.me/Telegram',
    CASHBACK_URL: process.env.CASHBACK_URL || 'https://t.me/Telegram',
  },
  CURRENCY_PAIRS,
  TRADING_TIMES,
  PAIRS_PER_PAGE: 8,
};
