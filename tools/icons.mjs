// Génère les icônes de l'application (npm i playwright-core, Chrome installé).
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', args: ['--no-sandbox'] }), p = await b.newPage();
for (const n of [192, 512]) {
  await p.setViewportSize({ width: n, height: n });
  await p.setContent(`<body style="margin:0"><svg viewBox="0 0 100 100" width="${n}" height="${n}" style="display:block"><rect width="100" height="100" fill="#0e2a33"/><path d="M22 72V34h10v10h10V34h16v10h10V34h10v38z" fill="#cf3f36" stroke="#e8b94a" stroke-width="4" stroke-linejoin="round"/><path d="M43 72V60a7 7 0 0114 0v12z" fill="#0e2a33"/></svg>`);
  await p.screenshot({ path: `public/icon-${n}.png` });
}
await b.close();
