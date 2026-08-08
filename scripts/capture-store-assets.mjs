import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const root = resolve(import.meta.dirname, '..');
const output = resolve(root, 'store-assets');
await mkdir(output, { recursive: true });
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
const context = await chromium.launchPersistentContext('', {
  channel: 'chromium',
  headless: true,
  viewport: { width: 1280, height: 800 },
  ...(executablePath ? { executablePath } : {}),
  args: [`--disable-extensions-except=${resolve(root, 'dist')}`, `--load-extension=${resolve(root, 'dist')}`],
});

let [worker] = context.serviceWorkers();
if (!worker) worker = await context.waitForEvent('serviceworker');
const extensionId = new URL(worker.url()).host;

const onboarding = await context.newPage();
await onboarding.goto(`chrome-extension://${extensionId}/onboarding.html`);
await onboarding.locator('#preset-sites .site-option').first().waitFor();
await onboarding.screenshot({ path: resolve(output, 'screenshot-onboarding-1280x800.png') });

const options = await context.newPage();
await options.goto(`chrome-extension://${extensionId}/options.html`);
await options.evaluate(async () => {
  const now = Date.now();
  await chrome.storage.local.set({
    ruleSnapshot: {
      version: 4,
      keywordRules: [
        { id: '1', term: '剧透', aliases: ['透剧', 'spoiler'], convertChinese: true, scope: 'global', siteIds: [], enabled: true, createdAt: now, updatedAt: now },
        { id: '2', term: '体育赛果', aliases: ['比分'], convertChinese: true, scope: 'sites', siteIds: ['weibo', 'hupu'], enabled: true, createdAt: now, updatedAt: now },
        { id: '3', term: '工作焦虑', aliases: [], convertChinese: true, scope: 'global', siteIds: [], enabled: false, createdAt: now, updatedAt: now },
      ],
      elementRules: [],
      enabledSites: [],
      accessMode: 'selected',
      excludedHosts: [],
    },
  });
});
await options.reload();
await options.locator('#keyword-list .list-item').first().waitFor();
await options.screenshot({ path: resolve(output, 'screenshot-rules-1280x800.png') });

const promo = await context.newPage();
await promo.setViewportSize({ width: 440, height: 280 });
await promo.setContent(`<!doctype html><meta charset="utf-8"><style>
  *{box-sizing:border-box}body{margin:0;width:440px;height:280px;display:grid;place-items:center;color:#17213b;background:radial-gradient(circle at 12% 0%,#dce5ff,transparent 230px),#f5f2ea;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif}
  main{width:392px;display:grid;grid-template-columns:96px 1fr;gap:22px;align-items:center}.mark{width:96px;height:96px;border-radius:26px;background:#3457d5;display:grid;place-items:center;box-shadow:0 18px 40px #3457d544}.grid{display:grid;grid-template-columns:repeat(3,17px);gap:7px;background:#fffdf8;padding:15px;border-radius:18px}.grid i{width:17px;height:17px;border-radius:5px;background:#3457d5}.grid i:nth-child(2n){opacity:.48}h1{font-size:30px;line-height:1.08;letter-spacing:-1.5px;margin:0 0 10px}p{margin:0;color:#65708a;font-size:15px;line-height:1.5}.tag{color:#3457d5;font-size:12px;font-weight:800;letter-spacing:2px;margin-bottom:8px}
  </style><main><div class="mark"><div class="grid">${'<i></i>'.repeat(9)}</div></div><div><div class="tag">本地 · 可逆 · 中文优化</div><h1>不想看的内容，<br>点一下再决定。</h1><p>自定义关键词与页面元素，保留布局并安全模糊。</p></div></main>`);
await promo.screenshot({ path: resolve(output, 'promo-small-440x280.png') });

await context.close();
console.log(output);
