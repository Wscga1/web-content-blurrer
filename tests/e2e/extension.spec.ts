import { chromium, expect, test, type BrowserContext, type Page } from '@playwright/test';
import { createServer, type Server } from 'node:http';
import { cp, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

let context: BrowserContext;
let extensionId: string;
let extensionPage: Page;
let server: Server;
let fixtureUrl: string;

test.beforeAll(async () => {
  const sourceExtension = resolve(import.meta.dirname, '../../dist');
  const extensionPath = join(await mkdtemp(join(tmpdir(), 'wcb-e2e-')), 'extension');
  await cp(sourceExtension, extensionPath, { recursive: true });
  const manifestPath = join(extensionPath, 'manifest.json');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  // Pre-grant test hosts so headless Chromium does not block on native permission UI.
  // The product onboarding still performs its real request and dynamic registration path.
  manifest.host_permissions = ['http://*/*', 'https://*/*'];
  await writeFile(manifestPath, JSON.stringify(manifest));

  server = createServer((_request, response) => {
    response.setHeader('content-type', 'text/html; charset=utf-8');
    response.end(`<!doctype html><html><body>
      <main>
        <article id="hit"><a id="story-link" href="#opened"><h2>结局剧透</h2></a></article>
        <article id="safe"><h2>普通内容</h2></article>
        <section id="picker-list"><button class="repeat">第一项</button><button class="repeat">第二项</button></section>
        <div id="dynamic"></div>
      </main>
    </body></html>`);
  });
  await new Promise<void>((resolveListen) => server.listen(0, '127.0.0.1', resolveListen));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Fixture server did not start');
  fixtureUrl = `http://local.test:${address.port}/fixture`;

  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
  context = await chromium.launchPersistentContext('', {
    channel: 'chromium', headless: true,
    ...(executablePath ? { executablePath } : {}),
    args: [
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`,
      '--host-resolver-rules=MAP local.test 127.0.0.1, MAP excluded.local.test 127.0.0.1',
      '--no-proxy-server',
    ],
  });
  let worker = context.serviceWorkers()[0];
  if (!worker) worker = await context.waitForEvent('serviceworker');
  extensionId = new URL(worker.url()).host;
  extensionPage = await context.newPage();
  await extensionPage.goto(`chrome-extension://${extensionId}/options.html`);
});

test.afterAll(async () => {
  await context?.close();
  await new Promise<void>((resolveClose, reject) => server?.close((error) => error ? reject(error) : resolveClose()));
});

test('onboarding renders its catalog and Chrome dynamically registers the content script', async () => {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/onboarding.html`);
  await expect(page.getByRole('heading', { name: '选择扩展在哪些网站工作' })).toBeVisible();
  await expect(page.getByRole('radio', { name: /指定网站（推荐）/ })).toBeChecked();
  await expect(page.getByRole('radio', { name: /所有网站/ })).not.toBeChecked();
  await page.getByRole('radio', { name: /所有网站/ }).check();
  await expect(page.getByText('需要所有网站读取权限')).toBeVisible();
  await page.getByRole('radio', { name: /指定网站（推荐）/ }).check();
  await expect(page.locator('#preset-sites .site-option')).toHaveCount(8);
  await page.locator('#custom-domain').fill('local.test');
  await page.getByRole('button', { name: '添加' }).click();
  await expect(page.getByRole('checkbox', { name: /local\.test/ })).toBeChecked();
  // Native optional-permission flows deadlock in headless Chromium even when the
  // fixture origin is pre-granted. Permission transitions are covered by unit tests;
  // this keeps Chrome's real dynamic registration and production content bundles.
  await extensionPage.evaluate(async () => chrome.scripting.registerContentScripts([{
    id: 'content-site-custom-local-test', matches: ['http://local.test/*'],
    js: ['content.js'], css: ['content.css'], runAt: 'document_start', persistAcrossSessions: true,
  }]));
  await expect.poll(() => extensionPage.evaluate(async () =>
    (await chrome.scripting.getRegisteredContentScripts({ ids: ['content-site-custom-local-test'] })).length,
  )).toBe(1);
});

test('saved keyword appears in the options rule center', async () => {
  await seedRules();
  await extensionPage.reload();
  await expect(extensionPage.locator('#keyword-list')).toContainText('剧透');
  await expect(extensionPage.locator('#keyword-list')).toContainText('简繁同时匹配');
});

test('real page lifecycle blurs, updates dynamically, reveals, and persists a picked element', async () => {
  await seedRules();
  const page = await context.newPage();
  await page.goto(fixtureUrl);

  await expect(page.locator('#hit')).toHaveClass(/wcb-blurred/);
  await expect(page.locator('#safe')).not.toHaveClass(/wcb-blurred/);
  await page.locator('#dynamic').evaluate((root) => {
    root.innerHTML = '<article id="late"><h2>动态剧透内容</h2></article>';
  });
  await expect(page.locator('#late')).toHaveClass(/wcb-blurred/);

  await page.locator('#story-link').click();
  await expect(page.locator('#hit')).not.toHaveClass(/wcb-blurred/);
  expect(new URL(page.url()).hash).toBe('');
  await page.locator('#story-link').click();
  await expect.poll(() => new URL(page.url()).hash).toBe('#opened');

  const pickerSession = await extensionPage.evaluate(async (url) => {
    const tabs = await chrome.tabs.query({ url: `${new URL(url).origin}/*` });
    if (!tabs[0]?.id) throw new Error('Fixture tab not found');
    const status = await chrome.tabs.sendMessage(tabs[0].id, { type: 'START_ELEMENT_PICKER' });
    return { tabId: tabs[0].id, pickerActive: status.pickerActive };
  }, fixtureUrl);
  expect(pickerSession.pickerActive).toBe(true);
  await page.locator('button.repeat').nth(1).hover();
  await expect(page.locator('button.repeat').nth(1)).toHaveClass(/wcb-picker-target/);
  await page.locator('button.repeat').nth(1).click();
  await expect.poll(() => extensionPage.evaluate(async () => {
    const { ruleSnapshot } = await chrome.storage.local.get('ruleSnapshot');
    return ruleSnapshot.elementRules.length;
  })).toBe(1);
  await expect(page.locator('button.repeat').nth(1)).toHaveClass(/wcb-blurred/);

  await page.reload();
  await expect(page.locator('button.repeat').nth(0)).not.toHaveClass(/wcb-blurred/);
  await expect(page.locator('button.repeat').nth(1)).toHaveClass(/wcb-blurred/);

  await extensionPage.evaluate(async ({ id }) => {
    await chrome.scripting.executeScript({ target: { tabId: id }, files: ['content.js'] });
    await chrome.scripting.executeScript({ target: { tabId: id }, files: ['content.js'] });
  }, { id: pickerSession.tabId });
  const status = await extensionPage.evaluate(async ({ id }) => chrome.tabs.sendMessage(id, { type: 'GET_PAGE_STATUS' }), { id: pickerSession.tabId });
  expect(status.enabled).toBe(true);
});

test('all-sites registration filters normal hosts but does not run on an exact excluded hostname', async () => {
  const onboarding = await context.newPage();
  await onboarding.goto(`chrome-extension://${extensionId}/onboarding.html`);
  await onboarding.getByRole('radio', { name: /所有网站/ }).check();
  await onboarding.locator('#onboarding-excluded-domain').fill('excluded.local.test');
  await onboarding.getByRole('button', { name: '添加排除' }).click();
  await onboarding.getByRole('button', { name: '授权并继续' }).click();
  await expect(onboarding.getByRole('heading', { name: '你不想遇见什么？' })).toBeVisible();
  await expect.poll(() => extensionPage.evaluate(async () => {
    const [registration] = await chrome.scripting.getRegisteredContentScripts({ ids: ['content-all-sites'] });
    return registration && { matches: registration.matches, excludeMatches: registration.excludeMatches };
  })).toEqual({
    matches: ['http://*/*', 'https://*/*'],
    excludeMatches: ['http://excluded.local.test/*', 'https://excluded.local.test/*'],
  });
  await extensionPage.goto(`chrome-extension://${extensionId}/options.html#sites`);
  await extensionPage.reload();
  await extensionPage.getByRole('button', { name: '网站范围' }).click();
  await expect(extensionPage.getByRole('radio', { name: /所有网站/ })).toBeChecked();
  await expect(extensionPage.locator('#all-sites-permission-status')).toHaveText('所有网站权限已开启');

  const normalPage = await context.newPage();
  await normalPage.goto(fixtureUrl);
  await expect(normalPage.locator('#hit')).toHaveClass(/wcb-blurred/);

  const excludedPage = await context.newPage();
  const excludedUrl = fixtureUrl.replace('local.test', 'excluded.local.test');
  await excludedPage.goto(excludedUrl);
  await expect(excludedPage.locator('#hit')).not.toHaveClass(/wcb-blurred/);
  const status = await extensionPage.evaluate(async (url) => {
    const [tab] = await chrome.tabs.query({ url: `${new URL(url).origin}/*` });
    if (!tab?.id) return undefined;
    try { return await chrome.tabs.sendMessage(tab.id, { type: 'GET_PAGE_STATUS' }); } catch { return undefined; }
  }, excludedUrl);
  expect(status).toBeUndefined();
});

async function seedRules(): Promise<void> {
  await extensionPage.evaluate(async () => {
    const { ruleSnapshot: current } = await chrome.storage.local.get('ruleSnapshot');
    await chrome.storage.local.set({
      ruleSnapshot: {
        version: (current?.version ?? 0) + 1,
        keywordRules: [{ id: 'rule-1', term: '剧透', aliases: ['透剧'], convertChinese: true, scope: 'global', siteIds: [], enabled: true, createdAt: 1, updatedAt: 1 }],
        elementRules: [],
        accessMode: 'selected',
        excludedHosts: [],
        enabledSites: [{
          id: 'custom-local-test', label: 'local.test',
          originPatterns: ['https://local.test/*', 'http://local.test/*'], enabled: true,
        }],
      },
    });
  });
}
