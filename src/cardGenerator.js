const { Resvg } = require('@resvg/resvg-js');

function svgToPng(svg) {
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: 800 },
  });
  return resvg.render().asPng();
}

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderWelcomeCard() {
  const svg = `
<svg width="800" height="440" viewBox="0 0 800 440" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0b0d14"/>
      <stop offset="100%" stop-color="#121624"/>
    </linearGradient>
    <linearGradient id="ring" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#38bdf8"/>
      <stop offset="50%" stop-color="#a855f7"/>
      <stop offset="100%" stop-color="#f97316"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="40%" r="45%">
      <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.22"/>
      <stop offset="60%" stop-color="#f97316" stop-opacity="0.08"/>
      <stop offset="100%" stop-color="#0b0d14" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="800" height="440" rx="24" fill="url(#bg)"/>
  <rect width="800" height="440" rx="24" fill="url(#glow)"/>
  <rect x="330" y="95" width="140" height="140" rx="34" fill="#0d111b" stroke="url(#ring)" stroke-width="5"/>
  <circle cx="378" cy="165" r="11" fill="#f8fafc"/>
  <circle cx="422" cy="165" r="11" fill="#f8fafc"/>
  <text x="400" y="285" text-anchor="middle" fill="#94a3b8" font-family="DejaVu Sans, Arial, sans-serif" font-size="16" font-weight="600" letter-spacing="3">YOU ARE CONNECTED</text>
  <text x="400" y="340" text-anchor="middle" fill="#ffffff" font-family="DejaVu Sans, Arial, sans-serif" font-size="42" font-weight="700">Let's Start Trading</text>
</svg>`;
  return svgToPng(svg);
}

function renderWorkspaceCard(title, subtitle, note = '') {
  const svg = `
<svg width="800" height="420" viewBox="0 0 800 420" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#090b10"/>
      <stop offset="100%" stop-color="#111520"/>
    </linearGradient>
    <radialGradient id="topGlow" cx="50%" cy="20%" r="55%">
      <stop offset="0%" stop-color="#3b82f6" stop-opacity="0.18"/>
      <stop offset="100%" stop-color="#090b10" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="800" height="420" rx="24" fill="url(#bg)"/>
  <rect width="800" height="420" rx="24" fill="url(#topGlow)"/>
  <rect x="330" y="70" width="140" height="32" rx="16" fill="#1e293b" stroke="#334155" stroke-width="1"/>
  <text x="400" y="91" text-anchor="middle" fill="#cbd5e1" font-family="DejaVu Sans, Arial, sans-serif" font-size="15" font-weight="600">Workspace</text>
  <text x="400" y="215" text-anchor="middle" fill="#ffffff" font-family="DejaVu Sans, Arial, sans-serif" font-size="96" font-weight="800">${escapeXml(title)}</text>
  <text x="400" y="295" text-anchor="middle" fill="#cbd5e1" font-family="DejaVu Sans, Arial, sans-serif" font-size="22" font-weight="500">${escapeXml(subtitle)}</text>
  ${
    note
      ? `<text x="400" y="330" text-anchor="middle" fill="#64748b" font-family="DejaVu Sans, Arial, sans-serif" font-size="14">${escapeXml(note)}</text>`
      : ''
  }
</svg>`;
  return svgToPng(svg);
}

function buildSparklinePath(points, width, height, padX, padTop, padBottom) {
  const vals = points && points.length >= 2 ? points : [1, 1.01, 0.99, 1.02];
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = max - min || 1e-6;
  const usableW = width - padX * 2;
  const usableH = height - padTop - padBottom;

  const coords = vals.map((v, idx) => {
    const x = padX + (idx / (vals.length - 1)) * usableW;
    const y = padTop + (1 - (v - min) / span) * usableH;
    return [Number(x.toFixed(1)), Number(y.toFixed(1))];
  });

  const line = coords
    .map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x},${y}`)
    .join(' ');
  const last = coords[coords.length - 1];
  const first = coords[0];
  const area = `${line} L${last[0]},${height} L${first[0]},${height} Z`;
  return { line, area, coords };
}

function renderSignalCard(signal) {
  const isHigher = signal.direction === 'HIGHER';
  const accent = isHigher ? '#22c55e' : '#c084fc';
  const accentSoft = isHigher ? '#16a34a' : '#9333ea';
  const bgTint = isHigher ? '#062617' : '#1d0d2e';

  const { line, area, coords } = buildSparklinePath(
    signal.sparkline,
    800,
    440,
    30,
    255,
    35
  );

  const dots = coords
    .filter((_, i) => i % 4 === 0 || i === coords.length - 1)
    .map(
      ([x, y]) =>
        `<circle cx="${x}" cy="${y}" r="4" fill="#ffffff" stroke="${accent}" stroke-width="2.5"/>`
    )
    .join('');

  const svg = `
<svg width="800" height="440" viewBox="0 0 800 440" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="cardBg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#090b10"/>
      <stop offset="100%" stop-color="${bgTint}"/>
    </linearGradient>
    <linearGradient id="chartFill" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${accent}" stop-opacity="0.38"/>
      <stop offset="100%" stop-color="${accentSoft}" stop-opacity="0.02"/>
    </linearGradient>
  </defs>

  <rect width="800" height="440" rx="22" fill="url(#cardBg)"/>

  <!-- Subtle grid -->
  <line x1="30" y1="260" x2="770" y2="260" stroke="#ffffff" stroke-opacity="0.06"/>
  <line x1="30" y1="320" x2="770" y2="320" stroke="#ffffff" stroke-opacity="0.06"/>
  <line x1="30" y1="380" x2="770" y2="380" stroke="#ffffff" stroke-opacity="0.06"/>

  <!-- Market badge -->
  <text x="44" y="68" fill="#ffffff" font-family="DejaVu Sans, Arial, sans-serif" font-size="34" font-weight="800">${escapeXml(signal.market)}</text>
  <text x="${signal.market === 'OTC' ? 124 : 168}" y="68" fill="#64748b" font-family="DejaVu Sans, Arial, sans-serif" font-size="14" font-weight="600" letter-spacing="1">MARKET</text>

  <!-- Mini stats top-right -->
  <text x="540" y="48" fill="#64748b" font-family="DejaVu Sans, Arial, sans-serif" font-size="13">Level</text>
  <text x="756" y="48" text-anchor="end" fill="#e2e8f0" font-family="DejaVu Sans, Arial, sans-serif" font-size="13" font-weight="700">${signal.level}</text>
  <text x="540" y="70" fill="#64748b" font-family="DejaVu Sans, Arial, sans-serif" font-size="13">Forecast Probability</text>
  <text x="756" y="70" text-anchor="end" fill="${accent}" font-family="DejaVu Sans, Arial, sans-serif" font-size="13" font-weight="700">${signal.probability}%</text>
  <text x="540" y="92" fill="#64748b" font-family="DejaVu Sans, Arial, sans-serif" font-size="13">Precision of AI Transactions</text>
  <text x="756" y="92" text-anchor="end" fill="${accent}" font-family="DejaVu Sans, Arial, sans-serif" font-size="13" font-weight="700">${signal.precision}%</text>

  <!-- Main signal direction -->
  <text x="44" y="185" fill="${accent}" font-family="DejaVu Sans, Arial, sans-serif" font-size="108" font-weight="900" letter-spacing="2">${escapeXml(signal.direction)}</text>

  <!-- Sparkline -->
  <path d="${area}" fill="url(#chartFill)"/>
  <path d="${line}" fill="none" stroke="${accent}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>
  ${dots}
</svg>`;
  return svgToPng(svg);
}

module.exports = {
  renderWelcomeCard,
  renderWorkspaceCard,
  renderSignalCard,
};
