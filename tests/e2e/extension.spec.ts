import { chromium, expect, test, type BrowserContext } from '@playwright/test';
import { resolve } from 'node:path';

let context: BrowserContext;
let extensionId: string;

test.beforeAll(async () => {
  const extensionPath = resolve(import.meta.dirname, '../../dist');
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
  context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    ...(executablePath ? { executablePath } : {}),
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
  });
  let worker = context.serviceWorkers()[0];
  if (!worker) worker = await context.waitForEvent('serviceworker');
  extensionId = new URL(worker.url()).host;
});

test.afterAll(async () => context?.close());

test('first-run onboarding renders all eight Chinese site choices', async () => {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/onboarding.html`);
  await expect(page.getByRole('heading', { name: '只在你同意的网站工作' })).toBeVisible();
  await expect(page.locator('#preset-sites .site-option')).toHaveCount(8);
});

test('saved keyword appears in the options rule center', async () => {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/options.html`);
  await page.evaluate(async () => {
    await chrome.storage.local.set({
      ruleSnapshot: {
        version: 1,
        keywordRules: [{ id: 'rule-1', term: '剧透', aliases: ['透剧'], convertChinese: true, scope: 'global', siteIds: [], enabled: true, createdAt: 1, updatedAt: 1 }],
        elementRules: [],
        enabledSites: [],
      },
    });
  });
  await page.reload();
  await expect(page.locator('#keyword-list')).toContainText('剧透');
  await expect(page.locator('#keyword-list')).toContainText('简繁同时匹配');
});
